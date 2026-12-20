// Loopback mock of the Arcane API that serves one materialized scenario and records every
// request it receives. Matching rules: specs/001-arcane-mcp-v1/contracts/fixtures/README.md.
import http from 'node:http';
import { deepEqual } from './canonical.mjs';

/** Parse a query string into { key: [values in order] }. */
function parseQuery(search) {
    const out = {};
    for (const [key, value] of new URLSearchParams(search)) (out[key] ??= []).push(value);
    return out;
}

/** Normalize a fixture query object to { key: [string values] } for semantic comparison. */
function expectedQuery(query = {}) {
    const out = {};
    for (const [key, value] of Object.entries(query)) {
        out[key] = (Array.isArray(value) ? value : [value]).map((v) =>
            typeof v === 'string' ? v : JSON.stringify(v),
        );
    }
    return out;
}

/** Minimal multipart/form-data parser returning { name: text }. */
export function parseMultipart(buffer, contentType) {
    const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType ?? '');
    if (!match) return undefined;
    const boundary = `--${match[1] ?? match[2]}`;
    const text = buffer.toString('latin1');
    const parts = {};
    for (const chunk of text.split(boundary).slice(1)) {
        if (chunk.startsWith('--')) break;
        const headerEnd = chunk.indexOf('\r\n\r\n');
        if (headerEnd < 0) return undefined;
        const headers = chunk.slice(0, headerEnd);
        const name = /name="([^"]*)"/i.exec(headers)?.[1];
        if (name === undefined) return undefined;
        const raw = chunk.slice(headerEnd + 4).replace(/\r\n$/, '');
        parts[name] = Buffer.from(raw, 'latin1').toString('utf8');
    }
    return parts;
}

function samePath(a, b) {
    return a.method === b.method && a.path === b.path;
}

/** Compare a received request with an expected fixture request; returns mismatch codes. */
export function compareRequest(expected, actual) {
    const problems = [];
    if (!deepEqual(expectedQuery(expected.query), actual.query)) problems.push('query');
    if (expected.body !== undefined) {
        let parsed;
        try {
            parsed = JSON.parse(actual.body.toString('utf8'));
        } catch {
            parsed = Symbol('invalid');
        }
        if (!deepEqual(expected.body, parsed)) problems.push('body');
    } else if (expected.multipart !== undefined) {
        const parts = parseMultipart(actual.body, actual.headers['content-type']);
        let ok =
            parts !== undefined &&
            deepEqual(Object.keys(parts).sort(), Object.keys(expected.multipart).sort());
        if (ok) {
            for (const [name, value] of Object.entries(expected.multipart)) {
                try {
                    if (!deepEqual(value, JSON.parse(parts[name]))) ok = false;
                } catch {
                    ok = false;
                }
            }
        }
        if (!ok) problems.push('multipart');
    } else if (actual.body.length > 0 && actual.method === 'GET') {
        problems.push('body');
    }
    return problems;
}

export class MockArcane {
    /**
     * @param {object} scenario materialized scenario
     * @param {{ basePath?: string, apiKey?: string }} options
     */
    constructor(scenario, options = {}) {
        this.scenario = scenario;
        this.basePath = options.basePath ?? '';
        this.apiKey = options.apiKey;
        this.phase = 'startup'; // 'startup' serves auxiliary mocks only; 'call' adds targets
        this.requests = [];
        this.cursor = -1; // last target exchange served
        this.attempts = scenario.exchanges.map(() => 0);
        this.sockets = new Set();
        this.server = http.createServer((req, res) => this.#handle(req, res));
        this.server.on('connection', (socket) => {
            this.sockets.add(socket);
            socket.on('close', () => this.sockets.delete(socket));
        });
    }

    async start() {
        await new Promise((resolve) => this.server.listen(0, '127.0.0.1', resolve));
        const { port } = this.server.address();
        this.url = `http://127.0.0.1:${port}`;
        return this.url;
    }

    async stop() {
        for (const socket of this.sockets) socket.destroy();
        await new Promise((resolve) => this.server.close(() => resolve()));
    }

    beginCall() {
        this.phase = 'call';
    }

    #handle(req, res) {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => {
            const url = new URL(req.url, 'http://mock.invalid');
            const record = {
                time: performance.now(),
                method: req.method,
                rawPath: url.pathname,
                query: parseQuery(url.search),
                headers: req.headers,
                body: Buffer.concat(chunks),
                kind: 'unexpected',
                exchange: undefined,
                attempt: 0,
                problems: [],
            };
            this.requests.push(record);
            if (this.basePath && !url.pathname.startsWith(`${this.basePath}/`)) {
                record.problems.push('base-path');
                return this.#send(res, { status: 404, json: { detail: 'not found' } });
            }
            record.path = this.basePath ? url.pathname.slice(this.basePath.length) : url.pathname;
            const authorized =
                this.apiKey === undefined ||
                req.headers['x-api-key'] === this.apiKey ||
                req.headers.authorization === `Bearer ${this.apiKey}`;
            if (!authorized) record.problems.push('authentication');

            const response = this.#route(record);
            if (!response)
                return this.#send(res, { status: 404, json: { detail: 'unexpected request' } });
            if (!authorized) return this.#send(res, { status: 401, json: { status: 401 } });
            return this.#send(res, response);
        });
    }

    #route(record) {
        const { exchanges, auxiliary } = this.scenario;
        if (this.phase === 'call') {
            const next = exchanges[this.cursor + 1];
            if (next && samePath(next.request, record)) {
                this.cursor += 1;
                return this.#target(record, this.cursor);
            }
            const current = exchanges[this.cursor];
            if (current && samePath(current.request, record))
                return this.#target(record, this.cursor);
        }
        const aux = auxiliary.find((a) => samePath(a.request, record));
        if (aux) {
            record.kind = 'auxiliary';
            record.operationId = aux.request.operationId;
            return aux.responses[0];
        }
        record.problems.push('unexpected');
        return undefined;
    }

    #target(record, index) {
        const exchange = this.scenario.exchanges[index];
        record.kind = 'target';
        record.exchange = index;
        record.operationId = exchange.request.operationId;
        record.attempt = this.attempts[index]++;
        record.problems.push(...compareRequest(exchange.request, record));
        const responses = exchange.responses;
        return responses[Math.min(record.attempt, responses.length - 1)];
    }

    #send(res, mock) {
        if (mock.timeout) return; // never answer; the variant's own timeout must fire
        const headers = { ...(mock.headers ?? {}), ...(mock.extraHeaders ?? {}) };
        let body;
        if (mock.rawBytesHex !== undefined) {
            body = Buffer.from(mock.rawBytesHex, 'hex');
            headers['Content-Type'] ??= mock.contentType ?? 'application/octet-stream';
        } else if (mock.lines !== undefined) {
            body = Buffer.from(
                mock.lines.map((line) => `${JSON.stringify(line)}\n`).join(''),
                'utf8',
            );
            headers['Content-Type'] ??= mock.contentType ?? 'application/x-json-stream';
        } else if (mock.text !== undefined) {
            body = Buffer.from(mock.text, 'utf8');
            headers['Content-Type'] ??= mock.contentType ?? 'text/plain; charset=utf-8';
        } else {
            body = Buffer.from(JSON.stringify(mock.json), 'utf8');
            headers['Content-Type'] ??= mock.contentType ?? 'application/json';
        }
        if (!mock.omitContentLength && !mock.keepOpen)
            headers['Content-Length'] = String(body.length);
        res.writeHead(mock.status, headers);
        if (mock.keepOpen) {
            res.write(body); // withhold EOF until the variant gives up
            return;
        }
        res.end(body);
    }

    /** Requests classified for assertions. */
    summary() {
        const targets = this.requests.filter((r) => r.kind === 'target' || r.kind === 'unexpected');
        const firstMutation = targets.findIndex((r) => r.method !== 'GET');
        return {
            all: this.requests,
            target: targets,
            mutating: targets.filter((r) => r.method !== 'GET'),
            readBack:
                firstMutation < 0
                    ? []
                    : targets.slice(firstMutation + 1).filter((r) => r.method === 'GET'),
            unexpected: this.requests.filter((r) => r.kind === 'unexpected'),
            mismatched: this.requests.filter((r) => r.problems.length > 0),
        };
    }
}

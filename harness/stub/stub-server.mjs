#!/usr/bin/env node
// Minimal stub variant used only to verify that the harness launches, drives and judges a
// server correctly. It implements `environment_list` and `container_counts` faithfully and
// answers every other tool with a canonical validation error, so the harness must report those
// scenarios as failures. It is not an implementation of the specification.
import http from 'node:http';
import { canonicalJson, renderText } from '../lib/canonical.mjs';

const env = process.env;
const command = process.argv[2];
if (command !== 'serve' && command !== 'check') {
    process.stderr.write('usage: stub-server serve|check\n');
    process.exit(1);
}
if (!env.ARCANE_URL || !env.ARCANE_API_KEY) {
    process.stderr.write('Invalid configuration.\n');
    process.exit(1);
}
const transport = env.MCP_TRANSPORT ?? 'stdio';
if (transport === 'http' && env.MCP_AUTH_DISABLED !== 'true' && !env.MCP_AUTH_TOKEN) {
    process.stderr.write('Invalid configuration.\n');
    process.exit(1);
}
// HTTP Origin allow-list (contracts/config.md "HTTP Origin and CORS").
const allowedOrigins = new Set();
if (transport === 'http') {
    const token = env.MCP_AUTH_TOKEN;
    if (env.MCP_AUTH_DISABLED !== 'true' && !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) fail();
    const raw = env.MCP_ALLOWED_ORIGINS ?? '';
    if (raw !== '') {
        for (const entry of raw.split(',').map((e) => e.replace(/^[ \t]+|[ \t]+$/g, ''))) {
            if (!isSerializedOrigin(entry)) fail();
            if (
                (env.ARCANE_API_KEY && entry.includes(env.ARCANE_API_KEY)) ||
                (token && entry.includes(token))
            )
                fail();
            allowedOrigins.add(entry);
        }
    }
}

function fail() {
    process.stderr.write('Invalid configuration.\n');
    process.exit(1);
}

function isSerializedOrigin(value) {
    if (!/^[\x21-\x7e]+$/.test(value)) return false;
    try {
        const url = new URL(value);
        return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
    } catch {
        return false;
    }
}

if (command === 'check') {
    process.stdout.write('check is not implemented by the stub\n');
    process.exit(1);
}
const base = env.ARCANE_URL.replace(/\/+$/, '');
const auditStream = transport === 'stdio' ? process.stderr : process.stdout;

async function arcane(path) {
    const response = await fetch(`${base}${path}`, {
        headers: { 'X-API-Key': env.ARCANE_API_KEY },
    });
    return { status: response.status, json: await response.json() };
}

const TOOLS = {
    environment_list: async () => {
        const { status, json } = await arcane('/agents');
        if (status !== 200) return { outcome: 'error', data: { errorKind: 'http', status } };
        const items = json.data.map(({ id, name, status: s }) => ({ id, name, status: s }));
        const total = json.pagination?.totalItems;
        return {
            outcome: 'success',
            data: { items, shown: items.length, total: total === -1 ? null : (total ?? null) },
        };
    },
    container_counts: async () => {
        const id = env.ARCANE_DEFAULT_ENVIRONMENT ?? 'env-1';
        const { status, json } = await arcane(
            `/agents/${encodeURIComponent(id)}/containers/counts`,
        );
        if (status !== 200) return { outcome: 'error', data: { errorKind: 'http', status } };
        const {
            totalContainers,
            runningContainers,
            stoppedContainers,
            unhealthyContainers,
            updatesAvailable,
        } = json.data;
        return {
            outcome: 'success',
            data: {
                totalContainers,
                runningContainers,
                stoppedContainers,
                unhealthyContainers,
                updatesAvailable,
            },
        };
    },
};

async function callTool(name, args) {
    const started = Date.now();
    const run =
        TOOLS[name] ?? (async () => ({ outcome: 'error', data: { errorKind: 'validation' } }));
    const { outcome, data } = await run(args);
    const structuredContent = {
        contractVersion: '1',
        tool: name,
        outcome,
        data,
        warnings: [],
        truncated: false,
    };
    auditStream.write(
        `${canonicalJson({ ts: new Date().toISOString(), event: 'tool_call', tool: name, outcome: outcome === 'success' ? 'success' : 'error', durationMs: Date.now() - started })}\n`,
    );
    return {
        content: [{ type: 'text', text: renderText(structuredContent) }],
        structuredContent,
        isError: outcome !== 'success',
    };
}

async function handle(message) {
    if (message.id === undefined) return undefined;
    const reply = (result) => ({ jsonrpc: '2.0', id: message.id, result });
    switch (message.method) {
        case 'initialize':
            return reply({
                protocolVersion: '2025-03-26',
                capabilities: { tools: {} },
                serverInfo: { name: 'harness-stub', version: '0' },
            });
        case 'tools/list':
            return reply({
                tools: Object.keys(TOOLS).map((name) => ({
                    name,
                    description: name,
                    inputSchema: { type: 'object' },
                })),
            });
        case 'tools/call':
            return reply(await callTool(message.params.name, message.params.arguments ?? {}));
        default:
            return {
                jsonrpc: '2.0',
                id: message.id,
                error: { code: -32601, message: 'Method not found' },
            };
    }
}

if (transport === 'stdio') {
    let pending = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', async (chunk) => {
        pending += chunk;
        let index;
        while ((index = pending.indexOf('\n')) >= 0) {
            const line = pending.slice(0, index);
            pending = pending.slice(index + 1);
            if (!line.trim()) continue;
            const response = await handle(JSON.parse(line));
            if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
        }
    });
    process.stdin.on('end', () => process.exit(0));
} else {
    const PREFLIGHT_HEADERS = [
        'accept',
        'authorization',
        'content-type',
        'mcp-protocol-version',
        'mcp-session-id',
    ];
    const server = http.createServer((req, res) => {
        const distinct = req.headersDistinct;
        const origins = distinct.origin ?? [];
        const preflight = req.method === 'OPTIONS' && req.url === '/mcp';
        const vary = preflight
            ? 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'
            : 'Origin';
        const deny = () => res.writeHead(403, { Vary: vary }).end();
        let accepted;
        if (origins.length > 1) return deny();
        if (origins.length === 1) {
            const origin = origins[0].trim();
            if (origin.includes(',') || !allowedOrigins.has(origin)) return deny();
            accepted = origin;
        }
        if (preflight) {
            const methods = distinct['access-control-request-method'] ?? [];
            if (!accepted || methods.length !== 1 || methods[0].trim() !== 'POST') return deny();
            const requested = distinct['access-control-request-headers'];
            if (requested !== undefined) {
                const names = requested
                    .join(',')
                    .split(',')
                    .map((n) => n.replace(/^[ \t]+|[ \t]+$/g, '').toLowerCase());
                if (names.some((n) => n === '' || !PREFLIGHT_HEADERS.includes(n))) return deny();
            }
            return res
                .writeHead(204, {
                    Vary: vary,
                    'Access-Control-Allow-Origin': accepted,
                    'Access-Control-Allow-Methods': 'POST',
                    'Access-Control-Allow-Headers': PREFLIGHT_HEADERS.join(', '),
                })
                .end();
        }
        const common = {
            Vary: vary,
            ...(accepted ? { 'Access-Control-Allow-Origin': accepted } : {}),
        };
        if (req.method === 'GET' && req.url === '/healthz') return res.writeHead(200, common).end();
        if (req.url !== '/mcp' || req.method !== 'POST') return res.writeHead(404, common).end();
        if (env.MCP_AUTH_DISABLED !== 'true') {
            const auth = distinct.authorization ?? [];
            const match = auth.length === 1 ? /^bearer +(\S+)$/i.exec(auth[0]) : null;
            if (!match || match[1] !== env.MCP_AUTH_TOKEN) {
                return res.writeHead(401, { ...common, 'WWW-Authenticate': 'Bearer' }).end();
            }
        }
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', async () => {
            const response = await handle(JSON.parse(Buffer.concat(chunks).toString('utf8')));
            if (!response) return res.writeHead(202, common).end();
            res.writeHead(200, { ...common, 'Content-Type': 'application/json' }).end(
                JSON.stringify(response),
            );
        });
    });
    server.listen(Number(env.MCP_HTTP_PORT), env.MCP_HTTP_HOST ?? '127.0.0.1');
    process.on('SIGTERM', () => server.close(() => process.exit(0)));
}

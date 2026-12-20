// Launch a variant under test with a clean, fixture-controlled environment and talk MCP to it
// over stdio (newline-delimited JSON-RPC) or Streamable HTTP. All channels are captured
// separately: protocol stdout, stderr diagnostics, audit records and the optional audit file.
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const PROTOCOL_VERSION = '2025-03-26';
export const HTTP_TOKEN = 'synthetic-http-token';

// Ports handed to variant HTTP servers come from a fixed range below the operating systems'
// ephemeral ranges (Linux 32768+, macOS/Windows 49152+), so loopback mocks bound to port 0 can
// never take them, and each port stays reserved for one scenario until it is released.
const PORT_RANGE = { first: 20000, last: 29999 };
const reservedPorts = new Set();
let nextPort = PORT_RANGE.first + Math.floor(Math.random() * (PORT_RANGE.last - PORT_RANGE.first));

function portIsFree(port) {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.once('error', () => resolve(false));
        server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
    });
}

/** Reserve a free loopback port for one scenario; pair with releasePort(). */
export async function reservePort() {
    for (let tries = 0; tries <= PORT_RANGE.last - PORT_RANGE.first; tries++) {
        const port = nextPort;
        nextPort = port >= PORT_RANGE.last ? PORT_RANGE.first : port + 1;
        if (reservedPorts.has(port)) continue;
        reservedPorts.add(port);
        if (await portIsFree(port)) return port;
        reservedPorts.delete(port);
    }
    throw new Error('no free port in the harness range');
}

export function releasePort(port) {
    reservedPorts.delete(port);
}

/** Private temporary directory with the fixture path aliases materialized. */
export async function makeSandbox() {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'arcane-mcp-harness-'));
    const aliases = {
        '@fixture/audit.jsonl': path.join(dir, 'audit', 'audit.jsonl'),
        '@fixture/existing-directory': path.join(dir, 'existing-directory'),
        '@fixture/secret-directory': path.join(dir, 'synthetic-api-key-fixture-private-path'),
        '@fixture/nonexistent-config': path.join(dir, 'missing', 'config.json'),
    };
    await mkdir(path.dirname(aliases['@fixture/audit.jsonl']));
    await mkdir(aliases['@fixture/existing-directory']);
    await mkdir(aliases['@fixture/secret-directory']);
    await mkdir(path.join(dir, 'home'));
    return { dir, aliases, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

/**
 * Build the environment for one scenario. Inherited ARCANE_/MCP_/AUDIT_LOG_FILE/LOG_LEVEL and
 * every other host variable are dropped except what is needed to find and run executables.
 */
export async function buildEnvironment(scenario, { transport, mockUrl, sandbox, httpPort }) {
    const env = {};
    for (const key of ['PATH', 'SystemRoot', 'ComSpec', 'PATHEXT', 'LANG']) {
        if (process.env[key] !== undefined) env[key] = process.env[key];
    }
    env.HOME = path.join(sandbox.dir, 'home');
    env.TMPDIR = sandbox.dir;
    env.MCP_TRANSPORT = transport;
    if (transport === 'http') {
        env.MCP_AUTH_TOKEN = HTTP_TOKEN;
        env.MCP_HTTP_HOST = '127.0.0.1';
        env.MCP_HTTP_PORT = String(httpPort);
    }
    env.ARCANE_URL = mockUrl;
    const configPath = path.join(sandbox.dir, 'config.json');
    if (scenario.configFileRaw !== undefined)
        await writeFile(configPath, scenario.configFileRaw, 'utf8');
    else await writeFile(configPath, JSON.stringify(scenario.configFile ?? {}), 'utf8');
    env.ARCANE_CONFIG = configPath;
    for (const [key, value] of Object.entries(scenario.settings)) {
        if (value === '@fixture/base-path') env[key] = `${mockUrl}/gateway/`;
        else if (typeof value === 'string' && sandbox.aliases[value] !== undefined)
            env[key] = sandbox.aliases[value];
        else env[key] = value;
    }
    for (const key of scenario.unset) delete env[key];
    return env;
}

/** Collect a stream into a buffer and split complete lines as they arrive. */
function lineCollector(stream, onLine) {
    const state = { text: '', pending: '' };
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
        state.text += chunk;
        state.pending += chunk;
        let index;
        while ((index = state.pending.indexOf('\n')) >= 0) {
            const line = state.pending.slice(0, index).replace(/\r$/, '');
            state.pending = state.pending.slice(index + 1);
            onLine(line);
        }
    });
    return state;
}

export class VariantProcess {
    constructor({ command, cwd, env, args }) {
        this.exit = undefined;
        this.child = spawn(command[0], [...command.slice(1), ...args], {
            cwd,
            env,
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        this.exited = new Promise((resolve) => {
            this.child.on('exit', (code, signal) => {
                this.exit = { code, signal, time: performance.now() };
                resolve(this.exit);
            });
            this.child.on('error', () => {
                this.exit = { code: null, signal: 'spawn-error', time: performance.now() };
                resolve(this.exit);
            });
        });
        this.messages = [];
        this.protocolErrors = 0;
        this.waiters = new Map();
        this.stdout = lineCollector(this.child.stdout, (line) => this.#onStdoutLine(line));
        this.stderr = lineCollector(this.child.stderr, () => {});
        this.child.stdin.on('error', () => {});
        this.nextId = 1;
    }

    #onStdoutLine(line) {
        if (line.trim() === '') return;
        let message;
        try {
            message = JSON.parse(line);
        } catch {
            this.protocolErrors++;
            return;
        }
        this.messages.push(message);
        if (message.id !== undefined && this.waiters.has(message.id)) {
            this.waiters.get(message.id)(message);
            this.waiters.delete(message.id);
        }
    }

    /** Send raw JSON-RPC text over stdio and wait for the response with the given id. */
    sendRaw(id, text, timeoutMs) {
        return new Promise((resolve) => {
            const timer = setTimeout(() => {
                this.waiters.delete(id);
                resolve({ timeout: true });
            }, timeoutMs);
            this.waiters.set(id, (message) => {
                clearTimeout(timer);
                resolve({ message });
            });
            this.exited.then(() => {
                // give buffered stdout a moment to drain before declaring loss
                setTimeout(() => {
                    if (this.waiters.has(id)) {
                        this.waiters.delete(id);
                        clearTimeout(timer);
                        resolve({ exited: true });
                    }
                }, 50);
            });
            this.child.stdin.write(`${text}\n`);
        });
    }

    request(method, params, timeoutMs) {
        const id = this.nextId++;
        return this.sendRaw(id, JSON.stringify({ jsonrpc: '2.0', id, method, params }), timeoutMs);
    }

    notify(method, params) {
        this.child.stdin.write(
            `${JSON.stringify({ jsonrpc: '2.0', method, ...(params ? { params } : {}) })}\n`,
        );
    }

    async stop() {
        if (this.exit) return this.exit;
        this.child.stdin.end();
        this.child.kill('SIGTERM');
        const timer = setTimeout(() => this.child.kill('SIGKILL'), 2000);
        const result = await this.exited;
        clearTimeout(timer);
        return result;
    }
}

/** MCP over stdio. */
export class StdioSession {
    constructor(proc) {
        this.proc = proc;
    }

    async initialize(timeoutMs) {
        const result = await this.proc.request(
            'initialize',
            {
                protocolVersion: PROTOCOL_VERSION,
                capabilities: {},
                clientInfo: { name: 'arcane-mcp-harness', version: '1' },
            },
            timeoutMs,
        );
        if (result.message?.result) this.proc.notify('notifications/initialized');
        return result;
    }

    listTools(timeoutMs) {
        return this.proc.request('tools/list', {}, timeoutMs);
    }

    callTool(name, args, rawArguments, timeoutMs) {
        if (rawArguments === undefined)
            return this.proc.request('tools/call', { name, arguments: args }, timeoutMs);
        const id = this.proc.nextId++;
        const text = `{"jsonrpc":"2.0","id":${id},"method":"tools/call","params":{"name":${JSON.stringify(name)},"arguments":${rawArguments}}}`;
        return this.proc.sendRaw(id, text, timeoutMs);
    }
}

/** Parse a Streamable HTTP response body (JSON or SSE) into JSON-RPC messages. */
export function parseHttpMessages(contentType, body) {
    if ((contentType ?? '').includes('text/event-stream')) {
        const messages = [];
        for (const event of body.split(/\r?\n\r?\n/)) {
            const data = event
                .split(/\r?\n/)
                .filter((line) => line.startsWith('data:'))
                .map((line) => line.slice(5).replace(/^ /, ''))
                .join('\n');
            if (data) messages.push(JSON.parse(data));
        }
        return messages;
    }
    if (!body.trim()) return [];
    const parsed = JSON.parse(body);
    return Array.isArray(parsed) ? parsed : [parsed];
}

/** MCP over Streamable HTTP, authenticated with the configured bearer token. */
export class HttpSession {
    constructor(baseUrl, token) {
        this.baseUrl = baseUrl;
        this.token = token;
        this.sessionId = undefined;
        this.nextId = 1;
        this.protocolErrors = 0;
        this.responses = [];
    }

    async #post(payloadText, id, timeoutMs) {
        const headers = {
            Accept: 'application/json, text/event-stream',
            'Content-Type': 'application/json',
            'MCP-Protocol-Version': PROTOCOL_VERSION,
        };
        if (this.token) headers.Authorization = `Bearer ${this.token}`;
        if (this.sessionId) headers['Mcp-Session-Id'] = this.sessionId;
        try {
            const response = await fetch(`${this.baseUrl}/mcp`, {
                method: 'POST',
                headers,
                body: payloadText,
                signal: AbortSignal.timeout(timeoutMs),
            });
            const body = await response.text();
            this.responses.push({
                status: response.status,
                headers: Object.fromEntries(response.headers),
                body,
            });
            const session = response.headers.get('mcp-session-id');
            if (session) this.sessionId = session;
            if (id === undefined) return { status: response.status };
            let messages;
            try {
                messages = parseHttpMessages(response.headers.get('content-type'), body);
            } catch {
                this.protocolErrors++;
                return { protocolError: true, status: response.status };
            }
            const message = messages.find((m) => m.id === id);
            if (!message) {
                this.protocolErrors++;
                return { protocolError: true, status: response.status };
            }
            return { message, status: response.status };
        } catch (error) {
            return error?.name === 'TimeoutError' ? { timeout: true } : { exited: true };
        }
    }

    async initialize(timeoutMs) {
        const id = this.nextId++;
        const result = await this.#post(
            JSON.stringify({
                jsonrpc: '2.0',
                id,
                method: 'initialize',
                params: {
                    protocolVersion: PROTOCOL_VERSION,
                    capabilities: {},
                    clientInfo: { name: 'arcane-mcp-harness', version: '1' },
                },
            }),
            id,
            timeoutMs,
        );
        if (result.message?.result) {
            await this.#post(
                JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
                undefined,
                timeoutMs,
            );
        }
        return result;
    }

    listTools(timeoutMs) {
        const id = this.nextId++;
        return this.#post(
            JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/list', params: {} }),
            id,
            timeoutMs,
        );
    }

    callTool(name, args, rawArguments, timeoutMs) {
        const id = this.nextId++;
        const text =
            rawArguments === undefined
                ? JSON.stringify({
                      jsonrpc: '2.0',
                      id,
                      method: 'tools/call',
                      params: { name, arguments: args },
                  })
                : `{"jsonrpc":"2.0","id":${id},"method":"tools/call","params":{"name":${JSON.stringify(name)},"arguments":${rawArguments}}}`;
        return this.#post(text, id, timeoutMs);
    }
}

/** Poll GET /healthz until it answers 200, the process exits, or the deadline passes. */
export async function waitForHealth(baseUrl, proc, timeoutMs) {
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
        if (proc.exit) return false;
        try {
            const response = await fetch(`${baseUrl}/healthz`, {
                signal: AbortSignal.timeout(1000),
            });
            await response.arrayBuffer();
            if (response.status === 200) return true;
        } catch {
            // not listening yet
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return false;
}

export async function readAuditFile(file) {
    try {
        return await readFile(file, 'utf8');
    } catch {
        return undefined;
    }
}

/** Audit records are the JSON lines on a channel whose `event` is `tool_call`. */
export function auditRecords(text) {
    const records = [];
    for (const line of (text ?? '').split('\n')) {
        if (!line.trim().startsWith('{')) continue;
        try {
            const record = JSON.parse(line);
            if (record && record.event === 'tool_call') records.push(record);
        } catch {
            // diagnostics may be free text; ignore
        }
    }
    return records;
}

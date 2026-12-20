/**
 * Stateless Streamable HTTP MCP transport with constant-time Bearer auth,
 * loopback-only auth disablement, minimal /healthz, and exact Origin/CORS
 * preflight handling (tasks T055, T056).
 *
 * Implements contracts/config.md "HTTP Origin and CORS" and "HTTP authentication".
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { ServerConfig } from '../config.js';
import type { AuditLogger } from '../security/audit.js';
import type { ToolExecutor } from '../tools/index.js';
import { createMcpServer } from './mcp.js';

export const PREFLIGHT_ALLOWED_HEADERS = [
    'accept',
    'authorization',
    'content-type',
    'mcp-protocol-version',
    'mcp-session-id',
] as const;

const PREFLIGHT_HEADER_SET = new Set<string>(PREFLIGHT_ALLOWED_HEADERS);

/** Constant-time token comparison via fixed-length SHA-256 digests. */
export function constantTimeTokenEqual(expected: string, actual: string): boolean {
    const left = createHash('sha256').update(expected, 'utf8').digest();
    const right = createHash('sha256').update(actual, 'utf8').digest();
    return timingSafeEqual(left, right);
}

export interface HttpServerHandle {
    server: http.Server;
    port: number;
    host: string;
    close(): Promise<void>;
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('error', reject);
        req.on('end', () => {
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(raw.length === 0 ? undefined : JSON.parse(raw));
            } catch (error) {
                reject(error);
            }
        });
    });
}

export function createHttpServer(options: {
    config: ServerConfig;
    executor: ToolExecutor;
    audit: AuditLogger;
}): http.Server {
    const { config, executor, audit } = options;
    const allowedOrigins = new Set(config.allowedOrigins);

    return http.createServer((req: IncomingMessage, res: ServerResponse) => {
        void handleRequest(req, res, { config, executor, audit, allowedOrigins });
    });
}

async function handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
    ctx: {
        config: ServerConfig;
        executor: ToolExecutor;
        audit: AuditLogger;
        allowedOrigins: ReadonlySet<string>;
    },
): Promise<void> {
    const distinct = req.headersDistinct;
    const origins = distinct['origin'] ?? [];
    const pathname = (req.url ?? '/').split('?')[0] ?? '/';
    const isPreflight = req.method === 'OPTIONS' && pathname === '/mcp';
    const vary = isPreflight
        ? 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'
        : 'Origin';

    const deny = (): void => {
        res.writeHead(403, { Vary: vary }).end();
    };

    let acceptedOrigin: string | undefined;
    if (origins.length > 1) {
        deny();
        return;
    }
    if (origins.length === 1) {
        const origin = origins[0]!.trim();
        if (origin.includes(',') || !ctx.allowedOrigins.has(origin)) {
            deny();
            return;
        }
        acceptedOrigin = origin;
    }

    if (isPreflight) {
        const methods = distinct['access-control-request-method'] ?? [];
        if (acceptedOrigin === undefined || methods.length !== 1 || methods[0]!.trim() !== 'POST') {
            deny();
            return;
        }
        const requestedHeaders = distinct['access-control-request-headers'];
        if (requestedHeaders !== undefined) {
            const names = requestedHeaders
                .join(',')
                .split(',')
                .map((n) => n.replace(/^[ \t]+|[ \t]+$/g, '').toLowerCase());
            if (names.some((n) => n === '' || !PREFLIGHT_HEADER_SET.has(n))) {
                deny();
                return;
            }
        }
        res.writeHead(204, {
            Vary: vary,
            'Access-Control-Allow-Origin': acceptedOrigin,
            'Access-Control-Allow-Methods': 'POST',
            'Access-Control-Allow-Headers': PREFLIGHT_ALLOWED_HEADERS.join(', '),
        }).end();
        return;
    }

    const commonHeaders: Record<string, string> = {
        Vary: vary,
        ...(acceptedOrigin !== undefined ? { 'Access-Control-Allow-Origin': acceptedOrigin } : {}),
    };

    if (req.method === 'GET' && pathname === '/healthz') {
        res.writeHead(200, commonHeaders).end();
        return;
    }

    if (pathname !== '/mcp' || req.method !== 'POST') {
        res.writeHead(404, commonHeaders).end();
        return;
    }

    // Constant-time Bearer token authentication (unless explicitly disabled on loopback)
    if (!ctx.config.authDisabled) {
        const authHeaders = distinct['authorization'] ?? [];
        const match = authHeaders.length === 1 ? /^bearer +(\S+)$/i.exec(authHeaders[0]!) : null;
        const expected = ctx.config.authToken?.reveal();
        if (
            match === null ||
            expected === undefined ||
            !constantTimeTokenEqual(expected, match[1]!)
        ) {
            await ctx.audit.emit({
                ts: new Date().toISOString(),
                event: 'auth_refused',
                client: 'http',
                outcome: 'refused',
                status: 401,
                durationMs: 0,
            });
            res.writeHead(401, { ...commonHeaders, 'WWW-Authenticate': 'Bearer' }).end();
            return;
        }
    }

    // Apply common CORS/Vary headers before handing off to StreamableHTTPServerTransport
    for (const [k, v] of Object.entries(commonHeaders)) {
        res.setHeader(k, v);
    }

    let body: unknown;
    try {
        body = await readJsonBody(req);
    } catch {
        res.writeHead(400, commonHeaders).end();
        return;
    }

    // Ensure Accept header satisfies StreamableHTTPServerTransport if caller only sent application/json
    if (
        req.headers['accept'] === undefined ||
        !req.headers['accept'].includes('text/event-stream')
    ) {
        req.headers['accept'] = 'application/json, text/event-stream';
    }

    const mcpServer = createMcpServer(
        ctx.executor,
        ctx.config.authDisabled ? 'http:loopback' : 'http:bearer',
    );
    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
    });
    await mcpServer.connect(transport);
    try {
        await transport.handleRequest(req, res, body);
    } finally {
        await transport.close().catch(() => undefined);
        await mcpServer.close().catch(() => undefined);
    }
}

export async function startHttpServer(options: {
    config: ServerConfig;
    executor: ToolExecutor;
    audit: AuditLogger;
}): Promise<HttpServerHandle> {
    const server = createHttpServer(options);
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(options.config.httpPort, options.config.httpHost, () => {
            server.off('error', reject);
            resolve();
        });
    });
    const addr = server.address() as AddressInfo;
    return {
        server,
        port: addr.port,
        host: addr.address,
        close: () =>
            new Promise<void>((resolve, reject) => {
                server.close((err) => (err ? reject(err) : resolve()));
            }),
    };
}

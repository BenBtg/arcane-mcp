import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ArcaneClient } from '../../src/arcane/client.js';
import {
    ALL_GROUPS,
    CATALOGUE_BY_NAME,
    loadInputSchemaTemplates,
    resolveEnabledTools,
} from '../../src/catalogue.js';
import { loadConfig } from '../../src/config.js';
import { AuditLogger } from '../../src/security/audit.js';
import {
    constantTimeTokenEqual,
    startHttpServer,
    type HttpServerHandle,
} from '../../src/server/http.js';
import { loadPinnedArtifacts, permissionAllowlist } from '../../src/spec/pin.js';
import { ToolExecutor } from '../../src/tools/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

describe('stateless Streamable HTTP transport, auth and CORS (T055, T056)', () => {
    let handle: HttpServerHandle | undefined;

    afterEach(async () => {
        await handle?.close();
        handle = undefined;
    });

    async function boot(envOverrides: Record<string, string> = {}) {
        const config = await loadConfig({
            env: {
                ARCANE_URL: 'http://arcane.invalid',
                ARCANE_API_KEY: 'api-key-123',
                MCP_TRANSPORT: 'http',
                MCP_HTTP_HOST: '127.0.0.1',
                MCP_HTTP_PORT: '8080',
                MCP_AUTH_TOKEN: 'bearer-token-xyz',
                MCP_ALLOWED_ORIGINS: 'https://portal.example',
                ...envOverrides,
            },
            knownToolNames: [...CATALOGUE_BY_NAME.keys(), ...ALL_GROUPS],
        });
        const artifacts = await loadPinnedArtifacts(path.join(REPO_ROOT, 'spec'));
        const templates = await loadInputSchemaTemplates(REPO_ROOT);
        const enabled = resolveEnabledTools({
            toolPreset: config.toolPreset,
            enable: config.enable,
            disable: config.disable,
        });
        const auditLines: string[] = [];
        const audit = new AuditLogger({
            primary: {
                write: (line) => {
                    auditLines.push(line);
                },
            },
        });
        const client = new ArcaneClient(config.arcaneUrl, config.apiKey, {
            permissionAllowlist: permissionAllowlist(artifacts),
            fetcher: async () =>
                new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }),
        });
        const executor = new ToolExecutor({
            config,
            client,
            audit,
            enabledTools: enabled,
            inputTemplates: templates,
            pinnedVersion: artifacts.pin.version,
        });
        handle = await startHttpServer({ config: { ...config, httpPort: 0 }, executor, audit });
        return { baseUrl: `http://127.0.0.1:${String(handle.port)}`, auditLines };
    }

    it('compares tokens in constant time', () => {
        expect(constantTimeTokenEqual('abc', 'abc')).toBe(true);
        expect(constantTimeTokenEqual('abc', 'abd')).toBe(false);
        expect(constantTimeTokenEqual('abc', 'abcd')).toBe(false);
    });

    it('serves minimal /healthz, rejects missing/bad bearer with 401 and audits refusal, accepts valid Streamable HTTP POST', async () => {
        const { baseUrl, auditLines } = await boot();

        const health = await fetch(`${baseUrl}/healthz`);
        expect(health.status).toBe(200);
        expect(await health.text()).toBe('');

        const unauth = await fetch(`${baseUrl}/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: 'https://portal.example' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
        });
        expect(unauth.status).toBe(401);
        expect(unauth.headers.get('access-control-allow-origin')).toBe('https://portal.example');
        expect(auditLines.some((l) => JSON.parse(l).event === 'auth_refused')).toBe(true);

        const ok = await fetch(`${baseUrl}/mcp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json, text/event-stream',
                Authorization: 'Bearer bearer-token-xyz',
                Origin: 'https://portal.example',
            },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
        });
        expect(ok.status).toBe(200);
        const body = (await ok.json()) as { result: { tools: unknown[] } };
        expect(body.result.tools).toHaveLength(28);
    });

    it('validates CORS preflights without auth and rejects bad origins, methods and headers with 403', async () => {
        const { baseUrl } = await boot();

        const validPreflight = await fetch(`${baseUrl}/mcp`, {
            method: 'OPTIONS',
            headers: {
                Origin: 'https://portal.example',
                'Access-Control-Request-Method': 'POST',
                'Access-Control-Request-Headers': 'Authorization, Content-Type',
            },
        });
        expect(validPreflight.status).toBe(204);
        expect(validPreflight.headers.get('access-control-allow-origin')).toBe(
            'https://portal.example',
        );
        expect(validPreflight.headers.get('access-control-allow-methods')).toBe('POST');

        const badOrigin = await fetch(`${baseUrl}/mcp`, {
            method: 'OPTIONS',
            headers: {
                Origin: 'https://evil.example',
                'Access-Control-Request-Method': 'POST',
            },
        });
        expect(badOrigin.status).toBe(403);
        expect(badOrigin.headers.get('access-control-allow-origin')).toBeNull();
        expect(await badOrigin.text()).toBe('');

        const badHeader = await fetch(`${baseUrl}/mcp`, {
            method: 'OPTIONS',
            headers: {
                Origin: 'https://portal.example',
                'Access-Control-Request-Method': 'POST',
                'Access-Control-Request-Headers': 'X-Evil-Header',
            },
        });
        expect(badHeader.status).toBe(403);
        expect(badHeader.headers.get('access-control-allow-origin')).toBeNull();
    });
});

import { describe, expect, it, vi } from 'vitest';
import {
    AUTH_DISABLED_WARNING,
    TLS_INSECURE_WARNING,
    loadConfig,
    validateToolNameBudget,
} from '../src/config.js';

const REQUIRED = {
    ARCANE_URL: 'http://arcane:3552',
    ARCANE_API_KEY: 'synthetic-api-key',
};

async function load(env: Record<string, string>, files: Record<string, string> = {}) {
    return loadConfig({
        env: { ...env },
        readFile: async (path: string) => {
            if (path in files) return files[path]!;
            const error = new Error('missing') as NodeJS.ErrnoException;
            error.code = 'ENOENT';
            throw error;
        },
    });
}

describe('loadConfig basics', () => {
    it('applies defaults with only the required settings', async () => {
        const config = await load(REQUIRED);
        expect(config.arcaneUrl).toBe('http://arcane:3552');
        expect(String(config.apiKey)).toBe('[REDACTED]');
        expect(config.apiKey.reveal()).toBe('synthetic-api-key');
        expect(config.toolPreset).toBe('read-only');
        expect(config.transport).toBe('stdio');
        expect(config.httpHost).toBe('0.0.0.0');
        expect(config.httpPort).toBe(8080);
        expect(config.getRequestRetries).toBe(2);
        expect(config.retryBaseMs).toBe(200);
        expect(config.retryMaxMs).toBe(2000);
        expect(config.outputMaxBytes).toBe(1_048_576);
        expect(config.logOutputBytes).toBe(262_144);
        expect(config.logTruncation).toBe('newest');
        expect(config.toolTruncation).toBe('oldest');
        expect(config.logLevel).toBe('info');
        expect(config.enable).toEqual([]);
        expect(config.disable).toEqual([]);
    });

    it('requires ARCANE_URL and ARCANE_API_KEY with fixed safe errors', async () => {
        await expect(load({ ARCANE_API_KEY: 'k' })).rejects.toThrow('ARCANE_URL is required');
        await expect(load({ ARCANE_URL: 'http://h' })).rejects.toThrow(
            'ARCANE_API_KEY is required',
        );
        await expect(load({ ARCANE_URL: 'http://h', ARCANE_API_KEY: '' })).rejects.toThrow(
            'ARCANE_API_KEY is required',
        );
    });

    it('rejects invalid URLs without echoing them', async () => {
        for (const url of [
            'not a url',
            'ftp://host',
            'http://user:pass@host',
            'http://host?q=1',
            'http://host#f',
        ]) {
            const error = await load({ ...REQUIRED, ARCANE_URL: url }).catch((e: Error) => e);
            expect((error as Error).message).toBe(
                'Invalid configuration: ARCANE_URL must be an absolute HTTP(S) URL.',
            );
            expect((error as Error).message).not.toContain(url);
        }
    });

    it('accepts a base path', async () => {
        const config = await load({ ...REQUIRED, ARCANE_URL: 'http://host:3552/arcane/' });
        expect(config.arcaneUrl).toBe('http://host:3552/arcane/');
    });
});

describe('precedence and file handling', () => {
    it('prefers environment values over the config file', async () => {
        const config = await load(
            { ...REQUIRED, ARCANE_TOOL_PRESET: 'full' },
            { '/config/arcane-mcp.json': JSON.stringify({ ARCANE_TOOL_PRESET: 'operator' }) },
        );
        expect(config.toolPreset).toBe('full');
    });

    it('reads string values from the config file', async () => {
        const config = await load(REQUIRED, {
            '/config/arcane-mcp.json': JSON.stringify({
                ARCANE_TOOL_PRESET: 'operator',
                ARCANE_ENABLE: 'projects-write',
                LOG_LEVEL: 'debug',
            }),
        });
        expect(config.toolPreset).toBe('operator');
        expect(config.enable).toEqual(['projects-write']);
        expect(config.logLevel).toBe('debug');
    });

    it('treats a missing default file as empty', async () => {
        const config = await load(REQUIRED);
        expect(config.toolPreset).toBe('read-only');
    });

    it('fails on an explicitly configured file that is missing, malformed or non-object', async () => {
        await expect(load({ ...REQUIRED, ARCANE_CONFIG: '/custom.json' })).rejects.toThrow();
        await expect(load(REQUIRED, { '/config/arcane-mcp.json': '{not json' })).rejects.toThrow(
            'not valid JSON',
        );
        await expect(load(REQUIRED, { '/config/arcane-mcp.json': '[]' })).rejects.toThrow(
            'root must be an object',
        );
    });

    it('rejects unknown keys, non-string values and ARCANE_CONFIG in the file', async () => {
        await expect(
            load(REQUIRED, { '/config/arcane-mcp.json': JSON.stringify({ NOPE: 'x' }) }),
        ).rejects.toThrow('unknown config key NOPE');
        await expect(
            load(REQUIRED, { '/config/arcane-mcp.json': JSON.stringify({ LOG_LEVEL: 3 }) }),
        ).rejects.toThrow('must be a string');
        await expect(
            load(REQUIRED, { '/config/arcane-mcp.json': JSON.stringify({ ARCANE_CONFIG: '/x' }) }),
        ).rejects.toThrow('not a config key');
    });

    it('rejects unknown ARCANE_/MCP_ environment settings', async () => {
        await expect(load({ ...REQUIRED, ARCANE_NOPE: 'x' })).rejects.toThrow(
            'unknown setting ARCANE_NOPE',
        );
        await expect(load({ ...REQUIRED, MCP_NOPE: 'x' })).rejects.toThrow(
            'unknown setting MCP_NOPE',
        );
    });
});

describe('strict value grammar', () => {
    it('accepts only exact true/false booleans', async () => {
        await expect(load({ ...REQUIRED, ARCANE_TLS_INSECURE: 'True' })).rejects.toThrow(
            'exactly "true" or "false"',
        );
        await expect(load({ ...REQUIRED, ARCANE_TLS_INSECURE: '1' })).rejects.toThrow();
        const config = await load({ ...REQUIRED, ARCANE_TLS_INSECURE: 'true' });
        expect(config.tlsInsecure).toBe(true);
    });

    it('treats enum values as case-sensitive', async () => {
        await expect(load({ ...REQUIRED, ARCANE_TOOL_PRESET: 'Read-Only' })).rejects.toThrow(
            'unsupported value',
        );
        await expect(load({ ...REQUIRED, LOG_LEVEL: 'INFO' })).rejects.toThrow();
    });

    it('accepts only ASCII digits for numbers, rejecting signs, spaces and fractions', async () => {
        for (const value of ['-1', '+1', '1.5', '1e3', ' 1', '1 ', '0x10']) {
            await expect(load({ ...REQUIRED, ARCANE_REQUEST_TIMEOUT_S: value })).rejects.toThrow();
        }
        // An empty environment value falls through to the file/default, which
        // is valid; only nonempty malformed values are rejected.
        const config = await load({ ...REQUIRED, ARCANE_GET_RETRIES: '007' });
        expect(config.getRequestRetries).toBe(7);
    });

    it('rejects integers outside the safe range and enforces port bounds', async () => {
        await expect(
            load({ ...REQUIRED, ARCANE_LIST_MAX_LIMIT: '9007199254740993' }),
        ).rejects.toThrow('safe integer range');
        await expect(load({ ...REQUIRED, MCP_HTTP_PORT: '0' })).rejects.toThrow(
            'between 1 and 65535',
        );
        await expect(load({ ...REQUIRED, MCP_HTTP_PORT: '65536' })).rejects.toThrow();
    });

    it('trims, deduplicates and validates enable/disable lists', async () => {
        const config = await load({ ...REQUIRED, ARCANE_ENABLE: ' a , b ,a ' });
        expect(config.enable).toEqual(['a', 'b']);
        await expect(load({ ...REQUIRED, ARCANE_ENABLE: 'a,,b' })).rejects.toThrow(
            'must not be empty',
        );
        await expect(load({ ...REQUIRED, ARCANE_ENABLE: 'a, ' })).rejects.toThrow();
    });

    it('validates known tool names when a catalogue is supplied', async () => {
        await expect(
            loadConfig({
                env: { ...REQUIRED, ARCANE_ENABLE: 'nope' },
                readFile: async () => {
                    throw Object.assign(new Error('missing'), { code: 'ENOENT' });
                },
                knownToolNames: ['environment_list'],
            }),
        ).rejects.toThrow('unknown tool or group name');
    });
});

describe('cross-field rules', () => {
    it('requires auth-disabled to bind loopback only', async () => {
        await expect(
            load({
                ...REQUIRED,
                MCP_TRANSPORT: 'http',
                MCP_AUTH_DISABLED: 'true',
                MCP_AUTH_TOKEN: 'tok',
            }),
        ).rejects.toThrow('requires MCP_HTTP_HOST=127.0.0.1');
        const config = await load({
            ...REQUIRED,
            MCP_TRANSPORT: 'http',
            MCP_AUTH_DISABLED: 'true',
            MCP_HTTP_HOST: '127.0.0.1',
        });
        expect(config.authDisabled).toBe(true);
    });

    it('requires a valid bearer token for authenticated HTTP', async () => {
        await expect(load({ ...REQUIRED, MCP_TRANSPORT: 'http' })).rejects.toThrow(
            'MCP_AUTH_TOKEN is required',
        );
        await expect(
            load({ ...REQUIRED, MCP_TRANSPORT: 'http', MCP_AUTH_TOKEN: 'bad token!' }),
        ).rejects.toThrow('invalid format');
        const config = await load({
            ...REQUIRED,
            MCP_TRANSPORT: 'http',
            MCP_AUTH_TOKEN: 'abc.def~123+/-==',
        });
        expect(config.authToken?.reveal()).toBe('abc.def~123+/-==');
    });

    it('enforces retry delay ordering and output limit ceilings', async () => {
        await expect(
            load({ ...REQUIRED, ARCANE_RETRY_BASE_MS: '500', ARCANE_RETRY_MAX_MS: '100' }),
        ).rejects.toThrow('must not be below');
        await expect(
            load({ ...REQUIRED, MCP_OUTPUT_MAX_BYTES: '1000', MCP_LOG_OUTPUT_BYTES: '2000' }),
        ).rejects.toThrow('must not exceed MCP_OUTPUT_MAX_BYTES');
        await expect(
            load({ ...REQUIRED, ARCANE_LOG_MAX_LINES: '10', ARCANE_LOG_DEFAULT_LINES: '20' }),
        ).rejects.toThrow('must not exceed ARCANE_LOG_MAX_LINES');
    });

    it('validates connector, portal and prefix grammars', async () => {
        await expect(load({ ...REQUIRED, MCP_CONNECTOR_NAME: 'x'.repeat(17) })).rejects.toThrow(
            'MCP_CONNECTOR_NAME is invalid',
        );
        await expect(load({ ...REQUIRED, MCP_PORTAL_ID: 'has_underscore' })).rejects.toThrow(
            'MCP_PORTAL_ID is invalid',
        );
        await expect(load({ ...REQUIRED, MCP_TOOL_PREFIX: 'bad prefix!' })).rejects.toThrow(
            'invalid characters',
        );
    });

    it('rejects a prefix or origin containing a configured credential', async () => {
        // The prefix must not contain the whole API key as an exact substring.
        await expect(
            load({ ...REQUIRED, MCP_TOOL_PREFIX: 'pre-synthetic-api-key-post' }),
        ).rejects.toThrow('must not contain a credential');
        await expect(
            load({
                ...REQUIRED,
                MCP_TRANSPORT: 'http',
                MCP_AUTH_TOKEN: 'secrettoken',
                MCP_ALLOWED_ORIGINS: 'https://x-secrettoken.example',
            }),
        ).rejects.toThrow('must not contain a credential');
    });

    it('validates allowed origins strictly', async () => {
        await expect(load({ ...REQUIRED, MCP_ALLOWED_ORIGINS: '*' })).rejects.toThrow();
        await expect(load({ ...REQUIRED, MCP_ALLOWED_ORIGINS: 'null' })).rejects.toThrow();
        await expect(
            load({ ...REQUIRED, MCP_ALLOWED_ORIGINS: 'http://host/path' }),
        ).rejects.toThrow('must be origins');
        const config = await load({
            ...REQUIRED,
            MCP_ALLOWED_ORIGINS: 'https://a.example, https://b.example ,https://a.example',
        });
        expect(config.allowedOrigins).toEqual(['https://a.example', 'https://b.example']);
    });
});

describe('startup diagnostics', () => {
    it('emits the fixed TLS and auth-disabled warnings', async () => {
        const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
        await load({ ...REQUIRED, ARCANE_TLS_INSECURE: 'true' });
        expect(write).toHaveBeenCalledWith(`${TLS_INSECURE_WARNING}\n`);
        await load({
            ...REQUIRED,
            MCP_TRANSPORT: 'http',
            MCP_AUTH_DISABLED: 'true',
            MCP_HTTP_HOST: '127.0.0.1',
        });
        expect(write).toHaveBeenCalledWith(`${AUTH_DISABLED_WARNING}\n`);
        write.mockRestore();
    });
});

describe('validateToolNameBudget', () => {
    const base = { toolPrefix: '', connectorName: 'Arcane_MCP', portalId: 'arcane' };

    it('accepts names within both budgets', () => {
        expect(() => validateToolNameBudget(base, 'environment_list')).not.toThrow();
    });

    it('rejects a published name over 40 characters', () => {
        expect(() =>
            validateToolNameBudget({ ...base, toolPrefix: 'p'.repeat(30) }, 'environment_list'),
        ).toThrow('published tool name exceeds');
    });

    it('rejects a composed name over 64 characters', () => {
        // mcp__ (5) + connector (16) + __ (2) + portal (8) + _ (1) = 32,
        // so a 33-character published name reaches 65.
        expect(() =>
            validateToolNameBudget(
                { toolPrefix: '', connectorName: 'C'.repeat(16), portalId: 'p'.repeat(8) },
                'x'.repeat(33),
            ),
        ).toThrow('composed tool name exceeds');
        expect(() =>
            validateToolNameBudget(
                { toolPrefix: '', connectorName: 'C'.repeat(16), portalId: 'p'.repeat(8) },
                'x'.repeat(32),
            ),
        ).not.toThrow();
    });
});

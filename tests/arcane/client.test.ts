import { describe, expect, it, vi } from 'vitest';
import {
    ArcaneClient,
    TLS_INSECURE_WARNING,
    retryAfterMs,
    unwrapEnvelope,
    unwrapList,
} from '../../src/arcane/client.js';
import { ArcaneError } from '../../src/arcane/errors.js';
import { Secret } from '../../src/security/secret.js';

const KEY = new Secret('synthetic-api-key');
const ALLOWLIST = new Set(['containers:list']);

interface RecordedCall {
    url: URL;
    init: RequestInit;
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers },
    });
}

function scriptedFetcher(outcomes: Array<Response | Error>): {
    fetcher: typeof fetch;
    calls: RecordedCall[];
} {
    const calls: RecordedCall[] = [];
    let index = 0;
    const fetcher = (async (input: URL | string, init: RequestInit) => {
        calls.push({ url: new URL(String(input)), init });
        const outcome = outcomes[Math.min(index, outcomes.length - 1)];
        index += 1;
        if (outcome instanceof Error) throw outcome;
        return outcome;
    }) as unknown as typeof fetch;
    return { fetcher, calls };
}

function networkError(): Error {
    const error = new TypeError('fetch failed');
    return error;
}

function timeoutError(): Error {
    const error = new Error('The operation was aborted due to timeout');
    error.name = 'TimeoutError';
    return error;
}

describe('ArcaneClient construction', () => {
    it('rejects invalid base URLs with a fixed safe error', () => {
        for (const base of [
            'not a url',
            'ftp://host/arcane',
            'http://user:pass@host',
            'http://host?query=1',
            'http://host#fragment',
        ]) {
            expect(() => new ArcaneClient(base, KEY)).toThrow('Invalid Arcane URL.');
        }
    });

    it('strips trailing slashes from the base path', () => {
        const client = new ArcaneClient('http://host:3552/arcane///', KEY);
        expect(client.urlFor('/agents').href).toBe('http://host:3552/arcane/agents');
    });

    it('handles a root base URL without producing a double slash', () => {
        const client = new ArcaneClient('http://host:3552', KEY);
        expect(client.urlFor('/agents').href).toBe('http://host:3552/agents');
        const slashed = new ArcaneClient('http://host:3552/', KEY);
        expect(slashed.urlFor('/agents').href).toBe('http://host:3552/agents');
    });

    it('rejects operation paths that could alter the URL', () => {
        const client = new ArcaneClient('http://host:3552', KEY);
        expect(() => client.urlFor('agents')).toThrow('Invalid Arcane operation path.');
        expect(() => client.urlFor('//evil.example')).toThrow('Invalid Arcane operation path.');
        expect(() => client.urlFor('/agents?x=1')).toThrow('Invalid Arcane operation path.');
    });

    it('appends query parameters in order, skipping undefined', () => {
        const client = new ArcaneClient('http://host:3552', KEY);
        const url = client.urlFor('/agents', {
            search: 'web',
            type: ['a', 'b'],
            missing: undefined,
        });
        expect(url.searchParams.getAll('type')).toEqual(['a', 'b']);
        expect(url.search).toBe('?search=web&type=a&type=b');
    });

    it('emits the fixed TLS warning when verification is disabled', () => {
        const warn = vi.fn();
        const client = new ArcaneClient('http://host:3552', KEY, { tlsInsecure: true, warn });
        expect(warn).toHaveBeenCalledWith(TLS_INSECURE_WARNING);
        expect(TLS_INSECURE_WARNING).toBe('TLS certificate verification is disabled for Arcane.');
        return client.close();
    });

    it('defaults the TLS warning to stderr when no sink is supplied', () => {
        const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
        const client = new ArcaneClient('http://host:3552', KEY, { tlsInsecure: true });
        expect(write).toHaveBeenCalledWith(`${TLS_INSECURE_WARNING}\n`);
        write.mockRestore();
        return client.close();
    });
});

describe('ArcaneClient requests', () => {
    it('authenticates with the API key and returns the parsed body', async () => {
        const { fetcher, calls } = scriptedFetcher([jsonResponse({ data: { ok: true } })]);
        const client = new ArcaneClient('http://host:3552', KEY, { fetcher });
        const body = await client.request('GET', '/agents', { operationId: 'listEnvironments' });
        expect(body).toEqual({ data: { ok: true } });
        expect(calls).toHaveLength(1);
        const headers = calls[0]?.init.headers as Record<string, string>;
        expect(headers['X-API-Key']).toBe('synthetic-api-key');
        expect(headers['Accept']).toBe('application/json');
        expect(calls[0]?.init.redirect).toBe('error');
    });

    it('retries a 429 GET and succeeds', async () => {
        const { fetcher, calls } = scriptedFetcher([
            jsonResponse({ title: 'slow down' }, 429),
            jsonResponse({ data: [] }),
        ]);
        const sleeps: number[] = [];
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            sleep: async (ms) => {
                sleeps.push(ms);
            },
        });
        await client.request('GET', '/agents');
        expect(calls).toHaveLength(2);
        expect(sleeps).toEqual([200]);
    });

    it('exhausts GET retries and throws the http error', async () => {
        const { fetcher, calls } = scriptedFetcher([jsonResponse({}, 503)]);
        const sleeps: number[] = [];
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            getRetries: 2,
            sleep: async (ms) => {
                sleeps.push(ms);
            },
        });
        await expect(client.request('GET', '/agents')).rejects.toMatchObject({
            name: 'ArcaneError',
            kind: 'http',
            status: 503,
        });
        expect(calls).toHaveLength(3);
        expect(sleeps).toEqual([200, 400]);
    });

    it('honours Retry-After up to the configured cap', async () => {
        const { fetcher } = scriptedFetcher([
            jsonResponse({}, 429, { 'Retry-After': '5' }),
            jsonResponse({ data: [] }),
        ]);
        const sleeps: number[] = [];
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            retryMaxMs: 1_000,
            sleep: async (ms) => {
                sleeps.push(ms);
            },
        });
        await client.request('GET', '/agents');
        expect(sleeps).toEqual([1_000]);
    });

    it('never shortens the backoff with a shorter Retry-After', async () => {
        const { fetcher } = scriptedFetcher([
            jsonResponse({}, 429, { 'Retry-After': '0' }),
            jsonResponse({ data: [] }),
        ]);
        const sleeps: number[] = [];
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            sleep: async (ms) => {
                sleeps.push(ms);
            },
        });
        await client.request('GET', '/agents');
        expect(sleeps).toEqual([200]);
    });

    it('ignores invalid Retry-After values and falls back to backoff', async () => {
        const { fetcher } = scriptedFetcher([
            jsonResponse({}, 429, { 'Retry-After': 'soon, please' }),
            jsonResponse({ data: [] }),
        ]);
        const sleeps: number[] = [];
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            sleep: async (ms) => {
                sleeps.push(ms);
            },
        });
        await client.request('GET', '/agents');
        expect(sleeps).toEqual([200]);
    });

    it('never retries a non-GET request', async () => {
        const { fetcher, calls } = scriptedFetcher([jsonResponse({}, 503)]);
        const client = new ArcaneClient('http://host:3552', KEY, { fetcher });
        await expect(client.request('POST', '/containers/x/start')).rejects.toMatchObject({
            kind: 'http',
            status: 503,
        });
        expect(calls).toHaveLength(1);
    });

    it('retries connection failures for GET and reports transport when exhausted', async () => {
        const { fetcher, calls } = scriptedFetcher([networkError()]);
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            getRetries: 1,
            sleep: async () => undefined,
        });
        await expect(client.request('GET', '/agents')).rejects.toMatchObject({
            kind: 'transport',
        });
        expect(calls).toHaveLength(2);
    });

    it('reports a lost non-GET response as transport without retrying', async () => {
        const { fetcher, calls } = scriptedFetcher([networkError()]);
        const client = new ArcaneClient('http://host:3552', KEY, { fetcher });
        await expect(client.request('POST', '/projects/x/deploy')).rejects.toMatchObject({
            kind: 'transport',
        });
        expect(calls).toHaveLength(1);
    });

    it('treats per-attempt timeouts as retryable for GET', async () => {
        const { fetcher, calls } = scriptedFetcher([timeoutError(), jsonResponse({ data: [] })]);
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            sleep: async () => undefined,
        });
        await client.request('GET', '/agents');
        expect(calls).toHaveLength(2);
    });

    it('retries a GET whose response body fails to read', async () => {
        const brokenBody = {
            ok: true,
            status: 200,
            headers: new Headers(),
            text: async () => {
                throw new Error('read failed');
            },
        } as unknown as Response;
        const { fetcher, calls } = scriptedFetcher([brokenBody, jsonResponse({ data: [] })]);
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            sleep: async () => undefined,
        });
        await expect(client.request('GET', '/agents')).resolves.toEqual({ data: [] });
        expect(calls).toHaveLength(2);
    });

    it('reports an exhausted GET body-read failure as transport, never a raw exception', async () => {
        const brokenBody = {
            ok: true,
            status: 200,
            headers: new Headers(),
            text: async () => {
                throw new Error('read failed');
            },
        } as unknown as Response;
        const { fetcher } = scriptedFetcher([brokenBody]);
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            getRetries: 1,
            sleep: async () => undefined,
        });
        const error = await client.request('GET', '/agents').catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(ArcaneError);
        expect((error as ArcaneError).kind).toBe('transport');
        expect((error as ArcaneError).message).not.toContain('read failed');
    });

    it('reports a 200 with invalid JSON as invalid-response, keeping the received status', async () => {
        const { fetcher } = scriptedFetcher([
            new Response('<html>not json</html>', { status: 200 }),
        ]);
        const client = new ArcaneClient('http://host:3552', KEY, { fetcher });
        const error = await client.request('GET', '/agents').catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(ArcaneError);
        expect((error as ArcaneError).kind).toBe('invalid-response');
        expect((error as ArcaneError).status).toBe(200);
    });

    it('keeps the received status on an exhausted body-read failure', async () => {
        const brokenBody = {
            ok: true,
            status: 200,
            headers: new Headers(),
            text: async () => {
                throw new Error('read failed');
            },
        } as unknown as Response;
        const { fetcher } = scriptedFetcher([brokenBody]);
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            getRetries: 0,
            sleep: async () => undefined,
        });
        const error = await client.request('GET', '/agents').catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(ArcaneError);
        expect((error as ArcaneError).kind).toBe('transport');
        expect((error as ArcaneError).status).toBe(200);
    });

    it('leaves pre-response transport failures without a status', async () => {
        const { fetcher } = scriptedFetcher([networkError()]);
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            getRetries: 0,
            sleep: async () => undefined,
        });
        const error = await client.request('GET', '/agents').catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(ArcaneError);
        expect((error as ArcaneError).kind).toBe('transport');
        expect((error as ArcaneError).status).toBeUndefined();
    });

    it('identifies an allowlisted permission from a 403 without echoing text', async () => {
        const { fetcher } = scriptedFetcher([
            jsonResponse({ detail: 'permission denied: containers:list' }, 403),
        ]);
        const client = new ArcaneClient('http://host:3552', KEY, {
            fetcher,
            permissionAllowlist: ALLOWLIST,
        });
        const error = await client.request('GET', '/containers').catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(ArcaneError);
        expect((error as ArcaneError).permission).toBe('containers:list');
        expect((error as ArcaneError).message).not.toContain('permission denied');
    });
});

describe('retryAfterMs', () => {
    it('parses integer seconds and caps them', () => {
        expect(retryAfterMs('3', 0, 10_000)).toBe(3_000);
        expect(retryAfterMs('999999999999', 0, 2_000)).toBe(2_000);
        expect(retryAfterMs('  7  ', 0, 10_000)).toBe(7_000);
    });

    it('parses HTTP-dates against the wall clock, clamping past dates to zero', () => {
        const now = Date.parse('Wed, 19 Dec 2026 12:00:00 GMT');
        expect(retryAfterMs('Wed, 19 Dec 2026 12:00:05 GMT', now, 10_000)).toBe(5_000);
        expect(retryAfterMs('Wed, 19 Dec 2026 11:00:00 GMT', now, 10_000)).toBe(0);
        expect(retryAfterMs('Wed, 19 Dec 2026 13:00:00 GMT', now, 1_000)).toBe(1_000);
    });

    it('interprets timezone-less asctime dates as UTC regardless of host timezone', () => {
        const originalTz = process.env.TZ;
        process.env.TZ = 'Etc/GMT+5';
        try {
            // asctime form: "Sat Dec 19 12:00:05 2026" is 5 seconds after the
            // wall clock below when read as UTC. A local-time interpretation
            // under Etc/GMT+5 would shift the delay by hours.
            const wallClock = Date.parse('Sat Dec 19 12:00:00 UTC 2026');
            expect(retryAfterMs('Sat Dec 19 12:00:05 2026', wallClock, 10_000)).toBe(5_000);
        } finally {
            if (originalTz === undefined) delete process.env.TZ;
            else process.env.TZ = originalTz;
        }
    });

    it('ignores invalid values', () => {
        expect(retryAfterMs(null, 0, 1_000)).toBeUndefined();
        expect(retryAfterMs('', 0, 1_000)).toBeUndefined();
        expect(retryAfterMs('-5', 0, 1_000)).toBeUndefined();
        expect(retryAfterMs('1.5', 0, 1_000)).toBeUndefined();
    });
});

describe('envelope helpers', () => {
    it('unwraps data and rejects success:false', () => {
        expect(unwrapEnvelope({ success: true, data: { id: 'x' } })).toEqual({ id: 'x' });
        expect(() => unwrapEnvelope({ success: false, message: 'nope' })).toThrow(ArcaneError);
        expect(unwrapEnvelope({ currentVersion: '3.4.2' })).toEqual({ currentVersion: '3.4.2' });
    });

    it('unwraps paginated lists', () => {
        const list = unwrapList({
            success: true,
            data: [{ id: 'a' }, { id: 'b' }],
            pagination: { currentPage: 1, totalItems: 2, hasNextPage: false },
        });
        expect(list.items).toEqual([{ id: 'a' }, { id: 'b' }]);
        expect(list.pagination.totalItems).toBe(2);
    });

    it('rejects a list envelope whose data is not an array', () => {
        expect(() => unwrapList({ success: true, data: { not: 'a list' } })).toThrow(ArcaneError);
    });
});

describe('Secret', () => {
    it('never stringifies or serialises its value', () => {
        const secret = new Secret('synthetic-api-key');
        expect(String(secret)).toBe('[REDACTED]');
        expect(JSON.stringify({ key: secret })).toBe('{"key":"[REDACTED]"}');
        expect(secret.reveal()).toBe('synthetic-api-key');
    });
});

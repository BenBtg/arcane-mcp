import { describe, expect, it, vi } from 'vitest';
import { ArcaneClient, unwrapEnvelope } from '../../src/arcane/client.js';

describe('Arcane client', () => {
  it('unwraps successful data and rejects unsuccessful envelopes', () => {
    const envelope = { success: true, data: [1, 2], pagination: { totalItems: 2 } };
    expect(unwrapEnvelope(envelope)).toEqual([1, 2]);
    expect(envelope.pagination.totalItems).toBe(2);
    expect(() => unwrapEnvelope({ success: false, data: [] })).toThrow();
  });

  it('uses the API prefix and key and preserves the response envelope', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 'one' }], pagination: { hasNextPage: true } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new ArcaneClient('http://arcane:3552', 'secret', { fetcher });
    const result = await client.request('list-containers', {
      method: 'GET',
      path: '/agents/0/containers',
      query: { start: 5, search: 'a b' },
    });
    expect(result).toEqual({ data: [{ id: 'one' }], pagination: { hasNextPage: true } });
    const [url, options] = fetcher.mock.calls[0];
    expect(String(url)).toBe('http://arcane:3552/api/agents/0/containers?start=5&search=a+b');
    expect(new Headers(options?.headers).get('X-API-Key')).toBe('secret');
    expect(options?.redirect).toBe('error');
  });

  it('retries transient GET failures, but never POST failures', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }));
    const client = new ArcaneClient('http://arcane:3552', 'secret', {
      fetcher,
      sleep: async () => {},
    });
    await client.request('list-containers', { method: 'GET', path: '/agents/0/containers' });
    await expect(
      client.request('create-container', { method: 'POST', path: '/agents/0/containers', body: {} }),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('surfaces Arcane problem details and does not retry permission errors', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ title: 'Forbidden', detail: 'permission denied: containers:read' }), {
        status: 403,
        headers: { 'content-type': 'application/problem+json' },
      }),
    );
    const client = new ArcaneClient('http://arcane:3552', 'secret', { fetcher });
    await expect(
      client.request('get-container', { method: 'GET', path: '/agents/0/containers/id' }),
    ).rejects.toMatchObject({ status: 403, permission: 'containers:read' });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('does not report success for a failed JSON envelope', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: false, message: 'request failed' }), { status: 200 }),
    );
    const client = new ArcaneClient('http://arcane:3552', 'secret', { fetcher });
    await expect(
      client.request('get-container', { method: 'GET', path: '/agents/0/containers/test' }),
    ).rejects.toThrow('request failed');
  });

  it('rejects path traversal before making a request', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = new ArcaneClient('http://arcane:3552', 'secret', { fetcher });
    await expect(
      client.request('get-container', { method: 'GET', path: '/agents/%2e%2e/settings' }),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('refuses paths, methods, and query parameters not defined for the operation', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = new ArcaneClient('http://arcane:3552', 'secret', { fetcher });
    await expect(
      client.request('get-container', { method: 'GET', path: '/agents/0/settings' }),
    ).rejects.toThrow('get-container');
    await expect(
      client.request('get-container', { method: 'POST', path: '/agents/0/containers/test' }),
    ).rejects.toThrow('get-container');
    await expect(
      client.request('get-container', {
        method: 'GET',
        path: '/agents/0/containers/test',
        // @ts-expect-error Invalid query is intentional for the runtime guard.
        query: { invented: 'yes' },
      }),
    ).rejects.toThrow('invented');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('aborts timed-out requests and warns on insecure TLS opt-in', async () => {
    const warn = vi.fn();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      async (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const client = new ArcaneClient('https://arcane:3552', 'secret', {
      fetcher,
      warn,
      timeoutMs: 10,
      tlsInsecure: true,
    });
    await expect(
      client.request('create-container', { method: 'POST', path: '/agents/0/containers', body: {} }),
    ).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    await client.close();
  });
});

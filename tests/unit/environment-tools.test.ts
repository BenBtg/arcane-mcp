import { describe, expect, it, vi } from 'vitest';
import { ArcaneClient } from '../../src/arcane/client.js';
import { environmentGet, environmentList } from '../../src/tools/environments.js';
import { versionGet } from '../../src/tools/system.js';

function client() {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const response = url.pathname.endsWith('/agents')
      ? { data: [{ id: 'one', name: 'home', status: 'online' }], success: true, pagination: { hasNextPage: false, totalItems: 1 } }
      : url.pathname.endsWith('/agents/one/version')
        ? { data: { currentVersion: '3.3.0' }, success: true }
        : url.pathname.endsWith('/version')
          ? { currentVersion: '3.3.0' }
          : { data: { id: 'one', name: 'home', status: 'online' }, success: true };
    return new Response(JSON.stringify(response));
  });
  return new ArcaneClient('http://arcane.test', 'key', { fetcher });
}

describe('environment and version tools', () => {
  it('lists environments with pagination', async () => {
    const result = await environmentList.handler({}, client());
    expect(result.text).toContain('home');
    expect(result.text).toContain('Showing 1 of 1');
  });

  it('resolves environment names before fetching details', async () => {
    const result = await environmentGet.handler({ environment: 'home' }, client());
    expect(result.text).toContain('one');
    expect(result.text).toContain('online');
  });

  it('reports the pin and warns on a mismatched version', async () => {
    const result = await versionGet.handler({}, client());
    expect(result.text).toContain('3.3.0');
    expect(result.text).toContain('3.4.0');
    expect(result.text).toMatch(/warning/i);
  });
});

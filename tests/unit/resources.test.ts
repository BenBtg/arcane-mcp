import { describe, expect, it, vi } from 'vitest';
import { ArcaneClient } from '../../src/arcane/client.js';
import { imageGet, imageList, imageUpdateSummary } from '../../src/tools/images.js';
import { networkGet, networkList } from '../../src/tools/networks.js';
import { volumeGet, volumeList, volumeUsage } from '../../src/tools/volumes.js';

function setup() {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const result = url.pathname.endsWith('/agents')
      ? { data: [{ id: 'one', name: 'home', status: 'online' }], success: true, pagination: { hasNextPage: false } }
      : { data: [{ name: 'example' }], success: true, pagination: { totalItems: 7 } };
    return new Response(JSON.stringify(result));
  });
  return { client: new ArcaneClient('http://arcane.test', 'key', { fetcher }), fetcher };
}

describe('image, volume and network reads', () => {
  it.each([
    [imageList, '/images'],
    [volumeList, '/volumes'],
    [networkList, '/networks'],
  ])('%s forwards pagination and reports the total', async (tool, path) => {
    const { client, fetcher } = setup();
    const result = await tool.handler({ start: 5, limit: 2, search: 'example' }, client);
    expect(result.text).toContain('Showing 1 of 7 (start=5, limit=2)');
    const url = new URL(String(fetcher.mock.calls.at(-1)?.[0]));
    expect(url.pathname).toBe(`/api/agents/one${path}`);
    expect(url.searchParams.get('search')).toBe('example');
    expect(url.searchParams.get('start')).toBe('5');
  });

  it.each([
    [imageGet, { imageId: 'nginx' }, '/images/nginx'],
    [imageUpdateSummary, {}, '/images/updates/summary'],
    [volumeGet, { volumeName: 'data' }, '/volumes/data'],
    [volumeUsage, { volumeName: 'data' }, '/volumes/data/usage'],
    [networkGet, { networkId: 'bridge' }, '/networks/bridge'],
  ])('%s requests the intended endpoint', async (tool, input, path) => {
    const { client, fetcher } = setup();
    await tool.handler(input, client);
    expect(new URL(String(fetcher.mock.calls.at(-1)?.[0])).pathname).toBe(`/api/agents/one${path}`);
  });

  it('rejects path traversal before calling the resource endpoint', async () => {
    const { client, fetcher } = setup();
    await expect(volumeGet.handler({ volumeName: '../etc' }, client)).rejects.toThrow('Invalid path segment');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

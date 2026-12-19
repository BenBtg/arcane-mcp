import { describe, expect, it, vi } from 'vitest';
import { ArcaneClient } from '../../src/arcane/client.js';
import { resolveEnvironment } from '../../src/tools/environments.js';

function clientWithPages(pages: { id: string; name: string }[][]) {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const start = Number(url.searchParams.get('start') ?? 0);
    const index = start === 0 ? 0 : 1;
    return new Response(JSON.stringify({
      success: true,
      data: pages[index],
      pagination: { hasNextPage: index + 1 < pages.length },
    }));
  });
  return new ArcaneClient('http://arcane.test', 'key', { fetcher });
}

describe('environment resolution', () => {
  const environments = [
    { id: 'one-id', name: 'one' },
    { id: 'two-id', name: 'two' },
  ];

  it('resolves an ID or a name, including later pages', async () => {
    const client = clientWithPages([[environments[0]], [environments[1]]]);
    await expect(resolveEnvironment(client, 'one-id')).resolves.toBe('one-id');
    await expect(resolveEnvironment(client, 'two')).resolves.toBe('two-id');
  });

  it('uses the only environment or configured default', async () => {
    await expect(resolveEnvironment(clientWithPages([[environments[0]]]))).resolves.toBe('one-id');
    await expect(resolveEnvironment(clientWithPages([environments]), undefined, 'two')).resolves.toBe('two-id');
  });

  it('lists choices when selection is ambiguous or missing', async () => {
    const client = clientWithPages([environments]);
    await expect(resolveEnvironment(client)).rejects.toThrow('one (one-id), two (two-id)');
    await expect(resolveEnvironment(client, 'missing')).rejects.toThrow('one (one-id), two (two-id)');
    await expect(resolveEnvironment(clientWithPages([[]]))).rejects.toThrow('No environments');
  });

  it('rejects duplicate names but accepts an exact ID', async () => {
    const client = clientWithPages([[{ id: 'first', name: 'same' }, { id: 'second', name: 'same' }]]);
    await expect(resolveEnvironment(client, 'same')).rejects.toThrow('use an ID');
    await expect(resolveEnvironment(client, 'first')).resolves.toBe('first');
  });

  it('rejects a pagination response that cannot make progress', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: [], pagination: { hasNextPage: true } })),
    );
    const client = new ArcaneClient('http://arcane.test', 'key', { fetcher });
    await expect(resolveEnvironment(client)).rejects.toThrow('pagination');
    expect(fetcher).toHaveBeenCalledOnce();
  });
});

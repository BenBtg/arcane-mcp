import { describe, expect, it } from 'vitest';
import { ArcaneClient } from '../../src/arcane/client.js';
import { resolveEnvironment } from '../../src/arcane/environment.js';
import { Secret } from '../../src/security/secret.js';

function mockClient(items: Array<{ id: string; name?: string }>): ArcaneClient {
    return new ArcaneClient('http://arcane.invalid', new Secret('k'), {
        fetcher: async () =>
            new Response(
                JSON.stringify({
                    success: true,
                    data: items,
                    pagination: { totalItems: items.length },
                }),
                {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                },
            ),
    });
}

describe('environment resolution (T021, T022)', () => {
    it('selects the sole environment by default when selector is omitted', async () => {
        const client = mockClient([{ id: 'env-1', name: 'prod' }]);
        const env = await resolveEnvironment(client, undefined, undefined);
        expect(env).toEqual({ id: 'env-1', name: 'prod' });
    });

    it('resolves by exact ID first and exact name second', async () => {
        const client = mockClient([
            { id: 'env-1', name: 'staging' },
            { id: 'env-2', name: 'prod' },
        ]);
        expect((await resolveEnvironment(client, 'env-2', undefined)).id).toBe('env-2');
        expect((await resolveEnvironment(client, 'staging', undefined)).id).toBe('env-1');
    });

    it('fails with an environment error when multiple exist and no selector is given, or names are duplicated', async () => {
        const multi = mockClient([
            { id: 'env-1', name: 'dup' },
            { id: 'env-2', name: 'dup' },
        ]);
        await expect(resolveEnvironment(multi, undefined, undefined)).rejects.toThrow(
            'No unambiguous Arcane environment could be selected.',
        );
        await expect(resolveEnvironment(multi, 'dup', undefined)).rejects.toThrow(
            'No unambiguous Arcane environment could be selected.',
        );
        await expect(resolveEnvironment(multi, 'missing', undefined)).rejects.toThrow(
            'No unambiguous Arcane environment could be selected.',
        );
    });
});

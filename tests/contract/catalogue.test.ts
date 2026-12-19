import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { catalogue } from '../../src/catalogue/index.js';
import type { ToolDef } from '../../src/catalogue/types.js';
import { runToolContract } from './generate.js';

function fixture(): ToolDef {
  return {
    name: 'container_counts',
    title: 'Container counts',
    description: 'Read container counts',
    group: 'containers',
    class: 'read',
    operations: [{ operationId: 'container-status-counts' }],
    permissions: ['containers:list'],
    input: z.object({ environment: z.string() }),
    exampleInput: { environment: '0' },
    idempotent: true,
    openWorld: false,
    handler: async (args, client) => {
      await client.request('container-status-counts', {
        method: 'GET',
        path: `/agents/${String(args.environment)}/containers/counts`,
      });
      return { text: 'Container counts available' };
    },
  };
}

describe('generated contract harness', () => {
  it('executes a tool against a generated response and captures its request', async () => {
    const result = await runToolContract(fixture());
    expect(result.calls).toEqual(['container-status-counts']);
    expect(result.text).toBe('Container counts available');
  });

  it('rejects undocumented request query parameters', async () => {
    const tool = fixture();
    tool.handler = async (_args, client) => {
      await client.request('container-status-counts', {
        method: 'GET',
        path: '/agents/0/containers/counts',
        // @ts-expect-error Invalid query is intentional for the contract test.
        query: { invented: 'value' },
      });

      return { text: 'Counts available' };
    };
    await expect(runToolContract(tool)).rejects.toThrow('invented');
  });

  it('rejects an undocumented request body', async () => {
    const tool = fixture();
    tool.operations = [{ operationId: 'delete-container' }];
    tool.handler = async (_args, client) => {
      await client.request('delete-container', {
        method: 'DELETE',
        path: '/agents/0/containers/example',
        // @ts-expect-error This operation does not accept a body.
        body: { unexpected: true },
      });
      return { text: 'Counts available' };
    };
    await expect(runToolContract(tool)).rejects.toThrow('undocumented application/json body');
  });

  it('validates request bodies against referenced OpenAPI schemas', async () => {
    const tool = fixture();
    tool.name = 'container_create';
    tool.operations = [{ operationId: 'create-container' }];
    tool.handler = async (_args, client) => {
      await client.request('create-container', {
        method: 'POST',
        path: '/agents/0/containers',
        // @ts-expect-error Invalid body is intentional for the contract test.
        body: { image: 'nginx', privileged: 'not-a-boolean' },
      });
      return { text: 'Container created' };
    };
    await expect(runToolContract(tool)).rejects.toThrow('request body does not match');
  });

  for (const tool of catalogue) {
    it(`checks ${tool.name} against the pinned API`, async () => {
      await runToolContract(tool);
    });
  }
});

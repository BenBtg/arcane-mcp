import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ArcaneClient } from '../../src/arcane/client.js';
import { ArcaneError } from '../../src/arcane/errors.js';
import type { ToolDef } from '../../src/catalogue/types.js';
import { createServer } from '../../src/server.js';

describe('MCP tool access', () => {
  it('hides disabled tools and refuses and audits direct calls', async () => {
    const handler = vi.fn(async () => ({ text: 'changed' }));
    const tools: ToolDef[] = [
      {
        name: 'project_create',
        title: 'Create project',
        description: 'Create a project',
        group: 'projects-write',
        class: 'write',
        operations: [{ operationId: 'create-project' }],
        permissions: ['projects:create'],
        input: z.object({ envContent: z.string().optional() }),
        idempotent: false,
        openWorld: false,
        exampleInput: {},
        handler,
      },
    ];
    const audit: unknown[] = [];
    const server = createServer(tools, new Set(), {
      client: new ArcaneClient('http://arcane:3552', 'secret'),
      audit: (record) => { audit.push(record); },
    });
    const client = new Client({ name: 'test', version: '1' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    expect((await client.listTools()).tools).toEqual([]);
    const result = await client.callTool({
      name: 'project_create',
      arguments: { envContent: 'TOKEN=secret-value' },
    });
    expect(result.isError).toBe(true);
    expect(handler).not.toHaveBeenCalled();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ tool: 'project_create', outcome: 'refused' });
    expect(JSON.stringify(audit)).not.toContain('secret-value');
    await client.close();
    await server.close();
  });

  it('redacts handler errors and audits the Arcane status', async () => {
    const tools: ToolDef[] = [
      {
        name: 'project_create',
        title: 'Create project',
        description: 'Create a project',
        group: 'projects-write',
        class: 'write',
        operations: [{ operationId: 'create-project' }],
        permissions: ['projects:create'],
        input: z.object({ envContent: z.string() }),
        idempotent: false,
        openWorld: false,
        exampleInput: { envContent: 'TOKEN=example' },
        handler: async () => {
          throw new ArcaneError(403, 'create-project', 'Forbidden', 'secret-value was rejected');
        },
      },
    ];
    const audit: unknown[] = [];
    const server = createServer(tools, new Set(['project_create']), {
      client: new ArcaneClient('http://arcane:3552', 'secret'),
      audit: (record) => { audit.push(record); },
    });
    const client = new Client({ name: 'test', version: '1' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(['project_create']);
    const result = await client.callTool({
      name: 'project_create',
      arguments: { envContent: 'TOKEN=secret-value' },
    });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain('secret-value');
    expect(audit[0]).toMatchObject({ outcome: 'error', status: 403 });
    await client.close();
    await server.close();
  });
});

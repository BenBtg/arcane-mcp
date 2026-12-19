import type { ArcaneClient } from '../arcane/client.js';
import { z } from 'zod';
import { pathSegment } from '../arcane/paths.js';
import type { ToolDef } from '../catalogue/types.js';
import { listFooter } from './format.js';

export const environmentInput = z.string().min(1).max(256).optional();
const listInput = z.object({
  search: z.string().optional(),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).optional(),
  start: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(100).default(50),
}).strict();
const getInput = z.object({ environment: environmentInput }).strict();

export const environmentList: ToolDef = {
  name: 'environment_list',
  title: 'List environments',
  description: 'List the environments accessible to the Arcane API key.',
  group: 'environments',
  class: 'read',
  operations: [{ operationId: 'listEnvironments', parameters: { query: ['search', 'sort', 'order', 'start', 'limit'] } }],
  permissions: [],
  input: listInput,
  exampleInput: {},
  idempotent: true,
  openWorld: false,
  handler: async (args, client) => {
    const query = listInput.parse(args);
    const result = await client.request('listEnvironments', { method: 'GET', path: '/agents', query });
    const items = result.data ?? [];
    return {
      text: [
        'Environments:',
        ...items.map((item) => `${item.name || 'unknown'} (${item.id}): ${item.status || 'unknown'}`),
        listFooter(items.length, result.pagination.totalItems, query.start, query.limit),
      ].join('\n'),
    };
  },
};

export const environmentGet: ToolDef = {
  name: 'environment_get',
  title: 'Get environment',
  description: 'Get an environment by ID or name.',
  group: 'environments',
  class: 'read',
  operations: [{ operationId: 'listEnvironments' }, { operationId: 'getEnvironment' }],
  permissions: ['environments:read'],
  input: getInput,
  exampleInput: { environment: 'string' },
  idempotent: true,
  openWorld: false,
  handler: async (args, client) => {
    const { environment } = getInput.parse(args);
    const id = await resolveEnvironment(client, environment, client.defaultEnvironment);
    const result = await client.request('getEnvironment', { method: 'GET', path: `/agents/${pathSegment(id)}` });
    const item = result.data;
    return { text: `Environment ${item.name || 'unknown'} (${item.id}): ${item.status || 'unknown'}` };
  },
};

export async function resolveEnvironment(
  client: ArcaneClient,
  requested?: string,
  defaultEnvironment?: string,
): Promise<string> {
  const environments: { id: string; name?: string }[] = [];
  let start = 0;
  for (;;) {
    const response = await client.request('listEnvironments', {
      method: 'GET',
      path: '/agents',
      query: { start, limit: 100 },
    });
    const items = response.data ?? [];
    environments.push(...items);
    if (!response.pagination.hasNextPage) break;
    if (items.length === 0) throw new Error('Environment pagination did not advance');
    start += items.length;
  }
  if (!environments.length) throw new Error('No environments are available');
  const selection = requested ?? defaultEnvironment;
  if (!selection && environments.length === 1) return environments[0].id;
  const choices = environments.map(({ id, name }) => `${name || 'unknown'} (${id})`).join(', ');
  if (!selection) throw new Error(`Select an environment by name or ID: ${choices}`);
  const id = environments.find((environment) => environment.id === selection);
  if (id) return id.id;
  const matches = environments.filter((environment) => environment.name === selection);
  if (matches.length > 1) throw new Error(`Duplicate environment name; use an ID: ${choices}`);
  if (matches.length === 1) return matches[0].id;
  throw new Error(`Environment not found; choose a name or ID: ${choices}`);
}

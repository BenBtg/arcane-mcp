import { z } from 'zod';
import type { ArcaneClient } from '../arcane/client.js';
import type { operations } from '../arcane/generated.js';
import type { ToolDef, ToolResult } from '../catalogue/types.js';
import { environmentInput, resolveEnvironment } from './environments.js';
import { formatValue, listFooter } from './format.js';

export const pageInput = z.object({
  environment: environmentInput,
  search: z.string().optional(),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).optional(),
  start: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(100).default(50),
}).strict();
export const envInput = z.object({ environment: environmentInput }).strict();
export const idInput = z.string().min(1).max(256);

export function readTool<S extends z.ZodRawShape>(options: {
  name: string;
  title: string;
  group: string;
  operationId: keyof operations;
  permissions: string[];
  input: z.ZodObject<S>;
  exampleInput: Record<string, unknown>;
  run: (args: z.output<z.ZodObject<S>>, environment: string, client: ArcaneClient) => Promise<ToolResult>;
}): ToolDef {
  return {
    name: options.name,
    title: options.title,
    description: options.title,
    group: options.group,
    class: 'read',
    operations: [{ operationId: 'listEnvironments' }, { operationId: options.operationId }],
    permissions: options.permissions,
    input: options.input,
    exampleInput: options.exampleInput,
    idempotent: true,
    openWorld: false,
    handler: async (args, client) => {
      const input = options.input.parse(args);
      const { environment } = z.object({ environment: environmentInput }).parse(input);
      const id = await resolveEnvironment(client, environment, client.defaultEnvironment);
      return options.run(input, id, client);
    },
  };
}

export function listResult(
  title: string,
  result: { data: unknown[] | null; pagination: { totalItems: number }; failedEnvironments?: unknown[] | null },
  query: { start: number; limit: number },
): ToolResult {
  ensureComplete(result);
  const items = result.data ?? [];
  return {
    text: `${title}:\n${formatValue(items)}\n${listFooter(items.length, result.pagination.totalItems, query.start, query.limit)}`,
  };
}

export function detailResult(
  title: string,
  result: { data: unknown; failedEnvironments?: unknown[] | null },
): ToolResult {
  ensureComplete(result);
  return { text: `${title}:\n${formatValue(result.data)}` };
}

function ensureComplete(result: { failedEnvironments?: unknown[] | null }): void {
  if (result.failedEnvironments?.length) throw new Error('Arcane returned an incomplete environment response');
}

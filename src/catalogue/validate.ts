import { z } from 'zod';
import type { ToolDef } from './types.js';

const specSchema = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
});
const permissionsSchema = z.record(z.string(), z.array(z.string()));
const actionsSchema = z.record(
  z.string(),
  z.object({ parameter: z.string(), actions: z.record(z.string(), z.string()) }),
);
const operationSchema = z.object({
  operationId: z.string(),
  parameters: z.array(
    z.object({
      name: z.string(),
      in: z.string(),
      schema: z.object({ enum: z.array(z.unknown()).optional() }).optional(),
    }),
  ).optional(),
});
const noRoutePermission = new Set(['getVersion', 'listEnvironments']);
const methods = new Set(['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace']);

export function validateCatalogue(
  tools: readonly ToolDef[],
  specInput: unknown,
  permissionsInput: unknown,
  actionsInput: unknown,
): void {
  const spec = specSchema.parse(specInput);
  const permissions = permissionsSchema.parse(permissionsInput);
  const actions = actionsSchema.parse(actionsInput);
  const operations = new Map<string, z.infer<typeof operationSchema>>();
  for (const path of Object.values(spec.paths)) {
    for (const [method, value] of Object.entries(path)) {
      if (!methods.has(method)) continue;
      const operation = operationSchema.parse(value);
      if (operations.has(operation.operationId)) throw new Error(`Duplicate operation ${operation.operationId}`);
      operations.set(operation.operationId, operation);
    }
  }
  const names = new Set<string>();
  for (const tool of tools) {
    if (!/^[a-z]+(?:_[a-z]+)+$/.test(tool.name) || tool.name.startsWith('arcane_') || tool.name.length > 30) {
      throw new Error(`Invalid tool name: ${tool.name}`);
    }
    if (names.has(tool.name)) throw new Error(`duplicate tool name: ${tool.name}`);
    names.add(tool.name);
    if (!tool.input.safeParse(tool.exampleInput).success) throw new Error(`${tool.name}: invalid example input`);
    if (!tool.operations.length) throw new Error(`${tool.name} has no Arcane operations`);
    const required = new Set<string>();
    for (const reference of tool.operations) {
      const operation = operations.get(reference.operationId);
      if (!operation) throw new Error(`${tool.name}: unknown operation ${reference.operationId}`);
      for (const kind of ['path', 'query'] as const) {
        for (const name of reference.parameters?.[kind] ?? []) {
          if (!operation.parameters?.some((parameter) => parameter.in === kind && parameter.name === name)) {
            throw new Error(`${tool.name}: unknown ${kind} parameter ${name}`);
          }
        }
      }
      for (const [key, value] of Object.entries(reference.fixedQuery ?? {})) {
        const parameter = operation.parameters?.find((item) => item.in === 'query' && item.name === key);
        if (!parameter) throw new Error(`${tool.name}: unknown query parameter ${key}`);
        if (parameter.schema?.enum && !parameter.schema.enum.includes(value)) {
          throw new Error(`${tool.name}: invalid value for query parameter ${key}`);
        }
      }
      const operationActions = actions[reference.operationId];
      if (operationActions) {
        const value = reference.fixedQuery?.[operationActions.parameter];
        const permission = value && operationActions.actions[value];
        if (!permission) throw new Error(`${tool.name}: missing action-specific permission`);
        required.add(permission);
      } else {
        const operationPermissions = permissions[reference.operationId];
        if (!operationPermissions && !noRoutePermission.has(reference.operationId)) {
          throw new Error(`${tool.name}: missing permission mapping for ${reference.operationId}`);
        }
        for (const permission of operationPermissions ?? []) required.add(permission);
      }
    }
    for (const permission of required) {
      if (!tool.permissions.includes(permission)) throw new Error(`${tool.name}: missing permission ${permission}`);
    }
    for (const permission of tool.permissions) {
      if (!required.has(permission)) throw new Error(`${tool.name}: unexpected permission ${permission}`);
    }
  }
}

export function validateComposedNames(
  tools: readonly ToolDef[],
  connector = 'Arcane_MCP',
  portal = 'arcane',
  prefix = '',
): void {
  for (const tool of tools) {
    const composed = `mcp__${connector}__${portal}_${prefix}${tool.name}`;
    if (`${prefix}${tool.name}`.length > 40 || composed.length > 64) {
      throw new Error(`Tool name ${tool.name} exceeds the client or portal length limit`);
    }
  }
}

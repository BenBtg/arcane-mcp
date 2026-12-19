import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { ToolDef } from '../../src/catalogue/types.js';
import { validateCatalogue, validateComposedNames } from '../../src/catalogue/validate.js';

const spec: unknown = JSON.parse(readFileSync('spec/arcane-openapi.v3.4.0.json', 'utf8'));
const permissions: unknown = JSON.parse(readFileSync('spec/arcane-permissions.v3.4.0.json', 'utf8'));
const actions: unknown = JSON.parse(readFileSync('spec/arcane-action-permissions.v3.4.0.json', 'utf8'));

function tool(): ToolDef {
  return {
    name: 'container_start',
    title: 'Start container',
    description: 'Start a container',
    group: 'containers-write',
    class: 'write',
    operations: [{ operationId: 'container-action', fixedQuery: { action: 'start' } }],
    permissions: ['containers:start'],
    input: z.object({}),
    idempotent: false,
    openWorld: false,
    exampleInput: {},
    handler: async () => ({ text: 'Started' }),
  };
}

describe('catalogue validation', () => {
  it('accepts a pinned operation and its exact action permission', () => {
    expect(() => validateCatalogue([tool()], spec, permissions, actions)).not.toThrow();
  });

  it('rejects unknown fixed query parameters and enum values', () => {
    const invalid = tool();
    invalid.operations[0].fixedQuery = { action: 'explode' };
    expect(() => validateCatalogue([invalid], spec, permissions, actions)).toThrow('action');
    invalid.operations[0].fixedQuery = { nonexistent: 'x' };
    expect(() => validateCatalogue([invalid], spec, permissions, actions)).toThrow('nonexistent');
  });

  it('rejects undeclared path or query parameter names', () => {
    const invalid = tool();
    invalid.operations[0].parameters = { path: ['unknown'] };
    expect(() => validateCatalogue([invalid], spec, permissions, actions)).toThrow('unknown');
  });

  it('rejects a permission belonging to a different action', () => {
    const invalid = tool();
    invalid.permissions = ['containers:stop'];
    expect(() => validateCatalogue([invalid], spec, permissions, actions)).toThrow('containers:start');
  });

  it('rejects duplicate or oversized names', () => {
    expect(() => validateCatalogue([tool(), tool()], spec, permissions, actions)).toThrow('duplicate');
    const invalid = tool();
    invalid.name = 'longer_than_thirty_characters_tool';
    expect(() => validateCatalogue([invalid], spec, permissions, actions)).toThrow('name');
  });

  it('rejects sample input that cannot pass the tool schema', () => {
    const invalid = tool();
    invalid.input = z.object({ id: z.string() });
    expect(() => validateCatalogue([invalid], spec, permissions, actions)).toThrow('example');
  });

  it('checks composed client and portal name lengths', () => {
    expect(() => validateComposedNames([tool()])).not.toThrow();
    expect(() => validateComposedNames([tool()], 'x'.repeat(60))).toThrow('length');
    expect(() => validateComposedNames([tool()], 'client', 'portal', 'x'.repeat(35))).toThrow('length');
  });
});

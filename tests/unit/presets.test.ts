import { describe, expect, it } from 'vitest';
import { resolveEnabledTools } from '../../src/catalogue/presets.js';
import type { ToolAccess } from '../../src/catalogue/types.js';

const tools: ToolAccess[] = [
  { name: 'project_get', group: 'projects', class: 'read' },
  { name: 'project_create', group: 'projects-write', class: 'write' },
  { name: 'project_destroy', group: 'projects-destroy', class: 'destructive' },
];

describe('tool selection', () => {
  it('defaults to read-only and excludes destructive tools from operator', () => {
    expect([...resolveEnabledTools(tools, 'read-only', [], [])]).toEqual(['project_get']);
    expect([...resolveEnabledTools(tools, 'operator', [], [])]).toEqual([
      'project_get',
      'project_create',
    ]);
  });

  it('allows explicit destructive access and applies denial last', () => {
    expect(
      [...resolveEnabledTools(tools, 'operator', ['projects-destroy'], ['project_create'])],
    ).toEqual(['project_get', 'project_destroy']);
  });

  it('rejects unknown selectors', () => {
    expect(() => resolveEnabledTools(tools, 'read-only', ['typo'], [])).toThrow('typo');
    expect(() => resolveEnabledTools(tools, 'read-only', [], ['typo'])).toThrow('typo');
  });
});

import { describe, expect, it } from 'vitest';
import { formatDate, formatSize, formatValue, listFooter } from '../../src/tools/format.js';

describe('read output formatting', () => {
  it('formats sizes, dates and missing values', () => {
    expect(formatSize(1536)).toBe('1.5 KiB');
    expect(formatSize(undefined)).toBe('unknown');
    expect(formatDate('2025-01-02T00:00:00Z')).toBe('2025-01-02T00:00:00.000Z');
    expect(formatDate('not a date')).toBe('unknown');
    expect(formatValue({ name: null, nested: { count: 2 } })).toContain('name: unknown');
    expect(listFooter(2, 10, 4, 2)).toBe('Showing 2 of 10 (start=4, limit=2)');
  });

  it('redacts sensitive fields and environment values before rendering', () => {
    const output = formatValue({ password: 'secret', env: ['API_KEY=private', 'MODE=prod'] });
    expect(output).not.toContain('secret');
    expect(output).not.toContain('private');
    expect(output).not.toContain('prod');
    expect(output).toContain('API_KEY');
  });
});

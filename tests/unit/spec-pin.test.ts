import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Arcane API pin', () => {
  it('matches the vendored spec filename', () => {
    const pin = readFileSync('spec/PIN', 'utf8');
    const version = /^version=(v[^\s]+)$/m.exec(pin)?.[1];
    expect(version).toBeDefined();
    expect(() => JSON.parse(readFileSync(`spec/arcane-openapi.${version}.json`, 'utf8'))).not.toThrow();
  });
});

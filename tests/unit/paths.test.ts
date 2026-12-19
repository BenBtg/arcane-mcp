import { describe, expect, it } from 'vitest';
import { pathSegment } from '../../src/arcane/paths.js';

describe('pathSegment', () => {
  it('encodes safe path segments', () => {
    expect(pathSegment('project name')).toBe('project%20name');
  });

  it.each(['', '.', '..', 'a..b', 'a/b', 'a\\b', 'x?y', 'x#y', '%2F', 'a\nb', 'x'.repeat(257)])(
    'rejects unsafe segment %j',
    (value) => {
      expect(() => pathSegment(value)).toThrow();
    },
  );
});

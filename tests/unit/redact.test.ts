import { describe, expect, it } from 'vitest';
import { collectSecrets, redact } from '../../src/security/redact.js';

describe('redact', () => {
  it('redacts sensitive nested keys and known secret values', () => {
    const result = redact(
      { authorization: 'Bearer hello', nested: [{ password: 'pass', note: 'key abc' }] },
      ['abc'],
    );
    expect(result).toEqual({
      authorization: '[REDACTED]',
      nested: [{ password: '[REDACTED]', note: 'key [REDACTED]' }],
    });
  });

  it('keeps only variable names from dotenv input', () => {
    expect(redact({ envContent: 'SECRET=hunter2\nOTHER="hello"\n# note' })).toEqual({
      envContent: ['SECRET', 'OTHER'],
    });
  });

  it('redacts container environment entries and extracts values for output filtering', () => {
    const args = { env: ['TOKEN=hunter2', 'OTHER="hello there"'], envContent: 'API_KEY=abc123' };
    expect(redact(args)).toEqual({ env: ['TOKEN', 'OTHER'], envContent: ['API_KEY'] });
    expect(collectSecrets(args)).toEqual(expect.arrayContaining(['hunter2', 'hello there', 'abc123']));
    expect(redact('failed with hunter2 and abc123', collectSecrets(args))).toBe(
      'failed with [REDACTED] and [REDACTED]',
    );
  });
});

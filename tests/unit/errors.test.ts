import { describe, expect, it } from 'vitest';
import { arcaneError } from '../../src/arcane/errors.js';

describe('arcaneError', () => {
  it('preserves problem details and missing permission', () => {
    const error = arcaneError(403, 'container-action', {
      title: 'Forbidden',
      detail: 'permission denied: containers:start',
      errors: [{ location: 'query.action', message: 'invalid' }],
    });
    expect(error).toMatchObject({
      status: 403,
      operationId: 'container-action',
      title: 'Forbidden',
      detail: 'permission denied: containers:start',
      permission: 'containers:start',
      fieldErrors: [{ location: 'query.action', message: 'invalid' }],
    });
  });

  it('represents a non-JSON response without dropping the status', () => {
    expect(arcaneError(502, 'get-container', 'upstream unavailable')).toMatchObject({
      status: 502,
      operationId: 'get-container',
      title: 'Arcane request failed',
      detail: 'upstream unavailable',
    });
  });
});

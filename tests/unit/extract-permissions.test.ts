import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractActionPermissions, extractPermissions } from '../../scripts/extract-permissions.js';

const constants = `
  PermContainersRead = "containers:read"
  PermContainersStart = "containers:start"
  PermContainersStop = "containers:stop"
`;

describe('permission extraction', () => {
  it('extracts direct and action-specific permission constants', () => {
    const source = readFileSync('tests/fixtures/permission-routes.go', 'utf8');
    expect(extractPermissions([source], constants)).toEqual({
      'get-container': ['containers:read'],
      'container-action': ['containers:start', 'containers:stop'],
      wrapped: ['containers:read'],
    });
  });

  it('fails rather than omitting unknown permissions', () => {
    expect(() =>
      extractPermissions(
        ['middleware.RegisterWithPermission(api, huma.Operation{OperationID: "x"}, authz.PermUnknown, h.Get)'],
        constants,
      ),
    ).toThrow('PermUnknown');
  });

  it('handles the diagnostic route table', () => {
    const source = `
      pprofRoutes := []struct{id string}{
        {id: "pprof-index"},
        {id: "pprof-profile"},
      }
      for _, r := range pprofRoutes {
        middleware.RegisterWithPermission(api, huma.Operation{OperationID: r.id},
          authz.PermContainersRead, r.handler)
      }
    `;
    expect(extractPermissions([source], constants)).toEqual({
      'pprof-index': ['containers:read'],
      'pprof-profile': ['containers:read'],
    });
  });

  it('preserves the permission for each individual action', () => {
    const source = `
      middleware.RegisterWithActionPermissions(api, huma.Operation{
        OperationID: "container-action",
      }, "action", map[string]string{
        "start": authz.PermContainersStart,
        "stop": authz.PermContainersStop,
      }, h.Action)
    `;
    expect(extractActionPermissions([source], constants)).toEqual({
      'container-action': {
        parameter: 'action',
        actions: { start: 'containers:start', stop: 'containers:stop' },
      },
    });
  });
});

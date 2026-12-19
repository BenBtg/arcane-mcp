import { z } from 'zod';
import { pathSegment } from '../arcane/paths.js';
import type { ToolDef } from '../catalogue/types.js';
import { environmentInput, resolveEnvironment } from './environments.js';

const versionInput = z.object({ environment: environmentInput }).strict();
const pinnedVersion = '3.4.0';

export const versionGet: ToolDef = {
  name: 'version_get',
  title: 'Get Arcane version',
  description: 'Get the manager and environment versions and compare them to the supported pin.',
  group: 'system',
  class: 'read',
  operations: [
    { operationId: 'listEnvironments' },
    { operationId: 'getVersion' },
    { operationId: 'getEnvironmentVersion' },
  ],
  permissions: ['environments:read'],
  input: versionInput,
  exampleInput: { environment: 'string' },
  idempotent: true,
  openWorld: false,
  handler: async (args, client) => {
    const { environment } = versionInput.parse(args);
    const id = await resolveEnvironment(client, environment, client.defaultEnvironment);
    const manager = await client.request('getVersion', { method: 'GET', path: '/version' });
    const agent = await client.request('getEnvironmentVersion', {
      method: 'GET',
      path: `/agents/${pathSegment(id)}/version`,
    });
    const current = [manager.currentVersion, agent.data.currentVersion];
    const mismatch = current.some((version) => version.replace(/^v/, '') !== pinnedVersion);
    return {
      text: `Arcane manager ${current[0] || 'unknown'}; environment ${current[1] || 'unknown'}; pinned ${pinnedVersion}${mismatch ? '\nWarning: Arcane version differs from the supported pin.' : ''}`,
    };
  },
};

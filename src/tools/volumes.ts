import { pathSegment } from '../arcane/paths.js';
import { detailResult, envInput, idInput, listResult, pageInput, readTool } from './common.js';

export const volumeList = readTool({
  name: 'volume_list', title: 'Volumes', group: 'volumes', operationId: 'list-volumes',
  permissions: ['volumes:list'], input: pageInput, exampleInput: { environment: 'string' },
  run: async ({ environment: _environment, ...query }, id, client) =>
    listResult('Volumes', await client.request('list-volumes', {
      method: 'GET', path: `/agents/${pathSegment(id)}/volumes`, query,
    }), query),
});

export const volumeGet = readTool({
  name: 'volume_get', title: 'Volume details', group: 'volumes', operationId: 'get-volume',
  permissions: ['volumes:read'], input: envInput.extend({ volumeName: idInput }),
  exampleInput: { environment: 'string', volumeName: 'example' },
  run: async ({ volumeName }, id, client) =>
    detailResult('Volume', await client.request('get-volume', {
      method: 'GET', path: `/agents/${pathSegment(id)}/volumes/${pathSegment(volumeName)}`,
    })),
});

export const volumeUsage = readTool({
  name: 'volume_usage', title: 'Volume usage', group: 'volumes', operationId: 'get-volume-usage',
  permissions: ['volumes:read'], input: envInput.extend({ volumeName: idInput }),
  exampleInput: { environment: 'string', volumeName: 'example' },
  run: async ({ volumeName }, id, client) =>
    detailResult('Volume usage', await client.request('get-volume-usage', {
      method: 'GET', path: `/agents/${pathSegment(id)}/volumes/${pathSegment(volumeName)}/usage`,
    })),
});

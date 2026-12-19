import { pathSegment } from '../arcane/paths.js';
import { detailResult, envInput, idInput, listResult, pageInput, readTool } from './common.js';

export const networkList = readTool({
  name: 'network_list', title: 'Networks', group: 'networks', operationId: 'list-networks',
  permissions: ['networks:list'], input: pageInput, exampleInput: { environment: 'string' },
  run: async ({ environment: _environment, ...query }, id, client) =>
    listResult('Networks', await client.request('list-networks', {
      method: 'GET', path: `/agents/${pathSegment(id)}/networks`, query,
    }), query),
});

export const networkGet = readTool({
  name: 'network_get', title: 'Network details', group: 'networks', operationId: 'get-network',
  permissions: ['networks:read'], input: envInput.extend({ networkId: idInput }),
  exampleInput: { environment: 'string', networkId: 'example' },
  run: async ({ networkId }, id, client) =>
    detailResult('Network', await client.request('get-network', {
      method: 'GET', path: `/agents/${pathSegment(id)}/networks/${pathSegment(networkId)}`,
    })),
});

import { pathSegment } from '../arcane/paths.js';
import { detailResult, envInput, idInput, listResult, pageInput, readTool } from './common.js';

export const imageList = readTool({
  name: 'image_list', title: 'Images', group: 'images', operationId: 'list-images',
  permissions: ['images:list'], input: pageInput, exampleInput: { environment: 'string' },
  run: async ({ environment: _environment, ...query }, id, client) =>
    listResult('Images', await client.request('list-images', {
      method: 'GET', path: `/agents/${pathSegment(id)}/images`, query,
    }), query),
});

export const imageGet = readTool({
  name: 'image_get', title: 'Image details', group: 'images', operationId: 'get-image',
  permissions: ['images:read'],
  input: envInput.extend({ imageId: idInput }), exampleInput: { environment: 'string', imageId: 'example' },
  run: async ({ imageId }, id, client) =>
    detailResult('Image', await client.request('get-image', {
      method: 'GET', path: `/agents/${pathSegment(id)}/images/${pathSegment(imageId)}`,
    })),
});

export const imageUpdateSummary = readTool({
  name: 'image_update_summary', title: 'Image update summary', group: 'images', operationId: 'get-update-summary',
  permissions: ['image-updates:list'], input: envInput, exampleInput: { environment: 'string' },
  run: async (_args, id, client) =>
    detailResult('Image update summary', await client.request('get-update-summary', {
      method: 'GET', path: `/agents/${pathSegment(id)}/images/updates/summary`,
    })),
});

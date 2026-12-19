import type { ToolDef } from './types.js';
import { environmentGet, environmentList } from '../tools/environments.js';
import { versionGet } from '../tools/system.js';
import { imageGet, imageList, imageUpdateSummary } from '../tools/images.js';
import { volumeGet, volumeList, volumeUsage } from '../tools/volumes.js';
import { networkGet, networkList } from '../tools/networks.js';

export const catalogue: ToolDef[] = [
  environmentList, environmentGet, versionGet,
  imageList, imageGet, imageUpdateSummary,
  volumeList, volumeGet, volumeUsage,
  networkList, networkGet,
];

import { readFileSync } from 'node:fs';
import { catalogue } from '../src/catalogue/index.js';
import { validateCatalogue, validateComposedNames } from '../src/catalogue/validate.js';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
validateCatalogue(
  catalogue,
  readJson('spec/arcane-openapi.v3.4.0.json'),
  readJson('spec/arcane-permissions.v3.4.0.json'),
  readJson('spec/arcane-action-permissions.v3.4.0.json'),
);
validateComposedNames(
  catalogue,
  process.env.MCP_CONNECTOR_NAME,
  process.env.MCP_PORTAL_ID,
  process.env.MCP_TOOL_PREFIX,
);
console.log(`Validated ${catalogue.length} tools`);

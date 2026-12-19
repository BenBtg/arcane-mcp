import { readFile, writeFile } from 'node:fs/promises';
import openapiTS, { astToString } from 'openapi-typescript';
import { z } from 'zod';

const source = new URL('../spec/arcane-openapi.v3.4.0.json', import.meta.url);
const typesTarget = new URL('../src/arcane/generated.ts', import.meta.url);
const manifestTarget = new URL('../src/arcane/manifest.ts', import.meta.url);
const specSchema = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
});
const operationSchema = z.object({
  operationId: z.string(),
  parameters: z.array(z.object({
    name: z.string(),
    in: z.string(),
    required: z.boolean().optional(),
    schema: z.object({ enum: z.array(z.union([z.string(), z.number(), z.boolean()])).optional() }).optional(),
  })).optional(),
});
const spec = specSchema.parse(JSON.parse(await readFile(source, 'utf8')));
const methods = new Set(['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace']);
const manifest: Record<string, unknown> = {};
for (const [path, pathItem] of Object.entries(spec.paths)) {
  for (const [method, raw] of Object.entries(pathItem)) {
    if (!methods.has(method)) continue;
    const operation = operationSchema.parse(raw);
    if (manifest[operation.operationId]) throw new Error(`Duplicate operation ${operation.operationId}`);
    const query = Object.fromEntries(
      (operation.parameters ?? []).filter((parameter) => parameter.in === 'query').map((parameter) => [
        parameter.name,
        { required: parameter.required ?? false, enum: parameter.schema?.enum?.map(String) },
      ]),
    );
    manifest[operation.operationId] = { path, method: method.toUpperCase(), query };
  }
}
const header = `// Generated from the pinned Arcane OpenAPI document. Do not edit.
export interface OperationManifestEntry {
  path: string;
  method: string;
  query: Record<string, { required: boolean; enum?: string[] }>;
}
export const operationManifest: Record<string, OperationManifestEntry> = `;
const outputs: [URL, string][] = [
  [typesTarget, astToString(await openapiTS(source))],
  [manifestTarget, `${header}${JSON.stringify(manifest, null, 2)};\n`],
];

for (const [target, generated] of outputs) {
  if (process.argv.includes('--check')) {
    const existing = await readFile(target, 'utf8');
    if (existing !== generated) {
      throw new Error(`Generated Arcane artifact ${target.pathname} is out of date; run npm run generate-types`);
    }
  } else {
    await writeFile(target, generated);
  }
}

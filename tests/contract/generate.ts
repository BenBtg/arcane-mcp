import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Ajv2020 } from 'ajv/dist/2020.js';
import * as sampler from 'openapi-sampler';
import { z } from 'zod';
import { ArcaneClient } from '../../src/arcane/client.js';
import type { ToolDef } from '../../src/catalogue/types.js';

const parameterSchema = z.object({
  name: z.string(),
  in: z.string(),
  required: z.boolean().optional(),
  schema: z.object({ enum: z.array(z.unknown()).optional() }).optional(),
});
const operationSchema = z.object({
  operationId: z.string(),
  parameters: z.array(parameterSchema).optional(),
  requestBody: z.object({
    required: z.boolean().optional(),
    content: z.record(z.string(), z.object({ schema: z.unknown().optional() })),
  }).optional(),
  responses: z.record(z.string(), z.object({
    content: z.record(z.string(), z.object({ schema: z.unknown().optional() })).optional(),
  })),
});
const specSchema = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
  components: z.unknown(),
}).passthrough();
const spec = specSchema.parse(JSON.parse(readFileSync('spec/arcane-openapi.v3.4.0.json', 'utf8')));
const methods = new Set(['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace']);

const operations = Object.entries(spec.paths).flatMap(([path, pathItem]) =>
  Object.entries(pathItem).flatMap(([method, input]) => {
    if (!methods.has(method)) return [];
    return [{ path, method: method.toUpperCase(), ...operationSchema.parse(input) }];
  }),
);

function matchesPath(template: string, actual: string): boolean {
  const expression = template.split(/(\{[^}]+\})/g).map((part) =>
    part.startsWith('{') && part.endsWith('}')
      ? '[^/]+'
      : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  ).join('');
  return new RegExp(`^${expression}$`).test(actual);
}

export async function runToolContract(tool: ToolDef): Promise<{ calls: string[]; text: string }> {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (!url.pathname.startsWith('/api/')) throw new Error('Request omitted the Arcane API prefix');
    const path = url.pathname.slice(4);
    const reference = tool.operations.find((candidate) => {
      const operation = operations.find((item) => item.operationId === candidate.operationId);
      return operation &&
        operation.method === (init?.method ?? 'GET').toUpperCase() &&
        matchesPath(operation.path, path) &&
        Object.entries(candidate.fixedQuery ?? {}).every(([key, value]) => url.searchParams.get(key) === value);
    });
    if (!reference) throw new Error(`${tool.name}: undocumented request ${init?.method ?? 'GET'} ${path}`);
    const operation = operations.find((item) => item.operationId === reference.operationId);
    if (!operation) throw new Error(`${tool.name}: missing operation ${reference.operationId}`);
    const queryParameters = (operation.parameters ?? []).filter((item) => item.in === 'query');
    for (const [key, value] of url.searchParams) {
      const parameter = queryParameters.find((item) => item.name === key);
      if (!parameter) throw new Error(`${tool.name}: undocumented query parameter ${key}`);
      if (parameter.schema?.enum && !parameter.schema.enum.includes(value)) {
        throw new Error(`${tool.name}: invalid query value for ${key}`);
      }
    }
    for (const parameter of queryParameters) {
      if (parameter.required && !url.searchParams.has(parameter.name)) {
        throw new Error(`${tool.name}: missing query parameter ${parameter.name}`);
      }
    }
    if (operation.requestBody?.required && !init?.body) throw new Error(`${tool.name}: missing request body`);
    if (init?.body) {
      const mediaType = init.body instanceof FormData ? 'multipart/form-data' : 'application/json';
      const schema = operation.requestBody?.content[mediaType]?.schema;
      if (!schema || typeof schema !== 'object') throw new Error(`${tool.name}: undocumented ${mediaType} body`);
      const body = init.body instanceof FormData
        ? Object.fromEntries(init.body.entries())
        : JSON.parse(String(init.body));
      const ajv = new Ajv2020({ strict: false, validateFormats: false });
      const validate = ajv.compile({ ...schema, components: spec.components });
      if (!validate(body)) throw new Error(`${tool.name}: request body does not match ${reference.operationId}`);
    }
    calls.push(reference.operationId);
    const responseEntry = Object.entries(operation.responses).find(([status]) => /^2\d\d$/.test(status));
    if (!responseEntry) throw new Error(`${tool.name}: no successful response schema`);
    const [status, response] = responseEntry;
    const content = response.content ?? {};
    if (content['application/x-json-stream']) {
      return new Response('{"type":"activity","activityId":"example"}\n{"done":true}\n', {
        status: Number(status),
        headers: { 'content-type': 'application/x-json-stream' },
      });
    }
    const jsonSchema = content['application/json']?.schema;
    if (jsonSchema) {
      let body = sampler.sample(jsonSchema, { quiet: true }, spec);
      const paged = z.object({
        pagination: z.object({ hasNextPage: z.boolean() }).passthrough(),
      }).passthrough().safeParse(body);
      if (paged.success) {
        paged.data.pagination.hasNextPage = false;
        body = paged.data;
      }
      const failures = z.object({ failedEnvironments: z.array(z.unknown()) }).passthrough().safeParse(body);
      if (failures.success) {
        failures.data.failedEnvironments = [];
        body = failures.data;
      }
      if (typeof jsonSchema !== 'object') throw new Error(`${tool.name}: invalid response schema`);
      const ajv = new Ajv2020({ strict: false, validateFormats: false });
      const validate = ajv.compile({ ...jsonSchema, components: spec.components });
      if (!validate(body)) {
        throw new Error(`${tool.name}: generated response violates the API schema: ${ajv.errorsText(validate.errors)}`);
      }
      return new Response(JSON.stringify(body), {
        status: Number(status),
        headers: { 'content-type': 'application/json' },
      });
    }
    if (Object.keys(content).length) {
      return new Response('example log line\n', { status: Number(status) });
    }
    return new Response(null, { status: Number(status) });
  };
  let serverError: unknown;
  const server = createServer((request, response) => {
    void (async () => {
      if (!request.url) throw new Error('Mock server received a request without a URL');
      const headers = new Headers();
      for (const [name, value] of Object.entries(request.headers)) {
        for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
          headers.append(name, item);
        }
      }
      if (headers.get('X-API-Key') !== 'fixture-key') throw new Error('Missing Arcane API key');
      const chunks: Buffer[] = [];
      for await (const chunk of request) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const rawBody = Buffer.concat(chunks);
      let body: BodyInit | undefined;
      if (rawBody.length && headers.get('content-type')?.startsWith('multipart/form-data')) {
        body = await new Request('http://arcane.test', {
          method: 'POST',
          headers,
          body: new Uint8Array(rawBody),
        }).formData();
      } else if (rawBody.length) {
        body = rawBody.toString('utf8');
      }
      const result = await fetcher(new URL(request.url, 'http://arcane.test'), {
        method: request.method,
        headers,
        body,
      });
      response.writeHead(result.status, Object.fromEntries(result.headers.entries()));
      response.end(Buffer.from(await result.arrayBuffer()));
    })().catch((error: unknown) => {
      serverError = error;
      response.writeHead(500);
      response.end('Contract mock failed');
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Mock server has no TCP address');
  const client = new ArcaneClient(`http://127.0.0.1:${address.port}`, 'fixture-key');
  try {
    const input = tool.input.parse(tool.exampleInput);
    const result = await tool.handler(input, client);
    if (result.isError || (result.outcome && result.outcome !== 'success')) {
      throw new Error(`${tool.name}: generated response produced an error`);
    }
    if (/\b(?:undefined|null)\b|\[object Object\]/.test(result.text)) {
      throw new Error(`${tool.name}: incomplete response rendering`);
    }
    for (const operation of tool.operations) {
      if (!calls.includes(operation.operationId)) {
        throw new Error(`${tool.name}: did not exercise ${operation.operationId}`);
      }
    }
    return { calls, text: result.text };
  } catch (error) {
    if (serverError) throw serverError;
    throw error;
  } finally {
    await client.close();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()),
    );
  }
}

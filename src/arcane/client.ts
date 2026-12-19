import { Agent } from 'undici';
import type { operations } from './generated.js';
import { arcaneError } from './errors.js';
import { operationManifest } from './manifest.js';
import { pathSegment } from './paths.js';
import type { Body, Query, Resp } from './types.js';

export interface RequestOptions<K extends keyof operations> {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  query?: Query<K>;
  body?: Body<K> | FormData;
}

interface ClientOptions {
  fetcher?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
  timeoutMs?: number;
  tlsInsecure?: boolean;
  warn?: (message: string) => void;
  defaultEnvironment?: string;
}

export function unwrapEnvelope<T>(envelope: { success?: boolean; data: T }): T {
  if (envelope.success === false) throw new Error('Arcane returned an unsuccessful response');
  return envelope.data;
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return text;
    throw error;
  }
}

export class ArcaneClient {
  readonly defaultEnvironment?: string;
  readonly #base: URL;
  readonly #key: string;
  readonly #fetch: typeof fetch;
  readonly #sleep: (milliseconds: number) => Promise<void>;
  readonly #timeoutMs: number;
  readonly #agent?: Agent;

  constructor(baseUrl: string, apiKey: string, options: ClientOptions = {}) {
    this.defaultEnvironment = options.defaultEnvironment;
    this.#base = new URL(baseUrl);
    if (!['http:', 'https:'].includes(this.#base.protocol) || this.#base.username || this.#base.password) {
      throw new Error('Arcane URL must be HTTP(S) without embedded credentials');
    }
    this.#key = apiKey;
    this.#fetch = options.fetcher ?? fetch;
    this.#sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.#timeoutMs = options.timeoutMs ?? 30_000;
    if (options.tlsInsecure) {
      (options.warn ?? ((message) => process.stderr.write(`${message}\n`)))(
        'Warning: TLS certificate verification for Arcane is disabled.',
      );
      this.#agent = new Agent({ connect: { rejectUnauthorized: false } });
    }
  }

  async close(): Promise<void> {
    await this.#agent?.close();
  }

  async request<K extends keyof operations>(operationId: K, options: RequestOptions<K>): Promise<Resp<K>> {
    if (!options.path.startsWith('/') || options.path.startsWith('//') || /[?#]/.test(options.path)) {
      throw new Error('Invalid internal Arcane API path');
    }
    for (const segment of options.path.slice(1).split('/')) {
      pathSegment(decodeURIComponent(segment));
    }
    const operation = operationManifest[String(operationId)];
    const actualSegments = options.path.split('/');
    const expectedSegments = operation?.path.split('/') ?? [];
    if (
      !operation ||
      operation.method !== options.method ||
      actualSegments.length !== expectedSegments.length ||
      expectedSegments.some(
        (segment, index) => !/^\{[^{}]+\}$/.test(segment) && segment !== actualSegments[index],
      )
    ) {
      throw new Error(`Path or method does not match Arcane operation ${String(operationId)}`);
    }
    const queryEntries = Object.entries(options.query ?? {});
    for (const [key, value] of queryEntries) {
      if (value === undefined) continue;
      const parameter = operation.query[key];
      if (!parameter) throw new Error(`${String(operationId)}: unknown query parameter ${key}`);
      const values = Array.isArray(value) ? value : [value];
      if (parameter.enum && values.some((item) => !parameter.enum?.includes(String(item)))) {
        throw new Error(`${String(operationId)}: invalid query value for ${key}`);
      }
    }
    for (const [key, parameter] of Object.entries(operation.query)) {
      if (parameter.required && !queryEntries.some(([name, value]) => name === key && value !== undefined)) {
        throw new Error(`${String(operationId)}: missing query parameter ${key}`);
      }
    }
    const url = new URL(this.#base);
    const basePath = url.pathname.replace(/\/+$/, '');
    url.pathname = `${basePath.endsWith('/api') ? basePath : `${basePath}/api`}${options.path}`;
    url.search = '';
    url.hash = '';
    for (const [key, value] of queryEntries) {
      if (value !== undefined) {
        const values = Array.isArray(value) ? value : [value];
        for (const item of values) url.searchParams.append(key, String(item));
      }
    }
    const headers = new Headers({ 'X-API-Key': this.#key, Accept: 'application/json' });
    const body =
      options.body instanceof FormData
        ? options.body
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body);
    if (typeof body === 'string') headers.set('Content-Type', 'application/json');
    const init = {
      method: options.method,
      headers,
      body,
      redirect: 'error' as const,
      dispatcher: this.#agent,
    };
    const attempts = options.method === 'GET' ? 3 : 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
      let response: Response;
      try {
        response = await this.#fetch(url, { ...init, signal: AbortSignal.timeout(this.#timeoutMs) });
      } catch (error) {
        if (attempt + 1 >= attempts || !(error instanceof TypeError)) throw error;
        await this.#sleep(100 * 2 ** attempt);
        continue;
      }
      if ([429, 502, 503, 504].includes(response.status) && attempt + 1 < attempts) {
        await response.body?.cancel();
        await this.#sleep(100 * 2 ** attempt);
        continue;
      }
      const body = parseBody(await response.text());
      if (!response.ok) throw arcaneError(response.status, String(operationId), body);
      if (typeof body === 'string') throw new Error(`Arcane returned invalid JSON for ${String(operationId)}`);
      if (typeof body === 'object' && body !== null && 'success' in body && body.success === false) {
        throw arcaneError(response.status, String(operationId), {
          title: 'Arcane reported an unsuccessful result',
          detail: 'message' in body && typeof body.message === 'string' ? body.message : undefined,
        });
      }
      return body as Resp<K>;
    }
    throw new Error(`Arcane request exhausted retries for ${String(operationId)}`);
  }
}

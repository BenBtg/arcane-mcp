/**
 * The Arcane HTTP client (task T010).
 *
 * Responsibilities per the shared contracts:
 * - authenticate every request with the configured API key (never logged);
 * - build operation URLs by stripping literal trailing slashes from the base
 *   URL path and appending the operation path without decoding it;
 * - enforce a per-attempt request timeout;
 * - retry connection failures, timeouts and HTTP 429/502/503/504 for GET
 *   requests only, with exponential backoff capped at the configured maximum,
 *   honouring a valid `Retry-After` up to that cap, using a monotonic clock;
 * - never retry a non-GET request;
 * - surface failures as fixed safe `ArcaneError`s.
 *
 * Envelope and pagination interpretation is provided by `unwrapEnvelope` and
 * `unwrapList`; the client itself returns the parsed JSON body.
 */
import { Agent } from 'undici';
import { ArcaneError, httpError } from './errors.js';
import { Secret } from '../security/secret.js';

export const TLS_INSECURE_WARNING = 'TLS certificate verification is disabled for Arcane.';

export type QueryValue = string | number | boolean;

export interface RequestQuery {
    [name: string]: QueryValue | QueryValue[] | undefined;
}

export interface RequestOptions {
    query?: RequestQuery;
    body?: unknown;
    operationId?: string;
}

export interface ArcaneClientOptions {
    /** Injectable fetch implementation (tests). */
    fetcher?: typeof fetch;
    /** Injectable sleep measured in milliseconds (tests). */
    sleep?: (milliseconds: number) => Promise<void>;
    /** Per-attempt timeout; default 30000 (ARCANE_REQUEST_TIMEOUT_S). */
    timeoutMs?: number;
    /** Additional GET attempts after the first; default 2 (ARCANE_GET_RETRIES). */
    getRetries?: number;
    /** Initial GET retry delay; default 200 (ARCANE_RETRY_BASE_MS). */
    retryBaseMs?: number;
    /** Maximum GET retry delay; default 2000 (ARCANE_RETRY_MAX_MS). */
    retryMaxMs?: number;
    /** Skip TLS verification, emitting the fixed warning (ARCANE_TLS_INSECURE). */
    tlsInsecure?: boolean;
    /** Diagnostic sink for the fixed TLS warning. */
    warn?: (message: string) => void;
    /** Pinned permission allowlist used to identify allowlisted refusals. */
    permissionAllowlist?: ReadonlySet<string>;
}

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function isRetryableNetworkError(error: unknown): boolean {
    if (error instanceof Error) {
        // fetch rejects with a TypeError for connection failures and with a
        // TimeoutError/AbortError when the per-attempt signal fires.
        return (
            error.name === 'TypeError' ||
            error.name === 'TimeoutError' ||
            error.name === 'AbortError'
        );
    }
    return false;
}

/**
 * Interpret a `Retry-After` value as a delay in milliseconds, capped at
 * `capMs`. Accepts nonnegative ASCII decimal seconds or one of the three
 * RFC 9110 HTTP-date formats (compared against the wall clock at response
 * time; past dates are zero). Invalid values are ignored. Large values are
 * compared before conversion to avoid numeric overflow.
 */
const HTTP_DATE_PATTERNS = [
    // IMF-fixdate: Sun, 06 Nov 1994 08:49:37 GMT
    /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/i,
    // RFC 850: Sunday, 06-Nov-94 08:49:37 GMT
    /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{2}-(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2} \d{2}:\d{2}:\d{2} GMT$/i,
    // asctime: Sun Nov  6 08:49:37 1994
    /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \u0020]?\d{1,2} \d{2}:\d{2}:\d{2} \d{4}$/,
];

export function retryAfterMs(
    value: string | null,
    wallClockMs: number,
    capMs: number,
): number | undefined {
    if (value === null) return undefined;
    const trimmed = value.trim();
    if (trimmed.length === 0) return undefined;
    if (/^\d+$/.test(trimmed)) {
        const seconds = Number(trimmed);
        if (!Number.isSafeInteger(seconds)) return capMs;
        // Compare before multiplying to avoid overflow.
        if (seconds > Math.floor(capMs / 1000)) return capMs;
        return seconds * 1000;
    }
    if (!HTTP_DATE_PATTERNS.some((pattern) => pattern.test(trimmed))) return undefined;
    // The asctime form carries no timezone; Date.parse would interpret it in
    // the process's local timezone. HTTP-dates are always UTC.
    const normalized = /GMT$/i.test(trimmed) ? trimmed : `${trimmed} GMT`;
    const dateMs = Date.parse(normalized);
    if (Number.isNaN(dateMs)) return undefined;
    const delta = dateMs - wallClockMs;
    if (delta <= 0) return 0;
    return Math.min(delta, capMs);
}

export class ArcaneClient {
    #base: URL;
    #basePath: string;
    #apiKey: Secret;
    #fetch: typeof fetch;
    #sleep: (milliseconds: number) => Promise<void>;
    #timeoutMs: number;
    #getRetries: number;
    #retryBaseMs: number;
    #retryMaxMs: number;
    #agent: Agent | undefined;
    #allowlist: ReadonlySet<string>;

    constructor(baseUrl: string, apiKey: Secret, options: ArcaneClientOptions = {}) {
        let url: URL;
        try {
            url = new URL(baseUrl);
        } catch {
            throw new Error('Invalid Arcane URL.');
        }
        if (
            (url.protocol !== 'http:' && url.protocol !== 'https:') ||
            url.hostname.length === 0 ||
            url.username.length > 0 ||
            url.password.length > 0 ||
            url.search.length > 0 ||
            url.hash.length > 0
        ) {
            throw new Error('Invalid Arcane URL.');
        }
        // Remove literal trailing slashes from the base path; the operation
        // path is appended without decoding either part. A root base yields an
        // empty base path so concatenation cannot produce a double slash.
        this.#basePath = url.pathname.replace(/\/+$/, '');
        this.#base = url;
        this.#apiKey = apiKey;
        this.#fetch = options.fetcher ?? fetch;
        this.#sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
        this.#timeoutMs = options.timeoutMs ?? 30_000;
        this.#getRetries = options.getRetries ?? 2;
        this.#retryBaseMs = options.retryBaseMs ?? 200;
        this.#retryMaxMs = options.retryMaxMs ?? 2_000;
        this.#allowlist = options.permissionAllowlist ?? new Set();
        if (options.tlsInsecure === true) {
            // The fixed warning is mandatory regardless of LOG_LEVEL; default
            // the sink to stderr rather than discarding it.
            const warn =
                options.warn ??
                ((message: string) => {
                    process.stderr.write(`${message}\n`);
                });
            warn(TLS_INSECURE_WARNING);
            this.#agent = new Agent({ connect: { rejectUnauthorized: false } });
        }
    }

    async close(): Promise<void> {
        await this.#agent?.close();
    }

    /** Build the absolute URL for an operation path and query. */
    urlFor(operationPath: string, query?: RequestQuery): URL {
        if (
            !operationPath.startsWith('/') ||
            operationPath.startsWith('//') ||
            /[?#]/.test(operationPath)
        ) {
            throw new Error('Invalid Arcane operation path.');
        }
        const url = new URL(this.#base);
        url.pathname = `${this.#basePath}${operationPath}`;
        for (const [name, value] of Object.entries(query ?? {})) {
            if (value === undefined) continue;
            const values = Array.isArray(value) ? value : [value];
            for (const item of values) url.searchParams.append(name, String(item));
        }
        return url;
    }

    /** Exponential GET retry delay for zero-based attempt index, capped. */
    retryDelayMs(attemptIndex: number): number {
        let delay = this.#retryBaseMs;
        for (let index = 0; index < attemptIndex; index += 1) {
            if (delay >= this.#retryMaxMs) return this.#retryMaxMs;
            delay *= 2;
        }
        return Math.min(delay, this.#retryMaxMs);
    }

    async request(
        method: string,
        operationPath: string,
        options: RequestOptions = {},
    ): Promise<unknown> {
        const url = this.urlFor(operationPath, options.query);
        const headers: Record<string, string> = {
            'X-API-Key': this.#apiKey.reveal(),
            Accept: 'application/json',
        };
        let body: string | undefined;
        if (options.body !== undefined) {
            body = JSON.stringify(options.body);
            headers['Content-Type'] = 'application/json';
        }
        const attempts = method === 'GET' ? 1 + this.#getRetries : 1;
        // Node's fetch is undici-based and honours the `dispatcher` option at
        // runtime even though the DOM RequestInit type does not declare it.
        const baseInit = {
            method,
            headers,
            body,
            redirect: 'error',
            dispatcher: this.#agent,
        } as RequestInit & { dispatcher?: Agent };
        let lastError: unknown;
        for (let attempt = 0; attempt < attempts; attempt += 1) {
            let response: Response;
            try {
                // Every attempt gets its own timeout signal.
                response = await this.#fetch(url, {
                    ...baseInit,
                    signal: AbortSignal.timeout(this.#timeoutMs),
                });
            } catch (error) {
                lastError = error;
                const canRetry = method === 'GET' && isRetryableNetworkError(error);
                if (!canRetry || attempt + 1 >= attempts) {
                    throw new ArcaneError('transport', { operationId: options.operationId });
                }
                await this.#sleep(this.retryDelayMs(attempt));
                continue;
            }
            if (!response.ok) {
                const text = await response.text().catch(() => '');
                let parsed: unknown;
                try {
                    parsed = JSON.parse(text);
                } catch {
                    parsed = undefined;
                }
                if (
                    RETRYABLE_STATUSES.has(response.status) &&
                    method === 'GET' &&
                    attempt + 1 < attempts
                ) {
                    lastError = httpError(
                        response.status,
                        parsed,
                        this.#allowlist,
                        options.operationId,
                    );
                    // A valid Retry-After only extends the backoff, never
                    // shortens it; both are capped at the configured maximum.
                    const retryAfter = retryAfterMs(
                        response.headers.get('Retry-After'),
                        Date.now(),
                        this.#retryMaxMs,
                    );
                    await this.#sleep(Math.max(this.retryDelayMs(attempt), retryAfter ?? 0));
                    continue;
                }
                throw httpError(response.status, parsed, this.#allowlist, options.operationId);
            }
            // fetch resolves when headers arrive; body consumption can still
            // fail (timeout, connection loss), so it stays inside the
            // per-attempt transport handling.
            let text: string;
            try {
                text = await response.text();
            } catch {
                if (method === 'GET' && attempt + 1 < attempts) {
                    await this.#sleep(this.retryDelayMs(attempt));
                    continue;
                }
                // Headers arrived, so the received status is reported; only
                // pre-response transport failures stay without a status.
                throw new ArcaneError('transport', {
                    operationId: options.operationId,
                    status: response.status,
                });
            }
            try {
                return JSON.parse(text);
            } catch {
                throw new ArcaneError('invalid-response', {
                    operationId: options.operationId,
                    status: response.status,
                });
            }
        }
        // Unreachable: the loop either returns or throws. `lastError` keeps the
        // final upstream error available for diagnostics without exposing it.
        void lastError;
        throw new ArcaneError('transport', { operationId: options.operationId });
    }

    /**
     * Download a raw binary/text response (e.g. container logs) enforcing a
     * hard decoded/encoded byte cap. Retries GET requests like `request`.
     */
    async requestRaw(
        operationPath: string,
        options: { query?: RequestQuery; operationId?: string; maxBytes: number },
    ): Promise<{ status: number; bytes: Uint8Array }> {
        const url = this.urlFor(operationPath, options.query);
        const headers: Record<string, string> = {
            'X-API-Key': this.#apiKey.reveal(),
            Accept: 'text/plain, application/octet-stream, */*',
        };
        const attempts = 1 + this.#getRetries;
        const baseInit = {
            method: 'GET',
            headers,
            redirect: 'error',
            dispatcher: this.#agent,
        } as RequestInit & { dispatcher?: Agent };

        for (let attempt = 0; attempt < attempts; attempt += 1) {
            let response: Response;
            try {
                response = await this.#fetch(url, {
                    ...baseInit,
                    signal: AbortSignal.timeout(this.#timeoutMs),
                });
            } catch (error) {
                const canRetry = isRetryableNetworkError(error);
                if (!canRetry || attempt + 1 >= attempts) {
                    throw new ArcaneError('transport', { operationId: options.operationId });
                }
                await this.#sleep(this.retryDelayMs(attempt));
                continue;
            }
            if (!response.ok) {
                const text = await response.text().catch(() => '');
                let parsed: unknown;
                try {
                    parsed = JSON.parse(text);
                } catch {
                    parsed = text;
                }
                if (RETRYABLE_STATUSES.has(response.status) && attempt + 1 < attempts) {
                    const retryAfter = retryAfterMs(
                        response.headers.get('Retry-After'),
                        Date.now(),
                        this.#retryMaxMs,
                    );
                    await this.#sleep(Math.max(this.retryDelayMs(attempt), retryAfter ?? 0));
                    continue;
                }
                throw httpError(response.status, parsed, this.#allowlist, options.operationId);
            }
            const contentLength = response.headers.get('content-length');
            if (contentLength !== null && /^\d+$/.test(contentLength.trim())) {
                const declared = Number(contentLength.trim());
                if (declared > options.maxBytes) {
                    await response.body?.cancel().catch(() => undefined);
                    throw new ArcaneError('invalid-response', {
                        operationId: options.operationId,
                        status: response.status,
                    });
                }
            }
            if (response.body === null) {
                return { status: response.status, bytes: new Uint8Array(0) };
            }
            const chunks: Uint8Array[] = [];
            let total = 0;
            const reader = response.body.getReader();
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    total += value.byteLength;
                    if (total > options.maxBytes) {
                        await reader.cancel().catch(() => undefined);
                        throw new ArcaneError('invalid-response', {
                            operationId: options.operationId,
                            status: response.status,
                        });
                    }
                    chunks.push(value);
                }
            } catch (error) {
                if (error instanceof ArcaneError) throw error;
                if (attempt + 1 < attempts) {
                    await this.#sleep(this.retryDelayMs(attempt));
                    continue;
                }
                throw new ArcaneError('transport', {
                    operationId: options.operationId,
                    status: response.status,
                });
            }
            const merged = new Uint8Array(total);
            let offset = 0;
            for (const chunk of chunks) {
                merged.set(chunk, offset);
                offset += chunk.byteLength;
            }
            return { status: response.status, bytes: merged };
        }
        throw new ArcaneError('transport', { operationId: options.operationId });
    }

    /** Send a non-retried multipart/form-data POST request (e.g. create-project). */
    async requestMultipart(
        operationPath: string,
        formData: FormData,
        options: { query?: RequestQuery; operationId?: string } = {},
    ): Promise<unknown> {
        const url = this.urlFor(operationPath, options.query);
        const headers: Record<string, string> = {
            'X-API-Key': this.#apiKey.reveal(),
            Accept: 'application/json',
        };
        let response: Response;
        try {
            response = await this.#fetch(url, {
                method: 'POST',
                headers,
                body: formData,
                redirect: 'error',
                signal: AbortSignal.timeout(this.#timeoutMs),
                dispatcher: this.#agent,
            } as RequestInit & { dispatcher?: Agent });
        } catch {
            throw new ArcaneError('transport', { operationId: options.operationId });
        }
        if (!response.ok) {
            const text = await response.text().catch(() => '');
            let parsed: unknown;
            try {
                parsed = JSON.parse(text);
            } catch {
                parsed = text;
            }
            throw httpError(response.status, parsed, this.#allowlist, options.operationId);
        }
        let text: string;
        try {
            text = await response.text();
        } catch {
            throw new ArcaneError('transport', {
                operationId: options.operationId,
                status: response.status,
            });
        }
        try {
            return JSON.parse(text);
        } catch {
            throw new ArcaneError('invalid-response', {
                operationId: options.operationId,
                status: response.status,
            });
        }
    }

    /** Send a non-retried streaming POST request (e.g. deploy-project). */
    async requestStream(
        operationPath: string,
        options: {
            query?: RequestQuery;
            body?: unknown;
            operationId?: string;
            timeoutMs?: number;
        } = {},
    ): Promise<{ response: Response; signal: AbortSignal }> {
        const url = this.urlFor(operationPath, options.query);
        const headers: Record<string, string> = {
            'X-API-Key': this.#apiKey.reveal(),
            Accept: 'application/x-json-stream, application/json',
        };
        let body: string | undefined;
        if (options.body !== undefined) {
            body = JSON.stringify(options.body);
            headers['Content-Type'] = 'application/json';
        }
        const signal = AbortSignal.timeout(options.timeoutMs ?? this.#timeoutMs);
        let response: Response;
        try {
            response = await this.#fetch(url, {
                method: 'POST',
                headers,
                body,
                redirect: 'error',
                signal,
                dispatcher: this.#agent,
            } as RequestInit & { dispatcher?: Agent });
        } catch {
            throw new ArcaneError('transport', { operationId: options.operationId });
        }
        if (!response.ok) {
            const text = await response.text().catch(() => '');
            let parsed: unknown;
            try {
                parsed = JSON.parse(text);
            } catch {
                parsed = text;
            }
            throw httpError(response.status, parsed, this.#allowlist, options.operationId);
        }
        return { response, signal };
    }
}

/**
 * Interpret an Arcane response envelope. When the body carries a `success`
 * flag, `false` is an unusable response for a read; otherwise the `data`
 * member is unwrapped. Bodies without an envelope are returned unchanged.
 */
export function unwrapEnvelope(body: unknown, operationId?: string): unknown {
    if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
        const record = body as Record<string, unknown>;
        if ('success' in record) {
            if (record['success'] === false) {
                throw new ArcaneError('invalid-response', { operationId });
            }
            return 'data' in record ? record['data'] : record;
        }
    }
    return body;
}

export interface ParsedList<T = Record<string, unknown>> {
    items: T[];
    pagination: {
        currentPage?: number;
        hasNextPage?: boolean;
        itemsPerPage?: number;
        totalItems?: number;
        totalPages?: number;
    };
}

/**
 * Interpret a paginated list envelope: `data` holds the items and
 * `pagination` the page metadata. An Arcane `totalItems` of -1 means the total
 * is unavailable and is reported as null by callers.
 */
export function unwrapList<T = Record<string, unknown>>(
    body: unknown,
    operationId?: string,
): ParsedList<T> {
    const record = unwrapEnvelope(body, operationId);
    if (!Array.isArray(record)) {
        throw new ArcaneError('invalid-response', { operationId });
    }
    const parent =
        typeof body === 'object' && body !== null && !Array.isArray(body)
            ? (body as Record<string, unknown>)
            : {};
    const pagination = parent['pagination'];
    return {
        items: record as T[],
        pagination:
            typeof pagination === 'object' && pagination !== null
                ? (pagination as ParsedList<T>['pagination'])
                : {},
    };
}

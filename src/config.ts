/**
 * Configuration loading and validation (task T016), implemented per
 * contracts/config.md.
 *
 * Precedence: environment variables > config file (`ARCANE_CONFIG`, default
 * `/config/arcane-mcp.json`) > defaults. The JSON config file uses the same
 * keys and string values as the environment variables. Every rejection is a
 * fixed safe error that never echoes a URL, key, token or configured value.
 */
import { readFile } from 'node:fs/promises';
import { Secret } from './security/secret.js';

export const DEFAULT_CONFIG_PATH = '/config/arcane-mcp.json';

/** Fixed startup diagnostics required by the contract. */
export const TLS_INSECURE_WARNING = 'TLS certificate verification is disabled for Arcane.';
export const AUTH_DISABLED_WARNING =
    'HTTP authentication is disabled; the server is bound to loopback only.';
export const VERSION_MISMATCH_DIAGNOSTIC = 'Arcane server version differs from the pin.';
export const VERSION_UNAVAILABLE_DIAGNOSTIC = 'Arcane server version could not be checked.';

export interface ServerConfig {
    arcaneUrl: string;
    apiKey: Secret;
    defaultEnvironment: string | undefined;
    toolPreset: 'read-only' | 'operator' | 'full';
    enable: string[];
    disable: string[];
    toolPrefix: string;
    connectorName: string;
    portalId: string;
    showEnvValues: boolean;
    tlsInsecure: boolean;
    deployTimeoutSeconds: number;
    deployProgressEnabled: boolean;
    streamLineMaxBytes: number;
    requestTimeoutSeconds: number;
    getRequestRetries: number;
    retryBaseMs: number;
    retryMaxMs: number;
    listMaxLimit: number;
    listMaxStart: number;
    activityMaxMessages: number;
    logDefaultLines: number;
    logMaxLines: number;
    logDownloadMaxBytes: number;
    transport: 'stdio' | 'http';
    httpHost: string;
    httpPort: number;
    authToken: Secret | undefined;
    authDisabled: boolean;
    allowedOrigins: string[];
    outputMaxBytes: number;
    logOutputBytes: number;
    toolOutputBytes: number;
    logTruncation: 'newest' | 'oldest';
    toolTruncation: 'oldest' | 'newest';
    auditLogFile: string | undefined;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
}

/** Keys accepted in the environment and in the config file. */
const KNOWN_KEYS = new Set([
    'ARCANE_URL',
    'ARCANE_API_KEY',
    'ARCANE_DEFAULT_ENVIRONMENT',
    'ARCANE_TOOL_PRESET',
    'ARCANE_ENABLE',
    'ARCANE_DISABLE',
    'ARCANE_SHOW_ENV_VALUES',
    'ARCANE_TLS_INSECURE',
    'ARCANE_DEPLOY_TIMEOUT_S',
    'ARCANE_DEPLOY_PROGRESS_ENABLED',
    'ARCANE_STREAM_LINE_MAX_BYTES',
    'ARCANE_REQUEST_TIMEOUT_S',
    'ARCANE_GET_RETRIES',
    'ARCANE_RETRY_BASE_MS',
    'ARCANE_RETRY_MAX_MS',
    'ARCANE_LIST_MAX_LIMIT',
    'ARCANE_LIST_MAX_START',
    'ARCANE_ACTIVITY_MAX_MESSAGES',
    'ARCANE_LOG_DEFAULT_LINES',
    'ARCANE_LOG_MAX_LINES',
    'ARCANE_LOG_DOWNLOAD_MAX_BYTES',
    'MCP_TOOL_PREFIX',
    'MCP_CONNECTOR_NAME',
    'MCP_PORTAL_ID',
    'MCP_TRANSPORT',
    'MCP_HTTP_HOST',
    'MCP_HTTP_PORT',
    'MCP_AUTH_TOKEN',
    'MCP_AUTH_DISABLED',
    'MCP_ALLOWED_ORIGINS',
    'MCP_OUTPUT_MAX_BYTES',
    'MCP_LOG_OUTPUT_BYTES',
    'MCP_TOOL_OUTPUT_BYTES',
    'MCP_LOG_TRUNCATION',
    'MCP_TOOL_TRUNCATION',
    'AUDIT_LOG_FILE',
    'LOG_LEVEL',
]);

/** `ARCANE_CONFIG` bootstraps the file location; it is not a config key. */
const BOOTSTRAP_KEYS = new Set(['ARCANE_CONFIG']);

/** Nonempty ASCII decimal digits only; leading zeros permitted. */
const DIGITS = /^[0-9]+$/;

function parseInteger(raw: string, key: string): number {
    if (!DIGITS.test(raw)) {
        throw new Error(`Invalid configuration: ${key} must be nonnegative ASCII digits.`);
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) {
        throw new Error(`Invalid configuration: ${key} is outside the safe integer range.`);
    }
    return value;
}

function parsePositiveInteger(raw: string, key: string): number {
    const value = parseInteger(raw, key);
    if (value < 1) throw new Error(`Invalid configuration: ${key} must be positive.`);
    return value;
}

function parseNonnegativeInteger(raw: string, key: string): number {
    return parseInteger(raw, key);
}

function parseBoolean(raw: string, key: string): boolean {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    throw new Error(`Invalid configuration: ${key} must be exactly "true" or "false".`);
}

function parseEnum<T extends string>(raw: string, key: string, allowed: readonly T[]): T {
    // Enum values are case-sensitive.
    if ((allowed as readonly string[]).includes(raw)) return raw as T;
    throw new Error(`Invalid configuration: ${key} has an unsupported value.`);
}

/**
 * Split a comma-separated list: trim ASCII spaces and tabs, remove
 * duplicates, reject empty entries within a nonempty value. An entirely empty
 * value selects no entries.
 */
function parseList(raw: string): string[] {
    if (raw.length === 0) return [];
    const entries = raw.split(',').map((entry) => entry.replace(/^[ \t]+|[ \t]+$/g, ''));
    const result: string[] = [];
    for (const entry of entries) {
        if (entry.length === 0) {
            throw new Error('Invalid configuration: list entries must not be empty.');
        }
        if (!result.includes(entry)) result.push(entry);
    }
    return result;
}

/** Validate an absolute HTTP(S) URL with a host and without userinfo/query/fragment. */
function parseArcaneUrl(raw: string): string {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        throw new Error('Invalid configuration: ARCANE_URL must be an absolute HTTP(S) URL.');
    }
    if (
        (url.protocol !== 'http:' && url.protocol !== 'https:') ||
        url.hostname.length === 0 ||
        url.username.length > 0 ||
        url.password.length > 0 ||
        url.search.length > 0 ||
        url.hash.length > 0
    ) {
        throw new Error('Invalid configuration: ARCANE_URL must be an absolute HTTP(S) URL.');
    }
    return raw;
}

/** RFC 6750 b64token grammar, matched as a whole. */
const B64_TOKEN = /^[A-Za-z0-9._~+/-]+=*$/;

/** One ASCII serialized http/https origin with host and optional port. */
function parseOrigin(raw: string): string {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        throw new Error('Invalid configuration: MCP_ALLOWED_ORIGINS entries must be origins.');
    }
    if (
        (url.protocol !== 'http:' && url.protocol !== 'https:') ||
        url.hostname.length === 0 ||
        url.username.length > 0 ||
        url.password.length > 0 ||
        url.pathname !== '/' ||
        url.search.length > 0 ||
        url.hash.length > 0
    ) {
        throw new Error('Invalid configuration: MCP_ALLOWED_ORIGINS entries must be origins.');
    }
    // Reject wildcards and the literal "null" origin explicitly.
    if (raw === '*' || raw === 'null') {
        throw new Error('Invalid configuration: MCP_ALLOWED_ORIGINS entries must be origins.');
    }
    return raw;
}

export interface LoadConfigOptions {
    /** Environment to read; defaults to `process.env`. */
    env?: NodeJS.ProcessEnv;
    /** File reader; injectable for tests. */
    readFile?: (path: string) => Promise<string>;
    /** Tool and group names for allow/deny validation; defaults to none. */
    knownToolNames?: readonly string[];
}

/**
 * Load and validate the configuration. Throws fixed safe errors on any
 * invalid setting; the message never echoes a value.
 */
export async function loadConfig(options: LoadConfigOptions = {}): Promise<ServerConfig> {
    const env = options.env ?? process.env;
    const readText = options.readFile ?? ((path: string) => readFile(path, 'utf8'));

    // Reject unknown ARCANE_/MCP_ environment settings.
    for (const key of Object.keys(env)) {
        if (BOOTSTRAP_KEYS.has(key)) continue;
        if (!KNOWN_KEYS.has(key) && /^(ARCANE_|MCP_)/.test(key)) {
            throw new Error(`Invalid configuration: unknown setting ${key}.`);
        }
    }

    // Config file: a missing default file is empty; an explicitly configured
    // file that cannot be read or parsed fails startup.
    const configPath = env['ARCANE_CONFIG'] ?? DEFAULT_CONFIG_PATH;
    const explicit = env['ARCANE_CONFIG'] !== undefined;
    let file: Record<string, string> = {};
    try {
        const contents = await readText(configPath);
        let parsed: unknown;
        try {
            parsed = JSON.parse(contents);
        } catch {
            throw new Error('Invalid configuration: the config file is not valid JSON.');
        }
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            throw new Error('Invalid configuration: the config file root must be an object.');
        }
        for (const [key, value] of Object.entries(parsed)) {
            if (BOOTSTRAP_KEYS.has(key)) {
                throw new Error('Invalid configuration: ARCANE_CONFIG is not a config key.');
            }
            if (!KNOWN_KEYS.has(key)) {
                throw new Error(`Invalid configuration: unknown config key ${key}.`);
            }
            if (typeof value !== 'string') {
                throw new Error(`Invalid configuration: ${key} must be a string.`);
            }
            file[key] = value;
        }
    } catch (error) {
        if (
            !explicit &&
            error instanceof Error &&
            'code' in error &&
            (error as NodeJS.ErrnoException).code === 'ENOENT'
        ) {
            file = {};
        } else {
            throw error;
        }
    }

    // Precedence: environment > file.
    const setting = (key: string): string | undefined => {
        const fromEnv = env[key];
        if (fromEnv !== undefined && fromEnv.length > 0) return fromEnv;
        return file[key];
    };

    const urlRaw = setting('ARCANE_URL');
    const apiKeyRaw = setting('ARCANE_API_KEY');
    if (urlRaw === undefined) {
        throw new Error('Invalid configuration: ARCANE_URL is required.');
    }
    if (apiKeyRaw === undefined || apiKeyRaw.length === 0) {
        throw new Error('Invalid configuration: ARCANE_API_KEY is required.');
    }
    const arcaneUrl = parseArcaneUrl(urlRaw);

    const transport = parseEnum(setting('MCP_TRANSPORT') ?? 'stdio', 'MCP_TRANSPORT', [
        'stdio',
        'http',
    ] as const);
    const httpHost = setting('MCP_HTTP_HOST') ?? '0.0.0.0';
    const httpPortRaw = setting('MCP_HTTP_PORT') ?? '8080';
    const httpPort = parseInteger(httpPortRaw, 'MCP_HTTP_PORT');
    if (httpPort < 1 || httpPort > 65535) {
        throw new Error('Invalid configuration: MCP_HTTP_PORT must be between 1 and 65535.');
    }

    const authDisabled = parseBoolean(setting('MCP_AUTH_DISABLED') ?? 'false', 'MCP_AUTH_DISABLED');
    if (authDisabled && httpHost !== '127.0.0.1') {
        throw new Error(
            'Invalid configuration: MCP_AUTH_DISABLED requires MCP_HTTP_HOST=127.0.0.1.',
        );
    }

    const authTokenRaw = setting('MCP_AUTH_TOKEN');
    let authToken: Secret | undefined;
    if (transport === 'http' && !authDisabled) {
        if (authTokenRaw === undefined || authTokenRaw.length === 0) {
            throw new Error(
                'Invalid configuration: MCP_AUTH_TOKEN is required for authenticated HTTP.',
            );
        }
        if (!B64_TOKEN.test(authTokenRaw)) {
            throw new Error('Invalid configuration: MCP_AUTH_TOKEN has an invalid format.');
        }
        authToken = new Secret(authTokenRaw);
    } else if (authTokenRaw !== undefined && authTokenRaw.length > 0) {
        if (!B64_TOKEN.test(authTokenRaw)) {
            throw new Error('Invalid configuration: MCP_AUTH_TOKEN has an invalid format.');
        }
        authToken = new Secret(authTokenRaw);
    }

    const tlsInsecure = parseBoolean(
        setting('ARCANE_TLS_INSECURE') ?? 'false',
        'ARCANE_TLS_INSECURE',
    );
    const getRequestRetries = parseNonnegativeInteger(
        setting('ARCANE_GET_RETRIES') ?? '2',
        'ARCANE_GET_RETRIES',
    );
    const retryBaseMs = parseNonnegativeInteger(
        setting('ARCANE_RETRY_BASE_MS') ?? '200',
        'ARCANE_RETRY_BASE_MS',
    );
    const retryMaxMs = parseNonnegativeInteger(
        setting('ARCANE_RETRY_MAX_MS') ?? '2000',
        'ARCANE_RETRY_MAX_MS',
    );
    if (retryMaxMs < retryBaseMs) {
        throw new Error(
            'Invalid configuration: ARCANE_RETRY_MAX_MS must not be below ARCANE_RETRY_BASE_MS.',
        );
    }

    const outputMaxBytes = parsePositiveInteger(
        setting('MCP_OUTPUT_MAX_BYTES') ?? '1048576',
        'MCP_OUTPUT_MAX_BYTES',
    );
    const logOutputBytes = parsePositiveInteger(
        setting('MCP_LOG_OUTPUT_BYTES') ?? '262144',
        'MCP_LOG_OUTPUT_BYTES',
    );
    const toolOutputBytes = parsePositiveInteger(
        setting('MCP_TOOL_OUTPUT_BYTES') ?? '262144',
        'MCP_TOOL_OUTPUT_BYTES',
    );
    if (logOutputBytes > outputMaxBytes || toolOutputBytes > outputMaxBytes) {
        throw new Error(
            'Invalid configuration: per-response limits must not exceed MCP_OUTPUT_MAX_BYTES.',
        );
    }

    const logMaxLines = parsePositiveInteger(
        setting('ARCANE_LOG_MAX_LINES') ?? '2000',
        'ARCANE_LOG_MAX_LINES',
    );
    const logDefaultLines = parsePositiveInteger(
        setting('ARCANE_LOG_DEFAULT_LINES') ?? '200',
        'ARCANE_LOG_DEFAULT_LINES',
    );
    if (logDefaultLines > logMaxLines) {
        throw new Error(
            'Invalid configuration: ARCANE_LOG_DEFAULT_LINES must not exceed ARCANE_LOG_MAX_LINES.',
        );
    }

    const connectorName = setting('MCP_CONNECTOR_NAME') ?? 'Arcane_MCP';
    const portalId = setting('MCP_PORTAL_ID') ?? 'arcane';
    const toolPrefix = setting('MCP_TOOL_PREFIX') ?? '';
    if (!/^[A-Za-z0-9_-]{1,16}$/.test(connectorName)) {
        throw new Error('Invalid configuration: MCP_CONNECTOR_NAME is invalid.');
    }
    if (!/^[A-Za-z0-9-]{1,8}$/.test(portalId)) {
        throw new Error('Invalid configuration: MCP_PORTAL_ID is invalid.');
    }
    if (toolPrefix.length > 0 && !/^[A-Za-z0-9_-]*$/.test(toolPrefix)) {
        throw new Error('Invalid configuration: MCP_TOOL_PREFIX contains invalid characters.');
    }

    // A nonempty prefix must not contain a configured credential as a substring.
    const apiKey = new Secret(apiKeyRaw);
    if (
        toolPrefix.length > 0 &&
        ((apiKeyRaw.length > 0 && toolPrefix.includes(apiKeyRaw)) ||
            (authTokenRaw !== undefined &&
                authTokenRaw.length > 0 &&
                toolPrefix.includes(authTokenRaw)))
    ) {
        throw new Error('Invalid configuration: MCP_TOOL_PREFIX must not contain a credential.');
    }

    const allowedOriginsRaw = setting('MCP_ALLOWED_ORIGINS') ?? '';
    const allowedOrigins = parseList(allowedOriginsRaw).map(parseOrigin);
    for (const origin of allowedOrigins) {
        if (
            (apiKeyRaw.length > 0 && origin.includes(apiKeyRaw)) ||
            (authTokenRaw !== undefined && authTokenRaw.length > 0 && origin.includes(authTokenRaw))
        ) {
            throw new Error(
                'Invalid configuration: MCP_ALLOWED_ORIGINS must not contain a credential.',
            );
        }
    }

    const enable = parseList(setting('ARCANE_ENABLE') ?? '');
    const disable = parseList(setting('ARCANE_DISABLE') ?? '');
    if (options.knownToolNames !== undefined) {
        const known = new Set(options.knownToolNames);
        for (const name of [...enable, ...disable]) {
            if (!known.has(name)) {
                throw new Error('Invalid configuration: unknown tool or group name.');
            }
        }
    }

    const config: ServerConfig = {
        arcaneUrl,
        apiKey,
        defaultEnvironment: setting('ARCANE_DEFAULT_ENVIRONMENT'),
        toolPreset: parseEnum(setting('ARCANE_TOOL_PRESET') ?? 'read-only', 'ARCANE_TOOL_PRESET', [
            'read-only',
            'operator',
            'full',
        ] as const),
        enable,
        disable,
        toolPrefix,
        connectorName,
        portalId,
        showEnvValues: parseBoolean(
            setting('ARCANE_SHOW_ENV_VALUES') ?? 'false',
            'ARCANE_SHOW_ENV_VALUES',
        ),
        tlsInsecure,
        deployTimeoutSeconds: parsePositiveInteger(
            setting('ARCANE_DEPLOY_TIMEOUT_S') ?? '600',
            'ARCANE_DEPLOY_TIMEOUT_S',
        ),
        deployProgressEnabled: parseBoolean(
            setting('ARCANE_DEPLOY_PROGRESS_ENABLED') ?? 'true',
            'ARCANE_DEPLOY_PROGRESS_ENABLED',
        ),
        streamLineMaxBytes: parsePositiveInteger(
            setting('ARCANE_STREAM_LINE_MAX_BYTES') ?? '65536',
            'ARCANE_STREAM_LINE_MAX_BYTES',
        ),
        requestTimeoutSeconds: parsePositiveInteger(
            setting('ARCANE_REQUEST_TIMEOUT_S') ?? '30',
            'ARCANE_REQUEST_TIMEOUT_S',
        ),
        getRequestRetries,
        retryBaseMs,
        retryMaxMs,
        listMaxLimit: parsePositiveInteger(
            setting('ARCANE_LIST_MAX_LIMIT') ?? '1000',
            'ARCANE_LIST_MAX_LIMIT',
        ),
        listMaxStart: parseNonnegativeInteger(
            setting('ARCANE_LIST_MAX_START') ?? '1000000',
            'ARCANE_LIST_MAX_START',
        ),
        activityMaxMessages: parsePositiveInteger(
            setting('ARCANE_ACTIVITY_MAX_MESSAGES') ?? '1000',
            'ARCANE_ACTIVITY_MAX_MESSAGES',
        ),
        logDefaultLines,
        logMaxLines,
        logDownloadMaxBytes: parsePositiveInteger(
            setting('ARCANE_LOG_DOWNLOAD_MAX_BYTES') ?? '16777216',
            'ARCANE_LOG_DOWNLOAD_MAX_BYTES',
        ),
        transport,
        httpHost,
        httpPort,
        authToken,
        authDisabled,
        allowedOrigins,
        outputMaxBytes,
        logOutputBytes,
        toolOutputBytes,
        logTruncation: parseEnum(setting('MCP_LOG_TRUNCATION') ?? 'newest', 'MCP_LOG_TRUNCATION', [
            'newest',
            'oldest',
        ] as const),
        toolTruncation: parseEnum(
            setting('MCP_TOOL_TRUNCATION') ?? 'oldest',
            'MCP_TOOL_TRUNCATION',
            ['oldest', 'newest'] as const,
        ),
        auditLogFile: setting('AUDIT_LOG_FILE'),
        logLevel: parseEnum(setting('LOG_LEVEL') ?? 'info', 'LOG_LEVEL', [
            'debug',
            'info',
            'warn',
            'error',
        ] as const),
    };

    // Startup diagnostics required by the contract, emitted regardless of LOG_LEVEL.
    if (config.tlsInsecure) {
        process.stderr.write(`${TLS_INSECURE_WARNING}\n`);
    }
    if (config.authDisabled) {
        process.stderr.write(`${AUTH_DISABLED_WARNING}\n`);
    }

    return config;
}

/**
 * Validate the composed tool-name budget for one enabled tool (FR-035).
 * The published name is the prefix immediately followed by the bare catalogue
 * name; it must be at most 40 characters, and the composed portal name
 * `mcp__<connector>__<portal>_<published>` at most 64 characters.
 */
export function validateToolNameBudget(
    config: Pick<ServerConfig, 'toolPrefix' | 'connectorName' | 'portalId'>,
    bareToolName: string,
): void {
    const published = `${config.toolPrefix}${bareToolName}`;
    if (published.length > 40) {
        throw new Error('Invalid configuration: a published tool name exceeds the length budget.');
    }
    const composed = `mcp__${config.connectorName}__${config.portalId}_${published}`;
    if (composed.length > 64) {
        throw new Error('Invalid configuration: a composed tool name exceeds the length budget.');
    }
}

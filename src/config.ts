import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const booleanSetting = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');
const listSetting = z.string().default('').transform((value) =>
  value.split(',').map((item) => item.trim()).filter(Boolean),
);

const schema = z
  .object({
    ARCANE_URL: z.string().url().refine((value) => {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
    }, 'Expected an HTTP(S) URL without credentials'),
    ARCANE_API_KEY: z.string().min(1),
    ARCANE_DEFAULT_ENVIRONMENT: z.string().min(1).optional(),
    ARCANE_TOOL_PRESET: z.enum(['read-only', 'operator', 'full']).default('read-only'),
    ARCANE_ENABLE: listSetting,
    ARCANE_DISABLE: listSetting,
    MCP_TOOL_PREFIX: z.string().regex(/^[A-Za-z0-9_-]*$/).default(''),
    MCP_CONNECTOR_NAME: z.string().regex(/^[A-Za-z0-9_-]+$/).max(16).default('Arcane_MCP'),
    MCP_PORTAL_ID: z.string().regex(/^[A-Za-z0-9-]+$/).max(8).default('arcane'),
    ARCANE_SHOW_ENV_VALUES: booleanSetting,
    ARCANE_TLS_INSECURE: booleanSetting,
    ARCANE_DEPLOY_TIMEOUT_S: z.coerce.number().int().positive().default(600),
    MCP_TRANSPORT: z.enum(['stdio', 'http']).default('stdio'),
    MCP_HTTP_HOST: z.string().min(1).default('0.0.0.0'),
    MCP_HTTP_PORT: z.coerce.number().int().min(1).max(65535).default(8080),
    MCP_AUTH_TOKEN: z.string().min(1).optional(),
    MCP_AUTH_DISABLED: booleanSetting,
    MCP_ALLOWED_ORIGINS: listSetting,
    AUDIT_LOG_FILE: z.string().min(1).optional(),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  })
  .strict()
  .superRefine((config, context) => {
    if (config.MCP_AUTH_DISABLED && config.MCP_HTTP_HOST !== '127.0.0.1') {
      context.addIssue({
        code: 'custom',
        path: ['MCP_AUTH_DISABLED'],
        message: 'Disabling authentication requires a 127.0.0.1 bind',
      });
    }
    if (config.MCP_TRANSPORT === 'http' && !config.MCP_AUTH_DISABLED && !config.MCP_AUTH_TOKEN) {
      context.addIssue({
        code: 'custom',
        path: ['MCP_AUTH_TOKEN'],
        message: 'HTTP transport requires a bearer token',
      });
    }
  });

export class Secret {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return '[REDACTED]';
  }

  toJSON(): string {
    return '[REDACTED]';
  }
}

export function parseConfig(env: NodeJS.ProcessEnv, fileInput: unknown = {}) {
  const file = z.record(z.string(), z.unknown()).parse(fileInput);
  for (const [key, value] of Object.entries(env)) {
    if (
      value !== undefined &&
      /^(ARCANE_|MCP_)/.test(key) &&
      !(key in schema.shape) &&
      key !== 'ARCANE_CONFIG' &&
      key !== 'ARCANE_LIVE_TEST'
    ) {
      throw new Error(`Unknown environment setting: ${key}`);
    }
  }
  const overrides = Object.fromEntries(
    Object.keys(schema.shape).flatMap((key) => env[key] === undefined ? [] : [[key, env[key]]]),
  );
  const config = schema.parse({ ...file, ...overrides });
  return {
    arcaneUrl: config.ARCANE_URL,
    apiKey: new Secret(config.ARCANE_API_KEY),
    defaultEnvironment: config.ARCANE_DEFAULT_ENVIRONMENT,
    preset: config.ARCANE_TOOL_PRESET,
    enable: config.ARCANE_ENABLE,
    disable: config.ARCANE_DISABLE,
    toolPrefix: config.MCP_TOOL_PREFIX,
    connectorName: config.MCP_CONNECTOR_NAME,
    portalId: config.MCP_PORTAL_ID,
    showEnvValues: config.ARCANE_SHOW_ENV_VALUES,
    tlsInsecure: config.ARCANE_TLS_INSECURE,
    deployTimeoutSeconds: config.ARCANE_DEPLOY_TIMEOUT_S,
    transport: config.MCP_TRANSPORT,
    httpHost: config.MCP_HTTP_HOST,
    httpPort: config.MCP_HTTP_PORT,
    authToken: config.MCP_AUTH_TOKEN ? new Secret(config.MCP_AUTH_TOKEN) : undefined,
    authDisabled: config.MCP_AUTH_DISABLED,
    allowedOrigins: config.MCP_ALLOWED_ORIGINS,
    auditLogFile: config.AUDIT_LOG_FILE,
    logLevel: config.LOG_LEVEL,
  };
}

export async function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
  readText: (path: string) => Promise<string> = (path) => readFile(path, 'utf8'),
) {
  const filePath = env.ARCANE_CONFIG ?? '/config/arcane-mcp.json';
  if (!filePath) throw new Error('ARCANE_CONFIG must not be empty');
  let contents: string;
  try {
    contents = await readText(filePath);
  } catch (error) {
    if (
      !env.ARCANE_CONFIG &&
      error instanceof Error &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return parseConfig(env);
    }
    throw error;
  }
  return parseConfig(env, JSON.parse(contents));
}

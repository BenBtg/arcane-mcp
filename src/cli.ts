/**
 * Command-line entry for the arcane-mcp server (tasks T029, T030, T033, T060, T074).
 *
 * Supported commands:
 * - `serve [--stdio|--http]`: start the MCP server over the configured transport.
 * - `check`: verify configuration, version against pin, and zero-input enabled reads.
 * - `tools`: list enabled tools under the effective configuration.
 * - `permissions [--environment]`: print sorted union of required Arcane permissions.
 * - `version` / `--version`: print server version and pinned Arcane version without network/config.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArcaneClient } from './arcane/client.js';
import {
    ALL_GROUPS,
    CATALOGUE,
    CATALOGUE_BY_NAME,
    loadInputSchemaTemplates,
    permissionUnion,
    resolveEnabledTools,
    validateNameBudgets,
} from './catalogue.js';
import {
    loadConfig,
    VERSION_MISMATCH_DIAGNOSTIC,
    VERSION_UNAVAILABLE_DIAGNOSTIC,
    type ServerConfig,
} from './config.js';
import { validateOutputBudget } from './result/canonical.js';
import { AuditLogger } from './security/audit.js';
import { startHttpServer } from './server/http.js';
import { SERVER_NAME, SERVER_VERSION } from './server/mcp.js';
import { runStdioServer } from './server/stdio.js';
import { loadPinnedArtifacts, permissionAllowlist } from './spec/pin.js';
import { ToolExecutor } from './tools/index.js';

export const COMMANDS = ['serve', 'check', 'tools', 'permissions', 'version'] as const;

export type Command = (typeof COMMANDS)[number];

export interface RunResult {
    exitCode: number;
    stdout?: string;
    stderr?: string;
}

export function isCommand(value: string | undefined): value is Command {
    return value !== undefined && (COMMANDS as readonly string[]).includes(value);
}

export function defaultRepoRoot(): string {
    // Compiled to dist/cli.js or run from src/cli.ts -> parent directory is repo root.
    return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

/** Zero-input read tools that `check` can invoke directly without caller IDs. */
const ZERO_INPUT_READ_TOOLS = new Set([
    'environment_list',
    'environment_get',
    'version_get',
    'container_list',
    'container_counts',
    'project_list',
    'project_counts',
    'image_list',
    'image_update_summary',
    'volume_list',
    'network_list',
    'system_docker_info',
    'system_disk_usage',
    'activity_list',
    'event_list',
    'vulnerability_summary',
]);

export function formatStartupSummary(
    config: ServerConfig,
    enabledNames: ReadonlySet<string>,
): string {
    const destructive = CATALOGUE.filter(
        (t) => t.class === 'destructive' && enabledNames.has(t.name),
    ).map((t) => t.name);
    const destructiveNote = destructive.length === 0 ? 'none' : destructive.join(', ');
    return `Preset: ${config.toolPreset}; enabled tools: ${enabledNames.size}; destructive tools: ${destructiveNote}.`;
}

export async function runAsync(
    argv: readonly string[],
    options: {
        env?: Record<string, string | undefined>;
        repoRoot?: string;
        writeStdout?: (text: string) => void;
        writeStderr?: (text: string) => void;
    } = {},
): Promise<RunResult> {
    const repoRoot = options.repoRoot ?? defaultRepoRoot();
    const env = options.env ?? process.env;
    const rawCommand = argv[0];

    if (rawCommand === '--version' || rawCommand === 'version') {
        const artifacts = await loadPinnedArtifacts(path.join(repoRoot, 'spec'));
        return {
            exitCode: 0,
            stdout: `${SERVER_NAME} ${SERVER_VERSION} (Arcane pin ${artifacts.pin.version})`,
        };
    }

    if (!isCommand(rawCommand)) {
        return { exitCode: 1, stderr: `Usage: arcane-mcp <${COMMANDS.join('|')}>` };
    }

    const flags = argv.slice(1);
    const envOverride: Record<string, string | undefined> = { ...env };
    if (rawCommand === 'serve') {
        if (flags.includes('--stdio')) envOverride['MCP_TRANSPORT'] = 'stdio';
        if (flags.includes('--http')) envOverride['MCP_TRANSPORT'] = 'http';
    }

    let config: ServerConfig;
    try {
        config = await loadConfig({
            env: envOverride,
            knownToolNames: [...CATALOGUE_BY_NAME.keys(), ...ALL_GROUPS],
        });
    } catch {
        return { exitCode: 1, stderr: 'Invalid configuration.' };
    }

    const artifacts = await loadPinnedArtifacts(path.join(repoRoot, 'spec'));
    const allowlist = permissionAllowlist(artifacts);

    let enabledSet: Set<string>;
    try {
        enabledSet = resolveEnabledTools({
            toolPreset: config.toolPreset,
            enable: config.enable,
            disable: config.disable,
        });
        const enabledDefs = CATALOGUE.filter((t) => enabledSet.has(t.name));
        validateNameBudgets(enabledDefs, {
            toolPrefix: config.toolPrefix,
            connectorName: config.connectorName,
            portalId: config.portalId,
        });
        validateOutputBudget(enabledDefs, allowlist, {
            logOutputBytes: config.logOutputBytes,
            toolOutputBytes: config.toolOutputBytes,
        });
    } catch {
        return { exitCode: 1, stderr: 'Invalid configuration.' };
    }

    if (rawCommand === 'tools') {
        const lines = CATALOGUE.filter((t) => enabledSet.has(t.name)).map(
            (t) => `${config.toolPrefix}${t.name} [${t.group}] (${t.class})`,
        );
        return { exitCode: 0, stdout: lines.join('\n') };
    }

    if (rawCommand === 'permissions') {
        const envOnly = flags.includes('--environment');
        const perms = permissionUnion(enabledSet, { environmentScopedOnly: envOnly });
        return { exitCode: 0, stdout: perms.join('\n') };
    }

    const inputTemplates = await loadInputSchemaTemplates(repoRoot);
    const client = new ArcaneClient(config.arcaneUrl, config.apiKey, {
        timeoutMs: config.requestTimeoutSeconds * 1000,
        getRetries: config.getRequestRetries,
        retryBaseMs: config.retryBaseMs,
        retryMaxMs: config.retryMaxMs,
        tlsInsecure: config.tlsInsecure,
        permissionAllowlist: allowlist,
        warn: (msg) => {
            (options.writeStderr ?? ((m) => process.stderr.write(`${m}\n`)))(msg);
        },
    });

    if (rawCommand === 'check') {
        const audit = new AuditLogger({
            primary: {
                write: (line) =>
                    new Promise<void>((resolve, reject) => {
                        process.stderr.write(line, (err) => (err ? reject(err) : resolve()));
                    }),
            },
            auditLogFile: config.auditLogFile,
        });
        try {
            await audit.verifyStartup();
        } catch {
            await client.close();
            return { exitCode: 1, stderr: 'Configured audit log file cannot be opened.' };
        }
        const executor = new ToolExecutor({
            config,
            client,
            audit,
            enabledTools: enabledSet,
            inputTemplates,
            pinnedVersion: artifacts.pin.version,
        });
        const outputLines: string[] = [];
        let anyFailed = false;
        let anyNotChecked = false;
        const pinNorm = artifacts.pin.version.replace(/^v/i, '');
        const enabledReads = CATALOGUE.filter((t) => t.class === 'read' && enabledSet.has(t.name));

        // If version_get is disabled, still run a non-audited version check against the pin
        if (!enabledSet.has('version_get')) {
            try {
                const rawServer = await client.request('GET', '/version', {
                    operationId: 'getVersion',
                });
                const sRec =
                    typeof rawServer === 'object' && rawServer !== null && !Array.isArray(rawServer)
                        ? (rawServer as Record<string, unknown>)
                        : {};
                const sVer =
                    typeof sRec['currentVersion'] === 'string'
                        ? sRec['currentVersion']
                        : typeof sRec['version'] === 'string'
                          ? sRec['version']
                          : 'unknown';
                let envVerNote = '';
                if (config.defaultEnvironment !== undefined) {
                    const rawEnv = await client.request(
                        'GET',
                        `/agents/${encodeURIComponent(config.defaultEnvironment)}/version`,
                        { operationId: 'getEnvironmentVersion' },
                    );
                    const eWrap =
                        typeof rawEnv === 'object' && rawEnv !== null && !Array.isArray(rawEnv)
                            ? (rawEnv as Record<string, unknown>)
                            : {};
                    const eRec =
                        typeof eWrap['data'] === 'object' && eWrap['data'] !== null
                            ? (eWrap['data'] as Record<string, unknown>)
                            : eWrap;
                    const eVer =
                        typeof eRec['currentVersion'] === 'string'
                            ? eRec['currentVersion']
                            : typeof eRec['version'] === 'string'
                              ? eRec['version']
                              : 'unknown';
                    envVerNote = `, environment ${eVer}`;
                }
                outputLines.push(`version: server ${sVer}${envVerNote} (pinned ${pinNorm})`);
            } catch {
                anyFailed = true;
                outputLines.push(`version: failed (pinned ${pinNorm})`);
            }
        }

        for (const tool of enabledReads) {
            if (!ZERO_INPUT_READ_TOOLS.has(tool.name)) {
                anyNotChecked = true;
                outputLines.push(`${tool.name}: not-checked (requires resource input)`);
                continue;
            }
            const res = await executor.execute(tool.name, {}, 'cli:check');
            if (res.isError) {
                anyFailed = true;
                outputLines.push(
                    `${tool.name}: failed (${String(res.structuredContent.data['errorKind'] ?? 'error')})`,
                );
            } else if (tool.name === 'version_get') {
                const d = res.structuredContent.data;
                const sVer =
                    typeof d['serverVersion'] === 'string' ? d['serverVersion'] : 'unknown';
                const eVer =
                    typeof d['environmentVersion'] === 'string'
                        ? `, environment ${d['environmentVersion']}`
                        : '';
                const mismatch = res.structuredContent.warnings.includes('version-mismatch')
                    ? ' (version-mismatch)'
                    : '';
                outputLines.push(
                    `${tool.name}: ok server ${sVer}${eVer} (pinned ${pinNorm})${mismatch}`,
                );
            } else {
                outputLines.push(`${tool.name}: ok`);
            }
        }
        await client.close();
        const exitCode = anyFailed ? 1 : anyNotChecked ? 2 : 0;
        return { exitCode, stdout: outputLines.join('\n') };
    }

    // serve
    const primaryStream = config.transport === 'stdio' ? process.stderr : process.stdout;
    const audit = new AuditLogger({
        primary: {
            write: (line) =>
                new Promise<void>((resolve, reject) => {
                    primaryStream.write(line, (err) => (err ? reject(err) : resolve()));
                }),
        },
        auditLogFile: config.auditLogFile,
    });
    try {
        await audit.verifyStartup();
    } catch {
        await client.close();
        return { exitCode: 1, stderr: 'Configured audit log file cannot be opened.' };
    }

    const writeDiag = options.writeStderr ?? ((m: string) => process.stderr.write(`${m}\n`));
    writeDiag(formatStartupSummary(config, enabledSet));

    // Non-fatal startup version check against pinned Arcane version
    try {
        const rawVer = await client.request('GET', '/version', { operationId: 'getVersion' });
        const rec =
            typeof rawVer === 'object' && rawVer !== null && !Array.isArray(rawVer)
                ? (rawVer as Record<string, unknown>)
                : undefined;
        const inner =
            rec !== undefined && typeof rec['data'] === 'object' && rec['data'] !== null
                ? (rec['data'] as Record<string, unknown>)
                : rec;
        const ver =
            inner !== undefined && typeof inner['currentVersion'] === 'string'
                ? inner['currentVersion']
                : inner !== undefined && typeof inner['version'] === 'string'
                  ? inner['version']
                  : undefined;
        const pinNorm = artifacts.pin.version.replace(/^v/i, '');
        if (ver === undefined) {
            writeDiag(VERSION_UNAVAILABLE_DIAGNOSTIC);
        } else if (ver.trim().replace(/^v/i, '') !== pinNorm) {
            writeDiag(VERSION_MISMATCH_DIAGNOSTIC);
        }
    } catch {
        writeDiag(VERSION_UNAVAILABLE_DIAGNOSTIC);
    }

    const executor = new ToolExecutor({
        config,
        client,
        audit,
        enabledTools: enabledSet,
        inputTemplates,
        pinnedVersion: artifacts.pin.version,
        onPrimaryAuditFailure: () => {
            process.exit(1);
        },
    });

    if (config.transport === 'stdio') {
        await runStdioServer(executor);
        return { exitCode: 0 };
    }

    await startHttpServer({ config, executor, audit });
    // Keep HTTP server alive until SIGINT/SIGTERM
    await new Promise<void>((resolve) => {
        const stop = (): void => resolve();
        process.once('SIGINT', stop);
        process.once('SIGTERM', stop);
    });
    await client.close();
    return { exitCode: 0 };
}

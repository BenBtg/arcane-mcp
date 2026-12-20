/**
 * Unified tool execution pipeline (tasks T018, T019).
 *
 * Handles:
 * - stripping optional prefix and refusing disabled/unknown tools (audited as refused);
 * - validating arguments against the materialized JSON Schema and validating path segments;
 * - collecting known secrets from config + arguments for redaction;
 * - running the read or write handler;
 * - redacting structured data, applying deterministic bounded selection and rendering;
 * - emitting exactly one redacted AuditRecord per call and applying audit-failure outcome rules.
 */
import { Ajv, type ValidateFunction } from 'ajv';
import { ArcaneClient } from '../arcane/client.js';
import { ArcaneError } from '../arcane/errors.js';
import { validatePathSegment } from '../arcane/paths.js';
import {
    CATALOGUE,
    CATALOGUE_BY_NAME,
    materializeInputSchema,
    type JsonSchema,
    type ToolDef,
} from '../catalogue.js';
import type { ServerConfig } from '../config.js';
import {
    buildBoundedResult,
    type CanonicalResult,
    type ResultOutcome,
    type WarningCode,
} from '../result/canonical.js';
import { AuditLogger, sanitizeAuditArgs, type AuditOutcome } from '../security/audit.js';
import { collectKnownSecrets, redactStructured } from '../security/redact.js';
import { READ_HANDLERS, type ToolExecutionResult, type ToolHandler } from './read.js';
import { WRITE_HANDLERS } from './write.js';

const ALL_HANDLERS: Record<string, ToolHandler> = {
    ...READ_HANDLERS,
    ...WRITE_HANDLERS,
};

const PATH_SEGMENT_KEYS = [
    'containerId',
    'projectId',
    'imageId',
    'volumeName',
    'networkId',
    'activityId',
];

export interface ToolCallMcpResponse {
    content: Array<{ type: 'text'; text: string }>;
    structuredContent: CanonicalResult;
    isError: boolean;
}

export interface ToolExecutorOptions {
    config: ServerConfig;
    client: ArcaneClient;
    audit: AuditLogger;
    enabledTools: ReadonlySet<string>;
    inputTemplates: Record<string, JsonSchema>;
    pinnedVersion: string;
    onPrimaryAuditFailure?: () => void;
}

export class ToolExecutor {
    readonly #config: ServerConfig;
    readonly #client: ArcaneClient;
    readonly #audit: AuditLogger;
    readonly #enabledTools: ReadonlySet<string>;
    readonly #materializedSchemas = new Map<string, JsonSchema>();
    readonly #validators = new Map<string, ValidateFunction>();
    readonly #pinnedVersion: string;
    readonly #onPrimaryAuditFailure: (() => void) | undefined;

    constructor(options: ToolExecutorOptions) {
        this.#config = options.config;
        this.#client = options.client;
        this.#audit = options.audit;
        this.#enabledTools = options.enabledTools;
        this.#pinnedVersion = options.pinnedVersion;
        this.#onPrimaryAuditFailure = options.onPrimaryAuditFailure;

        const ajv = new Ajv({ allErrors: false, strict: false });
        for (const tool of CATALOGUE) {
            const template = options.inputTemplates[tool.name];
            if (template !== undefined) {
                const materialized = materializeInputSchema(template, options.config);
                this.#materializedSchemas.set(tool.name, materialized);
                this.#validators.set(tool.name, ajv.compile(materialized));
            }
        }
    }

    get enabledToolDefs(): ToolDef[] {
        return CATALOGUE.filter((tool) => this.#enabledTools.has(tool.name));
    }

    publishedName(tool: ToolDef): string {
        return `${this.#config.toolPrefix}${tool.name}`;
    }

    schemaFor(toolName: string): JsonSchema {
        return this.#materializedSchemas.get(toolName) ?? { type: 'object', properties: {} };
    }

    resolveUnprefixedName(requestedName: string): string {
        const prefix = this.#config.toolPrefix;
        if (prefix.length > 0 && requestedName.startsWith(prefix)) {
            return requestedName.slice(prefix.length);
        }
        return requestedName;
    }

    async execute(
        requestedName: string,
        rawArgs: Record<string, unknown> | undefined,
        clientLabel: string,
    ): Promise<ToolCallMcpResponse> {
        const startMs = performance.now();
        const unprefixed = this.resolveUnprefixedName(requestedName);
        const toolDef = CATALOGUE_BY_NAME.get(unprefixed);
        const args = rawArgs ?? {};

        const configSecrets: string[] = [this.#config.apiKey.reveal()];
        if (this.#config.authToken !== undefined) {
            configSecrets.push(this.#config.authToken.reveal());
        }
        const knownSecrets: string[] = [...configSecrets, ...collectKnownSecrets(args)];

        const maxBytes =
            unprefixed === 'container_logs'
                ? this.#config.logOutputBytes
                : this.#config.toolOutputBytes;
        const direction =
            unprefixed === 'container_logs'
                ? this.#config.logTruncation
                : this.#config.toolTruncation;

        // Refused: unknown or disabled tool
        if (toolDef === undefined || !this.#enabledTools.has(toolDef.name)) {
            const { result, text } = buildBoundedResult({
                tool: toolDef?.name ?? unprefixed,
                outcome: 'error',
                data: { errorKind: 'disabled' },
                maxBytes,
                direction,
            });
            await this.#audit.emit({
                ts: new Date().toISOString(),
                event: 'tool_call',
                tool: toolDef?.name ?? unprefixed,
                class: toolDef?.class,
                client: clientLabel,
                args: sanitizeAuditArgs(args, knownSecrets),
                outcome: 'refused',
                durationMs: Math.max(0, Math.round(performance.now() - startMs)),
            });
            return { content: [{ type: 'text', text }], structuredContent: result, isError: true };
        }

        // Validate input schema + path segments
        const validator = this.#validators.get(toolDef.name);
        let validationFailed = false;
        if (validator !== undefined && !validator(args)) {
            validationFailed = true;
        }
        if (!validationFailed) {
            for (const key of PATH_SEGMENT_KEYS) {
                if (args[key] !== undefined) {
                    try {
                        validatePathSegment(args[key]);
                    } catch {
                        validationFailed = true;
                        break;
                    }
                }
            }
        }

        let execResult: ToolExecutionResult;
        if (validationFailed) {
            execResult = {
                outcome: 'error',
                isError: true,
                data: { errorKind: 'validation' },
            };
        } else {
            const handler = ALL_HANDLERS[toolDef.name];
            if (handler === undefined) {
                execResult = {
                    outcome: 'error',
                    isError: true,
                    data: { errorKind: 'disabled' },
                };
            } else {
                try {
                    execResult = await handler(
                        {
                            client: this.#client,
                            config: this.#config,
                            pinnedVersion: this.#pinnedVersion,
                            knownSecrets,
                            preflightMutation: () => this.#audit.preflightMutation(),
                        },
                        args,
                    );
                } catch (error) {
                    if (error instanceof ArcaneError) {
                        const errData: Record<string, unknown> = { errorKind: error.kind };
                        if (error.status !== undefined) errData['status'] = error.status;
                        if (error.permission !== undefined) {
                            errData['permission'] = error.permission;
                        }
                        execResult = {
                            outcome: 'error',
                            isError: true,
                            status: error.status,
                            data: errData,
                        };
                    } else {
                        execResult = {
                            outcome: 'error',
                            isError: true,
                            data: { errorKind: 'transport' },
                        };
                    }
                }
            }
        }

        // Redact structured data (logs & compose already ran redactUnstructured)
        const redactedData =
            toolDef.name === 'container_logs' || toolDef.name === 'project_compose'
                ? execResult.data
                : (redactStructured(execResult.data, configSecrets) as Record<string, unknown>);

        const auditOutcome: AuditOutcome =
            execResult.outcome === 'success' ||
            execResult.outcome === 'confirmed-state-unknown' ||
            execResult.outcome === 'still-visible'
                ? 'success'
                : execResult.outcome === 'write-outcome-unknown'
                  ? 'unknown'
                  : 'error';

        const sinkStatus = await this.#audit.emit({
            ts: new Date().toISOString(),
            event: 'tool_call',
            tool: toolDef.name,
            class: toolDef.class,
            client: clientLabel,
            ...(execResult.environment !== undefined
                ? { environment: execResult.environment }
                : {}),
            args: sanitizeAuditArgs(args, knownSecrets),
            outcome: auditOutcome,
            ...(execResult.status !== undefined ? { status: execResult.status } : {}),
            ...(execResult.activityId !== undefined ? { activityId: execResult.activityId } : {}),
            durationMs: Math.max(0, Math.round(performance.now() - startMs)),
        });

        let finalOutcome: ResultOutcome = execResult.outcome;
        let finalData: Record<string, unknown> = redactedData;
        const finalWarnings: WarningCode[] = [...(execResult.warnings ?? [])];
        let isError =
            execResult.isError ??
            (finalOutcome === 'error' || finalOutcome === 'write-outcome-unknown');

        // Apply contracts/audit.md failure rules
        if (sinkStatus.fileFailed || sinkStatus.primaryFailed) {
            if (!finalWarnings.includes('audit-failure')) {
                finalWarnings.push('audit-failure');
            }
            if (toolDef.class === 'read' && finalOutcome === 'success') {
                finalOutcome = 'error';
                finalData = { errorKind: 'audit' };
                isError = true;
            }
        }

        const { result, text } = buildBoundedResult({
            tool: toolDef.name,
            outcome: finalOutcome,
            data: finalData,
            warnings: finalWarnings,
            maxBytes,
            direction,
        });

        if (sinkStatus.primaryFailed && this.#onPrimaryAuditFailure !== undefined) {
            queueMicrotask(this.#onPrimaryAuditFailure);
        }

        return {
            content: [{ type: 'text', text }],
            structuredContent: result,
            isError,
        };
    }
}

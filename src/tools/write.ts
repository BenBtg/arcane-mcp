/**
 * All 12 write and 2 destructive tool handlers (tasks T036-T041, T044-T046, T070).
 *
 * Implements contracts/write-inputs.md, contracts/write-outputs.md and
 * contracts/audit.md mutation preflight rules.
 */
import { unwrapEnvelope, type RequestQuery } from '../arcane/client.js';
import { resolveEnvironment } from '../arcane/environment.js';
import { ArcaneError } from '../arcane/errors.js';
import { encodePathSegment } from '../arcane/paths.js';
import { readJsonStream } from '../arcane/stream.js';
import type { WarningCode } from '../result/canonical.js';
import type { ToolContext, ToolExecutionResult, ToolHandler } from './read.js';

function optStr(obj: Record<string, unknown>, key: string): string | undefined {
    const v = obj[key];
    return typeof v === 'string' ? v : undefined;
}

function optBool(obj: Record<string, unknown>, key: string): boolean | undefined {
    const v = obj[key];
    return typeof v === 'boolean' ? v : undefined;
}

function optInt(obj: Record<string, unknown>, key: string): number | undefined {
    const v = obj[key];
    return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : undefined;
}

function pickDefined(obj: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
        if (v !== undefined) out[k] = v;
    }
    return out;
}

function asRecordOrNull(value: unknown): Record<string, unknown> | null {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
}

function extractActivityId(body: unknown): string | undefined {
    const rec = asRecordOrNull(body);
    if (rec === null) return undefined;
    if (typeof rec['activityId'] === 'string' && rec['activityId'].length > 0) {
        return rec['activityId'];
    }
    const inner = asRecordOrNull(rec['data']);
    if (
        inner !== null &&
        typeof inner['activityId'] === 'string' &&
        inner['activityId'].length > 0
    ) {
        return inner['activityId'];
    }
    return undefined;
}

function extractProjectObservedState(raw: unknown): Record<string, unknown> | undefined {
    const unwrapped = unwrapEnvelope(raw);
    const rec = asRecordOrNull(unwrapped);
    if (rec === null) return undefined;
    const state = pickDefined({
        status: optStr(rec, 'status'),
        runningCount: optInt(rec, 'runningCount'),
        serviceCount: optInt(rec, 'serviceCount'),
    });
    return Object.keys(state).length > 0 ? state : undefined;
}

function extractContainerObservedState(raw: unknown): Record<string, unknown> | undefined {
    const unwrapped = unwrapEnvelope(raw);
    const rec = asRecordOrNull(unwrapped);
    if (rec === null) return undefined;
    const stateObj = asRecordOrNull(rec['state']);
    if (stateObj !== null) {
        const state = pickDefined({
            status: optStr(stateObj, 'status'),
            running: optBool(stateObj, 'running'),
        });
        return Object.keys(state).length > 0 ? state : undefined;
    }
    const state = pickDefined({
        status: optStr(rec, 'status'),
        running: optBool(rec, 'running'),
    });
    return Object.keys(state).length > 0 ? state : undefined;
}

async function envSegment(
    ctx: ToolContext,
    args: Record<string, unknown>,
): Promise<{ id: string; seg: string }> {
    const selector = typeof args['environment'] === 'string' ? args['environment'] : undefined;
    const env = await resolveEnvironment(ctx.client, selector, ctx.config.defaultEnvironment);
    return { id: env.id, seg: encodePathSegment(env.id) };
}

function auditPreflightError(environment?: string): ToolExecutionResult {
    return {
        outcome: 'error',
        isError: true,
        environment,
        warnings: ['audit-failure'],
        data: { errorKind: 'audit' },
    };
}

/**
 * Convert an error thrown during a sent non-GET mutation into either a known
 * HTTP error (when Arcane returned 4xx/5xx) or a `write-outcome-unknown`
 * result (when transport/timeout/invalid-response left the outcome uncertain).
 */
function mapMutationError(
    error: unknown,
    meta: {
        action: string;
        resourceId?: string;
        environment?: string;
        warnings?: WarningCode[];
    },
): ToolExecutionResult {
    const baseWarnings = meta.warnings ?? [];
    if (error instanceof ArcaneError && error.kind === 'http') {
        return {
            outcome: 'error',
            isError: true,
            status: error.status,
            environment: meta.environment,
            warnings: baseWarnings,
            data: pickDefined({
                errorKind: 'http',
                status: error.status,
                permission: error.permission,
                action: meta.action,
                resourceId: meta.resourceId,
            }),
        };
    }
    const kind = error instanceof ArcaneError ? error.kind : 'transport';
    const status = error instanceof ArcaneError ? error.status : undefined;
    return {
        outcome: 'write-outcome-unknown',
        isError: true,
        status,
        environment: meta.environment,
        warnings: [...baseWarnings, 'write-outcome-unknown'],
        data: pickDefined({
            errorKind: kind,
            status,
            action: meta.action,
            resourceId: meta.resourceId,
        }),
    };
}

function isUsableAck(raw: unknown): boolean {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
    const rec = raw as Record<string, unknown>;
    if ('success' in rec && rec['success'] === false) return false;
    return true;
}

async function handleDeployAction(
    ctx: ToolContext,
    args: Record<string, unknown>,
    toolName: 'project_deploy' | 'project_redeploy' | 'project_pull',
    actionQuery: 'up' | 'redeploy' | 'pull',
): Promise<ToolExecutionResult> {
    const { id: envId, seg: envSeg } = await envSegment(ctx, args);
    const projectId = String(args['projectId']);
    const projectSeg = encodePathSegment(projectId);

    if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

    const body: Record<string, unknown> = {};
    if (toolName !== 'project_pull') {
        if (typeof args['forceRecreate'] === 'boolean') {
            body['forceRecreate'] = args['forceRecreate'];
        }
        if (typeof args['removeOrphans'] === 'boolean') {
            body['removeOrphans'] = args['removeOrphans'];
        }
        if (typeof args['pullPolicy'] === 'string') {
            body['pullPolicy'] = args['pullPolicy'];
        }
    }

    let response: Response;
    try {
        const res = await ctx.client.requestStream(
            `/agents/${envSeg}/projects/${projectSeg}/deploy`,
            {
                query: { action: actionQuery },
                body: Object.keys(body).length > 0 ? body : undefined,
                operationId: 'deploy-project',
                timeoutMs: ctx.config.deployTimeoutSeconds * 1000,
            },
        );
        response = res.response;
    } catch (error) {
        return mapMutationError(error, {
            action: toolName,
            resourceId: projectId,
            environment: envId,
        });
    }

    const streamOutcome = await readJsonStream(response.body, {
        maxLineBytes: ctx.config.streamLineMaxBytes,
        timeoutMs: ctx.config.deployTimeoutSeconds * 1000,
    });

    const progressField = ctx.config.deployProgressEnabled
        ? { progressEvents: streamOutcome.progressEvents }
        : {};

    if (streamOutcome.result === 'failed') {
        return {
            outcome: 'error',
            isError: true,
            status: response.status,
            environment: envId,
            activityId: streamOutcome.activityId,
            data: pickDefined({
                errorKind: 'stream',
                status: response.status,
                action: toolName,
                resourceId: projectId,
                streamOutcome: 'failed',
                activityId: streamOutcome.activityId,
                ...progressField,
            }),
        };
    }

    if (streamOutcome.result === 'unknown') {
        return {
            outcome: 'write-outcome-unknown',
            isError: true,
            status: response.status,
            environment: envId,
            activityId: streamOutcome.activityId,
            warnings: ['write-outcome-unknown'],
            data: pickDefined({
                errorKind: 'stream',
                status: response.status,
                action: toolName,
                resourceId: projectId,
                streamOutcome: 'unknown',
                activityId: streamOutcome.activityId,
                ...progressField,
            }),
        };
    }

    // Stream confirmed success -> read back runtime without retrying the write on read-back failure.
    try {
        const runtimeRaw = await ctx.client.request(
            'GET',
            `/agents/${envSeg}/projects/${projectSeg}/runtime`,
            { operationId: 'get-project-runtime' },
        );
        const observedState = extractProjectObservedState(runtimeRaw);
        return {
            outcome: 'success',
            isError: false,
            status: response.status,
            environment: envId,
            activityId: streamOutcome.activityId,
            data: pickDefined({
                resourceId: projectId,
                action: toolName,
                confirmed: true,
                observedState,
                streamOutcome: 'success',
                activityId: streamOutcome.activityId,
                ...progressField,
            }),
        };
    } catch {
        return {
            outcome: 'confirmed-state-unknown',
            isError: false,
            status: response.status,
            environment: envId,
            activityId: streamOutcome.activityId,
            warnings: ['state-unknown'],
            data: pickDefined({
                resourceId: projectId,
                action: toolName,
                confirmed: true,
                streamOutcome: 'success',
                activityId: streamOutcome.activityId,
                ...progressField,
            }),
        };
    }
}

async function handleContainerAction(
    ctx: ToolContext,
    args: Record<string, unknown>,
    toolName: 'container_start' | 'container_stop' | 'container_restart',
    actionQuery: 'start' | 'stop' | 'restart',
): Promise<ToolExecutionResult> {
    const { id: envId, seg: envSeg } = await envSegment(ctx, args);
    const containerId = String(args['containerId']);
    const containerSeg = encodePathSegment(containerId);

    if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

    let ackRaw: unknown;
    try {
        ackRaw = await ctx.client.request('POST', `/agents/${envSeg}/containers/${containerSeg}`, {
            query: { action: actionQuery },
            operationId: 'container-action',
        });
    } catch (error) {
        return mapMutationError(error, {
            action: toolName,
            resourceId: containerId,
            environment: envId,
        });
    }

    if (!isUsableAck(ackRaw)) {
        return {
            outcome: 'write-outcome-unknown',
            isError: true,
            status: 200,
            environment: envId,
            warnings: ['write-outcome-unknown'],
            data: {
                errorKind: 'invalid-response',
                status: 200,
                action: toolName,
                resourceId: containerId,
            },
        };
    }

    const activityId = extractActivityId(ackRaw);
    try {
        const readBack = await ctx.client.request(
            'GET',
            `/agents/${envSeg}/containers/${containerSeg}`,
            { operationId: 'get-container' },
        );
        const observedState = extractContainerObservedState(readBack);
        return {
            outcome: 'success',
            isError: false,
            status: 200,
            environment: envId,
            activityId,
            data: pickDefined({
                resourceId: containerId,
                action: toolName,
                confirmed: true,
                activityId,
                observedState,
            }),
        };
    } catch {
        return {
            outcome: 'confirmed-state-unknown',
            isError: false,
            status: 200,
            environment: envId,
            activityId,
            warnings: ['state-unknown'],
            data: pickDefined({
                resourceId: containerId,
                action: toolName,
                confirmed: true,
                activityId,
            }),
        };
    }
}

export const WRITE_HANDLERS: Record<string, ToolHandler> = {
    async project_create(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        const projectPayload: Record<string, unknown> = {
            name: String(args['name']),
            composeContent: String(args['composeContent']),
        };
        if (typeof args['envContent'] === 'string') {
            projectPayload['envContent'] = args['envContent'];
        }
        if (Array.isArray(args['tags'])) {
            projectPayload['tags'] = args['tags'];
        }

        // Arcane reads `project` and `manifest` as plain multipart form values
        // (form.Value), so they must be sent as string fields. A Blob would be
        // encoded as a file upload (filename="blob") and rejected with
        // 400 "exactly one project part is required".
        const formData = new FormData();
        formData.set('project', JSON.stringify(projectPayload));
        formData.set('manifest', JSON.stringify({ fileChanges: [] }));

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.requestMultipart(`/agents/${envSeg}/projects`, formData, {
                operationId: 'create-project',
            });
        } catch (error) {
            return mapMutationError(error, { action: 'project_create', environment: envId });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: ['write-outcome-unknown'],
                data: { errorKind: 'invalid-response', status: 200, action: 'project_create' },
            };
        }

        const unwrapped = asRecordOrNull(unwrapEnvelope(ackRaw, 'create-project'));
        const resourceId = unwrapped !== null ? optStr(unwrapped, 'id') : undefined;
        const name =
            (unwrapped !== null ? optStr(unwrapped, 'name') : undefined) ?? String(args['name']);
        const activityId = extractActivityId(ackRaw);

        if (resourceId === undefined) {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    action: 'project_create',
                    confirmed: true,
                    activityId,
                    name,
                }),
            };
        }

        try {
            const readBack = await ctx.client.request(
                'GET',
                `/agents/${envSeg}/projects/${encodePathSegment(resourceId)}`,
                { operationId: 'get-project' },
            );
            const observedState = extractProjectObservedState(readBack);
            return {
                outcome: 'success',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                data: pickDefined({
                    resourceId,
                    action: 'project_create',
                    confirmed: true,
                    activityId,
                    name,
                    observedState,
                }),
            };
        } catch {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    resourceId,
                    action: 'project_create',
                    confirmed: true,
                    activityId,
                    name,
                }),
            };
        }
    },

    async project_update(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        const projectId = String(args['projectId']);
        const projectSeg = encodePathSegment(projectId);

        // Preflight fetch compose hash for optimistic concurrency
        const composeRaw = await ctx.client.request(
            'GET',
            `/agents/${envSeg}/projects/${projectSeg}/compose`,
            { operationId: 'get-project-compose' },
        );
        const composeRec = asRecordOrNull(unwrapEnvelope(composeRaw, 'get-project-compose'));
        const expectedComposeHash =
            composeRec !== null
                ? (optStr(composeRec, 'composeHash') ?? optStr(composeRec, 'hash'))
                : undefined;
        if (expectedComposeHash === undefined || expectedComposeHash.length === 0) {
            throw new ArcaneError('invalid-response', { operationId: 'get-project-compose' });
        }

        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        const body: Record<string, unknown> = {};
        if (expectedComposeHash !== undefined) {
            body['expectedComposeHash'] = expectedComposeHash;
        }
        if (typeof args['composeContent'] === 'string') {
            body['composeContent'] = args['composeContent'];
        }
        if (typeof args['envContent'] === 'string') {
            body['envContent'] = args['envContent'];
        }

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.request('PATCH', `/agents/${envSeg}/projects/${projectSeg}`, {
                body,
                operationId: 'update-project',
            });
        } catch (error) {
            return mapMutationError(error, {
                action: 'project_update',
                resourceId: projectId,
                environment: envId,
            });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: ['write-outcome-unknown'],
                data: {
                    errorKind: 'invalid-response',
                    status: 200,
                    action: 'project_update',
                    resourceId: projectId,
                },
            };
        }

        const activityId = extractActivityId(ackRaw);
        try {
            const readBack = await ctx.client.request(
                'GET',
                `/agents/${envSeg}/projects/${projectSeg}`,
                { operationId: 'get-project' },
            );
            const observedState = extractProjectObservedState(readBack);
            return {
                outcome: 'success',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_update',
                    confirmed: true,
                    activityId,
                    observedState,
                }),
            };
        } catch {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_update',
                    confirmed: true,
                    activityId,
                }),
            };
        }
    },

    async project_deploy(ctx, args) {
        return handleDeployAction(ctx, args, 'project_deploy', 'up');
    },

    async project_redeploy(ctx, args) {
        return handleDeployAction(ctx, args, 'project_redeploy', 'redeploy');
    },

    async project_pull(ctx, args) {
        return handleDeployAction(ctx, args, 'project_pull', 'pull');
    },

    async project_down(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        const projectId = String(args['projectId']);
        const projectSeg = encodePathSegment(projectId);

        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.request('POST', `/agents/${envSeg}/projects/${projectSeg}`, {
                query: { action: 'down' },
                operationId: 'project-action',
            });
        } catch (error) {
            return mapMutationError(error, {
                action: 'project_down',
                resourceId: projectId,
                environment: envId,
            });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: ['write-outcome-unknown'],
                data: {
                    errorKind: 'invalid-response',
                    status: 200,
                    action: 'project_down',
                    resourceId: projectId,
                },
            };
        }

        const activityId = extractActivityId(ackRaw);
        try {
            const readBack = await ctx.client.request(
                'GET',
                `/agents/${envSeg}/projects/${projectSeg}/runtime`,
                { operationId: 'get-project-runtime' },
            );
            const observedState = extractProjectObservedState(readBack);
            return {
                outcome: 'success',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_down',
                    confirmed: true,
                    activityId,
                    observedState,
                }),
            };
        } catch {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_down',
                    confirmed: true,
                    activityId,
                }),
            };
        }
    },

    async project_restart(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        const projectId = String(args['projectId']);
        const projectSeg = encodePathSegment(projectId);

        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        const query: RequestQuery = { action: 'restart' };
        if (Array.isArray(args['services'])) {
            const services = args['services'].filter((s): s is string => typeof s === 'string');
            if (services.length > 0) query['services'] = services;
        }

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.request('POST', `/agents/${envSeg}/projects/${projectSeg}`, {
                query,
                operationId: 'project-action',
            });
        } catch (error) {
            return mapMutationError(error, {
                action: 'project_restart',
                resourceId: projectId,
                environment: envId,
            });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: ['write-outcome-unknown'],
                data: {
                    errorKind: 'invalid-response',
                    status: 200,
                    action: 'project_restart',
                    resourceId: projectId,
                },
            };
        }

        const activityId = extractActivityId(ackRaw);
        try {
            const readBack = await ctx.client.request(
                'GET',
                `/agents/${envSeg}/projects/${projectSeg}/runtime`,
                { operationId: 'get-project-runtime' },
            );
            const observedState = extractProjectObservedState(readBack);
            return {
                outcome: 'success',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_restart',
                    confirmed: true,
                    activityId,
                    observedState,
                }),
            };
        } catch {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_restart',
                    confirmed: true,
                    activityId,
                }),
            };
        }
    },

    async project_destroy(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        const projectId = String(args['projectId']);
        const projectSeg = encodePathSegment(projectId);
        const effectiveFlags = {
            removeFiles: typeof args['removeFiles'] === 'boolean' ? args['removeFiles'] : false,
            removeVolumes:
                typeof args['removeVolumes'] === 'boolean' ? args['removeVolumes'] : false,
        };

        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.request(
                'DELETE',
                `/agents/${envSeg}/projects/${projectSeg}`,
                {
                    body: effectiveFlags,
                    operationId: 'destroy-project',
                },
            );
        } catch (error) {
            return mapMutationError(error, {
                action: 'project_destroy',
                resourceId: projectId,
                environment: envId,
            });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: ['write-outcome-unknown'],
                data: {
                    errorKind: 'invalid-response',
                    status: 200,
                    action: 'project_destroy',
                    resourceId: projectId,
                },
            };
        }

        const activityId = extractActivityId(ackRaw);
        try {
            await ctx.client.request('GET', `/agents/${envSeg}/projects/${projectSeg}`, {
                operationId: 'get-project',
            });
            // Still visible after confirmed deletion
            return {
                outcome: 'still-visible',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['still-visible'],
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_destroy',
                    confirmed: true,
                    activityId,
                    effectiveFlags,
                    deletionReadBack: 'still-visible',
                }),
            };
        } catch (error) {
            if (error instanceof ArcaneError && error.kind === 'http' && error.status === 404) {
                return {
                    outcome: 'success',
                    isError: false,
                    status: 200,
                    environment: envId,
                    activityId,
                    data: pickDefined({
                        resourceId: projectId,
                        action: 'project_destroy',
                        confirmed: true,
                        activityId,
                        effectiveFlags,
                        deletionReadBack: 'not-found',
                    }),
                };
            }
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    resourceId: projectId,
                    action: 'project_destroy',
                    confirmed: true,
                    activityId,
                    effectiveFlags,
                    deletionReadBack: 'unknown',
                }),
            };
        }
    },

    async container_start(ctx, args) {
        return handleContainerAction(ctx, args, 'container_start', 'start');
    },

    async container_stop(ctx, args) {
        return handleContainerAction(ctx, args, 'container_stop', 'stop');
    },

    async container_restart(ctx, args) {
        return handleContainerAction(ctx, args, 'container_restart', 'restart');
    },

    async container_redeploy(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        const containerId = String(args['containerId']);
        const containerSeg = encodePathSegment(containerId);

        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.request(
                'POST',
                `/agents/${envSeg}/containers/${containerSeg}/redeploy`,
                { operationId: 'redeploy-container' },
            );
        } catch (error) {
            return mapMutationError(error, {
                action: 'container_redeploy',
                resourceId: containerId,
                environment: envId,
            });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: ['write-outcome-unknown'],
                data: {
                    errorKind: 'invalid-response',
                    status: 200,
                    action: 'container_redeploy',
                    resourceId: containerId,
                },
            };
        }

        const activityId = extractActivityId(ackRaw);
        try {
            const readBack = await ctx.client.request(
                'GET',
                `/agents/${envSeg}/containers/${containerSeg}`,
                { operationId: 'get-container' },
            );
            const observedState = extractContainerObservedState(readBack);
            return {
                outcome: 'success',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                data: pickDefined({
                    resourceId: containerId,
                    action: 'container_redeploy',
                    confirmed: true,
                    activityId,
                    observedState,
                }),
            };
        } catch {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    resourceId: containerId,
                    action: 'container_redeploy',
                    confirmed: true,
                    activityId,
                }),
            };
        }
    },

    async container_create(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        const body: Record<string, unknown> = {
            name: String(args['name']),
            image: String(args['image']),
        };
        for (const field of ['command', 'env', 'ports', 'labels', 'restartPolicy'] as const) {
            if (args[field] !== undefined) body[field] = args[field];
        }

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.request('POST', `/agents/${envSeg}/containers`, {
                body,
                operationId: 'create-container',
            });
        } catch (error) {
            return mapMutationError(error, { action: 'container_create', environment: envId });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: ['write-outcome-unknown'],
                data: { errorKind: 'invalid-response', status: 200, action: 'container_create' },
            };
        }

        const unwrapped = asRecordOrNull(unwrapEnvelope(ackRaw, 'create-container'));
        const resourceId = unwrapped !== null ? optStr(unwrapped, 'id') : undefined;
        const name =
            (unwrapped !== null ? optStr(unwrapped, 'name') : undefined) ?? String(args['name']);

        if (resourceId === undefined) {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    action: 'container_create',
                    confirmed: true,
                    name,
                }),
            };
        }

        try {
            const readBack = await ctx.client.request(
                'GET',
                `/agents/${envSeg}/containers/${encodePathSegment(resourceId)}`,
                { operationId: 'get-container' },
            );
            const observedState = extractContainerObservedState(readBack);
            return {
                outcome: 'success',
                isError: false,
                status: 200,
                environment: envId,
                data: pickDefined({
                    resourceId,
                    action: 'container_create',
                    confirmed: true,
                    name,
                    observedState,
                }),
            };
        } catch {
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                warnings: ['state-unknown'],
                data: pickDefined({
                    resourceId,
                    action: 'container_create',
                    confirmed: true,
                    name,
                }),
            };
        }
    },

    async container_delete(ctx, args) {
        const { id: envId, seg: envSeg } = await envSegment(ctx, args);
        const containerId = String(args['containerId']);
        const containerSeg = encodePathSegment(containerId);
        const effectiveFlags = {
            force: typeof args['force'] === 'boolean' ? args['force'] : false,
            volumes: typeof args['volumes'] === 'boolean' ? args['volumes'] : false,
        };

        // Preflight ownership check via get-container
        const ownershipWarnings: WarningCode[] = [];
        try {
            const inspectRaw = await ctx.client.request(
                'GET',
                `/agents/${envSeg}/containers/${containerSeg}`,
                { operationId: 'get-container' },
            );
            const rec = asRecordOrNull(unwrapEnvelope(inspectRaw, 'get-container'));
            const labels =
                rec !== null
                    ? (asRecordOrNull(rec['labels']) ?? asRecordOrNull(rec['Labels']))
                    : null;
            const configObj =
                rec !== null
                    ? (asRecordOrNull(rec['config']) ?? asRecordOrNull(rec['Config']))
                    : null;
            const configLabels =
                configObj !== null
                    ? (asRecordOrNull(configObj['labels']) ?? asRecordOrNull(configObj['Labels']))
                    : null;
            const composeInfo = rec !== null ? asRecordOrNull(rec['composeInfo']) : null;
            const isProjectManaged =
                (labels !== null &&
                    typeof labels['com.docker.compose.project'] === 'string' &&
                    labels['com.docker.compose.project'].length > 0) ||
                (configLabels !== null &&
                    typeof configLabels['com.docker.compose.project'] === 'string' &&
                    configLabels['com.docker.compose.project'].length > 0) ||
                (composeInfo !== null &&
                    ((typeof composeInfo['projectName'] === 'string' &&
                        composeInfo['projectName'].length > 0) ||
                        (typeof composeInfo['projectId'] === 'string' &&
                            composeInfo['projectId'].length > 0))) ||
                (rec !== null &&
                    ((typeof rec['projectId'] === 'string' && rec['projectId'].length > 0) ||
                        (typeof rec['projectName'] === 'string' && rec['projectName'].length > 0)));
            const hasOwnershipEvidence =
                composeInfo !== null ||
                labels !== null ||
                configLabels !== null ||
                (rec !== null && ('projectId' in rec || 'projectName' in rec));
            if (isProjectManaged) {
                ownershipWarnings.push('project-managed');
            } else if (!hasOwnershipEvidence) {
                ownershipWarnings.push('ownership-unknown');
            }
        } catch (error) {
            if (
                error instanceof ArcaneError &&
                error.kind === 'http' &&
                (error.status === 401 || error.status === 403)
            ) {
                throw error;
            }
            ownershipWarnings.push('ownership-unknown');
        }

        if (!(await ctx.preflightMutation())) return auditPreflightError(envId);

        let ackRaw: unknown;
        try {
            ackRaw = await ctx.client.request(
                'DELETE',
                `/agents/${envSeg}/containers/${containerSeg}`,
                {
                    query: {
                        force: effectiveFlags.force,
                        volumes: effectiveFlags.volumes,
                    },
                    operationId: 'delete-container',
                },
            );
        } catch (error) {
            return mapMutationError(error, {
                action: 'container_delete',
                resourceId: containerId,
                environment: envId,
                warnings: ownershipWarnings,
            });
        }

        if (!isUsableAck(ackRaw)) {
            return {
                outcome: 'write-outcome-unknown',
                isError: true,
                status: 200,
                environment: envId,
                warnings: [...ownershipWarnings, 'write-outcome-unknown'],
                data: {
                    errorKind: 'invalid-response',
                    status: 200,
                    action: 'container_delete',
                    resourceId: containerId,
                },
            };
        }

        const activityId = extractActivityId(ackRaw);
        try {
            await ctx.client.request('GET', `/agents/${envSeg}/containers/${containerSeg}`, {
                operationId: 'get-container',
            });
            return {
                outcome: 'still-visible',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: [...ownershipWarnings, 'still-visible'],
                data: pickDefined({
                    resourceId: containerId,
                    action: 'container_delete',
                    confirmed: true,
                    activityId,
                    effectiveFlags,
                    deletionReadBack: 'still-visible',
                }),
            };
        } catch (error) {
            if (error instanceof ArcaneError && error.kind === 'http' && error.status === 404) {
                return {
                    outcome: 'success',
                    isError: false,
                    status: 200,
                    environment: envId,
                    activityId,
                    warnings: ownershipWarnings,
                    data: pickDefined({
                        resourceId: containerId,
                        action: 'container_delete',
                        confirmed: true,
                        activityId,
                        effectiveFlags,
                        deletionReadBack: 'not-found',
                    }),
                };
            }
            return {
                outcome: 'confirmed-state-unknown',
                isError: false,
                status: 200,
                environment: envId,
                activityId,
                warnings: [...ownershipWarnings, 'state-unknown'],
                data: pickDefined({
                    resourceId: containerId,
                    action: 'container_delete',
                    confirmed: true,
                    activityId,
                    effectiveFlags,
                    deletionReadBack: 'unknown',
                }),
            };
        }
    },
};

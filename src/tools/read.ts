/**
 * All 28 read tool handlers (tasks T022-T026).
 *
 * Each handler returns a logical `ToolExecutionResult` (outcome, data,
 * warnings, environment, status). Redaction, bounded selection, rendering and
 * auditing are applied uniformly by the tool execution pipeline in `src/tools/index.ts`.
 */
import { ArcaneClient, unwrapEnvelope, unwrapList, type RequestQuery } from '../arcane/client.js';
import { resolveEnvironment } from '../arcane/environment.js';
import { ArcaneError } from '../arcane/errors.js';
import { encodePathSegment } from '../arcane/paths.js';
import type { ServerConfig } from '../config.js';
import type { ResultOutcome, WarningCode } from '../result/canonical.js';
import { parseDotenv, redactUnstructured } from '../security/redact.js';

export interface ToolContext {
    client: ArcaneClient;
    config: ServerConfig;
    pinnedVersion: string;
    knownSecrets: string[];
    preflightMutation: () => Promise<boolean>;
}

export interface ToolExecutionResult {
    outcome: ResultOutcome;
    data: Record<string, unknown>;
    warnings?: WarningCode[];
    environment?: string;
    status?: number;
    activityId?: string;
    isError?: boolean;
}

function asRecord(value: unknown, operationId: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new ArcaneError('invalid-response', { operationId });
    }
    return value as Record<string, unknown>;
}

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
    if (v === undefined || v === null) return undefined;
    if (typeof v === 'number') {
        if (!Number.isSafeInteger(v) || v < 0) {
            throw new ArcaneError('invalid-response');
        }
        return v;
    }
    return undefined;
}

function sanitizeApiUrl(rawUrl: string | undefined): string | undefined {
    if (rawUrl === undefined) return undefined;
    let parsed: URL;
    try {
        parsed = new URL(rawUrl);
    } catch {
        throw new ArcaneError('invalid-response', { operationId: 'getEnvironment' });
    }
    if (
        (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
        parsed.hostname.length === 0
    ) {
        throw new ArcaneError('invalid-response', { operationId: 'getEnvironment' });
    }
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
}

function optStrArray(obj: Record<string, unknown>, key: string): string[] | undefined {
    const v = obj[key];
    if (!Array.isArray(v)) return undefined;
    return v.filter((item): item is string => typeof item === 'string');
}

function pickDefined(obj: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
        if (v !== undefined) out[k] = v;
    }
    return out;
}

function totalFromPagination(totalItems: number | undefined): number | null {
    if (totalItems === undefined || totalItems < 0 || !Number.isSafeInteger(totalItems)) {
        return null;
    }
    return totalItems;
}

function buildListQuery(
    args: Record<string, unknown>,
    keys: readonly string[],
    config: ServerConfig,
    defaultLimit = 20,
): RequestQuery {
    const query: RequestQuery = {};
    for (const key of keys) {
        const value = args[key];
        if (value === undefined || value === null) continue;
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
            query[key] = value;
        } else if (Array.isArray(value)) {
            const strings = value.filter((item): item is string => typeof item === 'string');
            if (strings.length > 0) query[key] = strings;
        }
    }
    // If limit was omitted and config.listMaxLimit is below the Arcane default, clamp by sending it.
    if (query['limit'] === undefined && config.listMaxLimit < defaultLimit) {
        query['limit'] = config.listMaxLimit;
    }
    return query;
}

async function envSegment(
    ctx: ToolContext,
    args: Record<string, unknown>,
): Promise<{ id: string; seg: string }> {
    const selector = typeof args['environment'] === 'string' ? args['environment'] : undefined;
    const env = await resolveEnvironment(ctx.client, selector, ctx.config.defaultEnvironment);
    return { id: env.id, seg: encodePathSegment(env.id) };
}

function normalizeVersion(v: string): string {
    return v.trim().replace(/^v/i, '');
}

export type ToolHandler = (
    ctx: ToolContext,
    args: Record<string, unknown>,
) => Promise<ToolExecutionResult>;

export const READ_HANDLERS: Record<string, ToolHandler> = {
    async environment_list(ctx, args) {
        const query = buildListQuery(
            args,
            ['search', 'sort', 'order', 'type', 'start', 'limit'],
            ctx.config,
        );
        const raw = await ctx.client.request('GET', '/agents', {
            query,
            operationId: 'listEnvironments',
        });
        const { items, pagination } = unwrapList(raw, 'listEnvironments');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                name: optStr(item, 'name'),
                status: optStr(item, 'status'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async environment_get(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const raw = await ctx.client.request('GET', `/agents/${seg}`, {
            operationId: 'getEnvironment',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'getEnvironment'), 'getEnvironment');
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                name: optStr(rec, 'name'),
                status: optStr(rec, 'status'),
                apiUrl: sanitizeApiUrl(optStr(rec, 'apiUrl')),
            }),
        };
    },

    async version_get(ctx, args) {
        const rawServer = await ctx.client.request('GET', '/version', {
            operationId: 'getVersion',
        });
        const serverRec = asRecord(unwrapEnvelope(rawServer, 'getVersion'), 'getVersion');
        const serverVersion = optStr(serverRec, 'currentVersion') ?? optStr(serverRec, 'version');
        const warnings: WarningCode[] = [];
        const pinNorm = normalizeVersion(ctx.pinnedVersion);
        if (serverVersion !== undefined && normalizeVersion(serverVersion) !== pinNorm) {
            warnings.push('version-mismatch');
        }

        let environmentVersion: string | undefined;
        let envId: string | undefined;
        const envSelector =
            typeof args['environment'] === 'string'
                ? args['environment']
                : ctx.config.defaultEnvironment;
        if (envSelector !== undefined) {
            const env = await envSegment(ctx, { environment: envSelector });
            envId = env.id;
            const rawEnv = await ctx.client.request('GET', `/agents/${env.seg}/version`, {
                operationId: 'getEnvironmentVersion',
            });
            const envRec = asRecord(
                unwrapEnvelope(rawEnv, 'getEnvironmentVersion'),
                'getEnvironmentVersion',
            );
            environmentVersion = optStr(envRec, 'currentVersion') ?? optStr(envRec, 'version');
            if (
                environmentVersion !== undefined &&
                normalizeVersion(environmentVersion) !== pinNorm &&
                !warnings.includes('version-mismatch')
            ) {
                warnings.push('version-mismatch');
            }
        }

        return {
            outcome: 'success',
            status: 200,
            environment: envId,
            warnings,
            data: pickDefined({
                serverVersion,
                environmentVersion,
                pinnedVersion: pinNorm,
            }),
        };
    },

    async container_list(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(
            args,
            [
                'search',
                'sort',
                'order',
                'groupBy',
                'updates',
                'standalone',
                'label',
                'status',
                'start',
                'limit',
                'includeInternal',
                'includeHidden',
            ],
            ctx.config,
        );
        const raw = await ctx.client.request('GET', `/agents/${seg}/containers`, {
            query,
            operationId: 'list-containers',
        });
        const { items, pagination } = unwrapList(raw, 'list-containers');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                names: optStrArray(item, 'names'),
                image: optStr(item, 'image'),
                state: optStr(item, 'state'),
                status: optStr(item, 'status'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async container_get(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const containerSeg = encodePathSegment(String(args['containerId']));
        const raw = await ctx.client.request('GET', `/agents/${seg}/containers/${containerSeg}`, {
            operationId: 'get-container',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-container'), 'get-container');
        let stateObj: Record<string, unknown> | undefined;
        if (
            typeof rec['state'] === 'object' &&
            rec['state'] !== null &&
            !Array.isArray(rec['state'])
        ) {
            const s = rec['state'] as Record<string, unknown>;
            stateObj = pickDefined({
                running: optBool(s, 'running'),
                status: optStr(s, 'status'),
            });
        }
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                name: optStr(rec, 'name'),
                image: optStr(rec, 'image'),
                state: stateObj,
            }),
        };
    },

    async container_counts(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(args, ['includeInternal', 'includeHidden'], ctx.config);
        const raw = await ctx.client.request('GET', `/agents/${seg}/containers/counts`, {
            query,
            operationId: 'container-status-counts',
        });
        const rec = asRecord(
            unwrapEnvelope(raw, 'container-status-counts'),
            'container-status-counts',
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                totalContainers: optInt(rec, 'totalContainers'),
                runningContainers: optInt(rec, 'runningContainers'),
                stoppedContainers: optInt(rec, 'stoppedContainers'),
                unhealthyContainers: optInt(rec, 'unhealthyContainers'),
                updatesAvailable: optInt(rec, 'updatesAvailable'),
            }),
        };
    },

    async container_processes(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const containerSeg = encodePathSegment(String(args['containerId']));
        const raw = await ctx.client.request(
            'GET',
            `/agents/${seg}/containers/${containerSeg}/processes`,
            { operationId: 'get-container-processes' },
        );
        const rec = asRecord(
            unwrapEnvelope(raw, 'get-container-processes'),
            'get-container-processes',
        );
        const rawProcs = Array.isArray(rec['processes']) ? rec['processes'] : undefined;
        const rawTitles = Array.isArray(rec['titles']) ? rec['titles'] : undefined;
        // Command lines are intentionally never returned (secret-leak matrix / data-model).
        let processes: Array<Record<string, unknown>> | undefined;
        if (rawProcs !== undefined && rawTitles !== undefined) {
            const titles = rawTitles.map((t) =>
                typeof t === 'string' ? t.trim().toUpperCase() : '',
            );
            const pidIndices = titles.map((t, i) => (t === 'PID' ? i : -1)).filter((i) => i >= 0);
            const ppidIndices = titles.map((t, i) => (t === 'PPID' ? i : -1)).filter((i) => i >= 0);
            const pidIdx = pidIndices.length === 1 ? pidIndices[0] : undefined;
            const ppidIdx = ppidIndices.length === 1 ? ppidIndices[0] : undefined;
            processes = [];
            for (const row of rawProcs) {
                if (!Array.isArray(row)) {
                    throw new ArcaneError('invalid-response', {
                        operationId: 'get-container-processes',
                    });
                }
                const out: Record<string, unknown> = {};
                if (pidIdx !== undefined && row[pidIdx] !== undefined) {
                    const rawPid = String(row[pidIdx]).trim();
                    if (/^\d+$/.test(rawPid) && Number.isSafeInteger(Number(rawPid))) {
                        out['pid'] = Number(rawPid);
                    }
                }
                if (ppidIdx !== undefined && row[ppidIdx] !== undefined) {
                    const rawPpid = String(row[ppidIdx]).trim();
                    if (/^\d+$/.test(rawPpid) && Number.isSafeInteger(Number(rawPpid))) {
                        out['ppid'] = Number(rawPpid);
                    }
                }
                if (Object.keys(out).length > 0) {
                    processes.push(out);
                }
            }
        } else if (rawProcs !== undefined) {
            processes = rawProcs.map((entry) => {
                if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
                    throw new ArcaneError('invalid-response', {
                        operationId: 'get-container-processes',
                    });
                }
                const p = entry as Record<string, unknown>;
                const pidNum =
                    typeof p['pid'] === 'string' && /^\d+$/.test(p['pid'])
                        ? Number(p['pid'])
                        : optInt(p, 'pid');
                const ppidNum =
                    typeof p['ppid'] === 'string' && /^\d+$/.test(p['ppid'])
                        ? Number(p['ppid'])
                        : optInt(p, 'ppid');
                return pickDefined({
                    pid:
                        pidNum !== undefined && Number.isSafeInteger(pidNum) && pidNum >= 0
                            ? pidNum
                            : undefined,
                    ppid:
                        ppidNum !== undefined && Number.isSafeInteger(ppidNum) && ppidNum >= 0
                            ? ppidNum
                            : undefined,
                });
            });
        }
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                processCount: optInt(rec, 'processCount') ?? rawProcs?.length,
                processes,
            }),
        };
    },

    async container_logs(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const containerSeg = encodePathSegment(String(args['containerId']));
        const requestedLines =
            typeof args['lines'] === 'number' ? args['lines'] : ctx.config.logDefaultLines;
        const { status, bytes } = await ctx.client.requestRaw(
            `/agents/${seg}/containers/${containerSeg}/logs/download`,
            {
                operationId: 'download-container-logs',
                maxBytes: ctx.config.logDownloadMaxBytes,
            },
        );
        // Decode as UTF-8 replacing invalid byte sequences with U+FFFD, redact before line slicing.
        const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        const redacted = redactUnstructured(decoded, ctx.knownSecrets);
        const normalized = redacted.replaceAll('\r\n', '\n');
        const hadTrailingNewline = normalized.endsWith('\n');
        const body = hadTrailingNewline ? normalized.slice(0, -1) : normalized;
        const allLines = normalized.length === 0 ? [] : body.split('\n');
        const tailLines = allLines.slice(-requestedLines);
        const text =
            tailLines.length === 0
                ? ''
                : `${tailLines.join('\n')}${hadTrailingNewline ? '\n' : ''}`;
        return {
            outcome: 'success',
            status,
            environment: id,
            warnings: ['best-effort'],
            data: { text },
        };
    },

    async project_list(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(
            args,
            [
                'search',
                'sort',
                'order',
                'status',
                'updates',
                'archived',
                'tags',
                'label',
                'name',
                'start',
                'limit',
            ],
            ctx.config,
        );
        const raw = await ctx.client.request('GET', `/agents/${seg}/projects`, {
            query,
            operationId: 'list-projects',
        });
        const { items, pagination } = unwrapList(raw, 'list-projects');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                name: optStr(item, 'name'),
                status: optStr(item, 'status'),
                runningCount: optInt(item, 'runningCount'),
                serviceCount: optInt(item, 'serviceCount'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async project_get(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const projectSeg = encodePathSegment(String(args['projectId']));
        const raw = await ctx.client.request('GET', `/agents/${seg}/projects/${projectSeg}`, {
            operationId: 'get-project',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-project'), 'get-project');
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                name: optStr(rec, 'name'),
                status: optStr(rec, 'status'),
                runningCount: optInt(rec, 'runningCount'),
                serviceCount: optInt(rec, 'serviceCount'),
            }),
        };
    },

    async project_compose(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const projectSeg = encodePathSegment(String(args['projectId']));
        const raw = await ctx.client.request(
            'GET',
            `/agents/${seg}/projects/${projectSeg}/compose`,
            { operationId: 'get-project-compose' },
        );
        const rec = asRecord(unwrapEnvelope(raw, 'get-project-compose'), 'get-project-compose');
        const rawCompose = optStr(rec, 'composeContent');
        const warnings: WarningCode[] = ['best-effort'];

        // Always suppress .env values regardless of ARCANE_SHOW_ENV_VALUES; extract only key names.
        let envKeys: string[] | undefined;
        const envRaw = rec['envContent'];
        if (envRaw !== undefined && envRaw !== null) {
            if (typeof envRaw !== 'string') {
                throw new ArcaneError('invalid-response', { operationId: 'get-project-compose' });
            }
            const parsed = parseDotenv(envRaw);
            if (parsed.ok) {
                envKeys = parsed.entries.map((e) => e.name);
                for (const entry of parsed.entries) {
                    if (entry.value.length > 0) ctx.knownSecrets.push(entry.value);
                }
                // Also collect raw lexical values from single-line quoted assignments so escaped forms (e.g. \n) are masked too
                for (const rawLine of envRaw.replaceAll('\r\n', '\n').split('\n')) {
                    const eq = rawLine.indexOf('=');
                    if (eq <= 0) continue;
                    const rhs = rawLine.slice(eq + 1).trim();
                    if (rhs.startsWith('"') && rhs.endsWith('"') && rhs.length > 2) {
                        ctx.knownSecrets.push(rhs.slice(1, -1));
                    } else if (rhs.startsWith("'") && rhs.endsWith("'") && rhs.length > 2) {
                        ctx.knownSecrets.push(rhs.slice(1, -1));
                    }
                }
            } else {
                warnings.push('env-unparsed');
            }
        }

        const composeContent =
            rawCompose !== undefined ? redactUnstructured(rawCompose, ctx.knownSecrets) : undefined;

        return {
            outcome: 'success',
            status: 200,
            environment: id,
            warnings,
            data: pickDefined({
                composeContent,
                envKeys,
            }),
        };
    },

    async project_runtime(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const projectSeg = encodePathSegment(String(args['projectId']));
        const raw = await ctx.client.request(
            'GET',
            `/agents/${seg}/projects/${projectSeg}/runtime`,
            { operationId: 'get-project-runtime' },
        );
        const rec = asRecord(unwrapEnvelope(raw, 'get-project-runtime'), 'get-project-runtime');
        const rawServices = Array.isArray(rec['runtimeServices'])
            ? rec['runtimeServices']
            : undefined;
        const runtimeServices = rawServices?.map((entry) => {
            if (typeof entry !== 'object' || entry === null) return {};
            const s = entry as Record<string, unknown>;
            return pickDefined({
                image: optStr(s, 'image'),
                name: optStr(s, 'name'),
                status: optStr(s, 'status'),
            });
        });
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                name: optStr(rec, 'name'),
                status: optStr(rec, 'status'),
                runningCount: optInt(rec, 'runningCount'),
                serviceCount: optInt(rec, 'serviceCount'),
                runtimeServices,
            }),
        };
    },

    async project_counts(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const raw = await ctx.client.request('GET', `/agents/${seg}/projects/counts`, {
            operationId: 'get-project-status-counts',
        });
        const rec = asRecord(
            unwrapEnvelope(raw, 'get-project-status-counts'),
            'get-project-status-counts',
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                totalProjects: optInt(rec, 'totalProjects'),
                runningProjects: optInt(rec, 'runningProjects'),
                stoppedProjects: optInt(rec, 'stoppedProjects'),
                archivedProjects: optInt(rec, 'archivedProjects'),
                updatesAvailable: optInt(rec, 'updatesAvailable'),
            }),
        };
    },

    async project_updates(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const projectSeg = encodePathSegment(String(args['projectId']));
        const raw = await ctx.client.request(
            'GET',
            `/agents/${seg}/projects/${projectSeg}/updates`,
            { operationId: 'get-project-updates' },
        );
        const rec = asRecord(unwrapEnvelope(raw, 'get-project-updates'), 'get-project-updates');
        let updateInfo: Record<string, unknown> | undefined;
        if (
            typeof rec['updateInfo'] === 'object' &&
            rec['updateInfo'] !== null &&
            !Array.isArray(rec['updateInfo'])
        ) {
            const u = rec['updateInfo'] as Record<string, unknown>;
            updateInfo = pickDefined({
                status: optStr(u, 'status'),
                imageCount: optInt(u, 'imageCount'),
                checkedImageCount: optInt(u, 'checkedImageCount'),
                imagesWithUpdates: optInt(u, 'imagesWithUpdates'),
                imagesNotPulled: optInt(u, 'imagesNotPulled'),
                errorCount: optInt(u, 'errorCount'),
                hasUpdate: optBool(u, 'hasUpdate'),
            });
        }
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                name: optStr(rec, 'name'),
                updateInfo,
            }),
        };
    },

    async image_list(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(
            args,
            ['search', 'sort', 'order', 'inUse', 'updates', 'hardened', 'label', 'start', 'limit'],
            ctx.config,
        );
        const raw = await ctx.client.request('GET', `/agents/${seg}/images`, {
            query,
            operationId: 'list-images',
        });
        const { items, pagination } = unwrapList(raw, 'list-images');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                repo: optStr(item, 'repo'),
                tag: optStr(item, 'tag'),
                size: optInt(item, 'size'),
                inUse: optBool(item, 'inUse'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async image_get(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const imageSeg = encodePathSegment(String(args['imageId']));
        const raw = await ctx.client.request('GET', `/agents/${seg}/images/${imageSeg}`, {
            operationId: 'get-image',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-image'), 'get-image');
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                repoTags: optStrArray(rec, 'repoTags'),
                size: optInt(rec, 'size'),
                os: optStr(rec, 'os'),
                architecture: optStr(rec, 'architecture'),
            }),
        };
    },

    async image_update_summary(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const raw = await ctx.client.request('GET', `/agents/${seg}/images/updates/summary`, {
            operationId: 'get-update-summary',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-update-summary'), 'get-update-summary');
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                totalImages: optInt(rec, 'totalImages'),
                imagesWithUpdates: optInt(rec, 'imagesWithUpdates'),
                digestUpdates: optInt(rec, 'digestUpdates'),
                errorsCount: optInt(rec, 'errorsCount'),
            }),
        };
    },

    async volume_list(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(
            args,
            ['search', 'sort', 'order', 'inUse', 'label', 'start', 'limit', 'includeInternal'],
            ctx.config,
        );
        const raw = await ctx.client.request('GET', `/agents/${seg}/volumes`, {
            query,
            operationId: 'list-volumes',
        });
        const { items, pagination } = unwrapList(raw, 'list-volumes');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                name: optStr(item, 'name'),
                driver: optStr(item, 'driver'),
                size: optInt(item, 'size'),
                inUse: optBool(item, 'inUse'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async volume_get(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const volumeSeg = encodePathSegment(String(args['volumeName']));
        const raw = await ctx.client.request('GET', `/agents/${seg}/volumes/${volumeSeg}`, {
            operationId: 'get-volume',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-volume'), 'get-volume');
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                name: optStr(rec, 'name'),
                driver: optStr(rec, 'driver'),
                mountpoint: optStr(rec, 'mountpoint'),
                size: optInt(rec, 'size'),
                inUse: optBool(rec, 'inUse'),
            }),
        };
    },

    async volume_usage(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const volumeSeg = encodePathSegment(String(args['volumeName']));
        const raw = await ctx.client.request('GET', `/agents/${seg}/volumes/${volumeSeg}/usage`, {
            operationId: 'get-volume-usage',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-volume-usage'), 'get-volume-usage');
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                inUse: optBool(rec, 'inUse'),
                containers: optStrArray(rec, 'containers'),
            }),
        };
    },

    async network_list(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(
            args,
            ['search', 'sort', 'order', 'inUse', 'label', 'start', 'limit'],
            ctx.config,
        );
        const raw = await ctx.client.request('GET', `/agents/${seg}/networks`, {
            query,
            operationId: 'list-networks',
        });
        const { items, pagination } = unwrapList(raw, 'list-networks');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                name: optStr(item, 'name'),
                driver: optStr(item, 'driver'),
                scope: optStr(item, 'scope'),
                inUse: optBool(item, 'inUse'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async network_get(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const networkSeg = encodePathSegment(String(args['networkId']));
        const query = buildListQuery(args, ['sort', 'order'], ctx.config);
        const raw = await ctx.client.request('GET', `/agents/${seg}/networks/${networkSeg}`, {
            query,
            operationId: 'get-network',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-network'), 'get-network');
        const rawList = Array.isArray(rec['containersList']) ? rec['containersList'] : undefined;
        const containersList = rawList?.map((entry) => {
            if (typeof entry !== 'object' || entry === null) return {};
            const c = entry as Record<string, unknown>;
            return pickDefined({
                endpointId: optStr(c, 'endpointId'),
                id: optStr(c, 'id'),
                ipv4Address: optStr(c, 'ipv4Address'),
                ipv6Address: optStr(c, 'ipv6Address'),
                macAddress: optStr(c, 'macAddress'),
                name: optStr(c, 'name'),
            });
        });
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(rec, 'id'),
                name: optStr(rec, 'name'),
                driver: optStr(rec, 'driver'),
                scope: optStr(rec, 'scope'),
                containersList,
            }),
        };
    },

    async system_docker_info(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const raw = await ctx.client.request('GET', `/agents/${seg}/system/docker/info`, {
            operationId: 'get-docker-info',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-docker-info'), 'get-docker-info');
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                ServerVersion: optStr(rec, 'ServerVersion'),
                OperatingSystem: optStr(rec, 'OperatingSystem'),
                Architecture: optStr(rec, 'Architecture'),
                NCPU: optInt(rec, 'NCPU'),
                MemTotal: optInt(rec, 'MemTotal'),
            }),
        };
    },

    async system_disk_usage(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const raw = await ctx.client.request('GET', `/agents/${seg}/system/df`, {
            operationId: 'df',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'df'), 'df');
        const unusedImagesBytes = optInt(rec, 'unusedImagesBytes');
        const buildCacheBytes = optInt(rec, 'buildCacheBytes');
        const unusedVolumesBytes = optInt(rec, 'unusedVolumesBytes');
        const stoppedContainersBytes = optInt(rec, 'stoppedContainersBytes');
        if (
            unusedImagesBytes === undefined ||
            buildCacheBytes === undefined ||
            unusedVolumesBytes === undefined ||
            stoppedContainersBytes === undefined
        ) {
            throw new ArcaneError('invalid-response', { operationId: 'df' });
        }
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                unusedImagesBytes,
                buildCacheBytes,
                unusedVolumesBytes,
                stoppedContainersBytes,
            },
        };
    },

    async activity_list(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(
            args,
            [
                'search',
                'sort',
                'order',
                'status',
                'type',
                'resourceType',
                'start',
                'limit',
                'includeTotal',
            ],
            ctx.config,
            50,
        );
        const raw = await ctx.client.request('GET', `/agents/${seg}/activities`, {
            query,
            operationId: 'list-activities',
        });
        const { items, pagination } = unwrapList(raw, 'list-activities');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                type: optStr(item, 'type'),
                status: optStr(item, 'status'),
                startedAt: optStr(item, 'startedAt'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async activity_get(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const activitySeg = encodePathSegment(String(args['activityId']));
        const query = buildListQuery(args, ['limit'], ctx.config);
        const raw = await ctx.client.request('GET', `/agents/${seg}/activities/${activitySeg}`, {
            query,
            operationId: 'get-activity',
        });
        const rec = asRecord(unwrapEnvelope(raw, 'get-activity'), 'get-activity');
        const activityRec =
            typeof rec['activity'] === 'object' &&
            rec['activity'] !== null &&
            !Array.isArray(rec['activity'])
                ? (rec['activity'] as Record<string, unknown>)
                : rec;
        const messages = Array.isArray(rec['messages']) ? rec['messages'] : undefined;
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                id: optStr(activityRec, 'id'),
                type: optStr(activityRec, 'type'),
                status: optStr(activityRec, 'status'),
                startedAt: optStr(activityRec, 'startedAt'),
                messageCount: optInt(rec, 'messageCount') ?? messages?.length,
            }),
        };
    },

    async event_list(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const query = buildListQuery(args, ['type', 'limit'], ctx.config);
        const raw = await ctx.client.request('GET', `/agents/${seg}/events`, {
            query,
            operationId: 'listRecentEnvironmentEvents',
        });
        const { items, pagination } = unwrapList(raw, 'listRecentEnvironmentEvents');
        const mapped = items.map((item) =>
            pickDefined({
                id: optStr(item, 'id'),
                type: optStr(item, 'type'),
                severity: optStr(item, 'severity'),
                timestamp: optStr(item, 'timestamp'),
            }),
        );
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: {
                items: mapped,
                shown: mapped.length,
                total: totalFromPagination(pagination.totalItems),
            },
        };
    },

    async vulnerability_summary(ctx, args) {
        const { id, seg } = await envSegment(ctx, args);
        const raw = await ctx.client.request('GET', `/agents/${seg}/vulnerabilities/summary`, {
            operationId: 'get-environment-vulnerability-summary',
        });
        const rec = asRecord(
            unwrapEnvelope(raw, 'get-environment-vulnerability-summary'),
            'get-environment-vulnerability-summary',
        );
        let summaryObj: Record<string, unknown> | undefined;
        if (
            typeof rec['summary'] === 'object' &&
            rec['summary'] !== null &&
            !Array.isArray(rec['summary'])
        ) {
            const s = rec['summary'] as Record<string, unknown>;
            const rawTotal = s['total'];
            const totalVal =
                rawTotal === null
                    ? null
                    : typeof rawTotal === 'number' &&
                        Number.isSafeInteger(rawTotal) &&
                        rawTotal >= 0
                      ? rawTotal
                      : undefined;
            summaryObj = pickDefined({
                critical: optInt(s, 'critical'),
                high: optInt(s, 'high'),
                medium: optInt(s, 'medium'),
                low: optInt(s, 'low'),
                unknown: optInt(s, 'unknown'),
                total: totalVal,
            });
        }
        return {
            outcome: 'success',
            status: 200,
            environment: id,
            data: pickDefined({
                totalImages: optInt(rec, 'totalImages'),
                scannedImages: optInt(rec, 'scannedImages'),
                actionableCount: optInt(rec, 'actionableCount'),
                summary: summaryObj,
            }),
        };
    },
};

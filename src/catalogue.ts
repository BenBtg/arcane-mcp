/**
 * Shared 42-tool catalogue, presets, allow/deny resolution and name budget
 * validation (tasks T012, T013, T014, T015).
 *
 * Every entry implements data-model.md ToolDef.name, ToolDef.operations,
 * ToolDef.permissions and ToolDef.annotations, aligned with contracts/tools.md
 * and the vendored Arcane v3.4.0 specification.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ServerConfig } from './config.js';

export type ToolClass = 'read' | 'write' | 'destructive';

export interface ToolAnnotations {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
}

export interface ToolOperationRef {
    operationId: string;
    fixedQuery?: Record<string, string>;
}

export interface ToolDef {
    name: string;
    title: string;
    description: string;
    group: string;
    class: ToolClass;
    operations: readonly ToolOperationRef[];
    permissions: readonly string[];
    annotations: ToolAnnotations;
    environmentScoped: boolean;
    isList?: boolean;
}

export const ANNOTATIONS_BY_CLASS: Record<ToolClass, ToolAnnotations> = {
    read: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
    },
    write: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
    },
    destructive: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
    },
};

function def(
    name: string,
    title: string,
    description: string,
    group: string,
    toolClass: ToolClass,
    operations: readonly ToolOperationRef[],
    permissions: readonly string[],
    environmentScoped = true,
    isList = false,
): ToolDef {
    return {
        name,
        title,
        description,
        group,
        class: toolClass,
        operations,
        permissions,
        annotations: ANNOTATIONS_BY_CLASS[toolClass],
        environmentScoped,
        isList,
    };
}

export const CATALOGUE: readonly ToolDef[] = [
    // Read tools (28)
    def(
        'environment_list',
        'List Environments',
        'List visible Arcane environments. Requires an authenticated API key.',
        'environments',
        'read',
        [{ operationId: 'listEnvironments' }],
        [],
        false,
        true,
    ),
    def(
        'environment_get',
        'Get Environment',
        'Get details for one Arcane environment. Requires environments:read.',
        'environments',
        'read',
        [{ operationId: 'getEnvironment' }],
        ['environments:read'],
        true,
    ),
    def(
        'version_get',
        'Get Version',
        'Get Arcane server and optional environment version compared against the pinned v3.4.0 spec. Requires environments:read when an environment is selected.',
        'system',
        'read',
        [{ operationId: 'getVersion' }, { operationId: 'getEnvironmentVersion' }],
        ['environments:read'],
        false,
    ),
    def(
        'container_list',
        'List Containers',
        'List containers in an Arcane environment. Requires containers:list.',
        'containers',
        'read',
        [{ operationId: 'list-containers' }],
        ['containers:list'],
        true,
        true,
    ),
    def(
        'container_get',
        'Get Container',
        'Inspect one container in an Arcane environment. Requires containers:read.',
        'containers',
        'read',
        [{ operationId: 'get-container' }],
        ['containers:read'],
    ),
    def(
        'container_counts',
        'Container Status Counts',
        'Get container status counts in an Arcane environment. Requires containers:list.',
        'containers',
        'read',
        [{ operationId: 'container-status-counts' }],
        ['containers:list'],
    ),
    def(
        'container_processes',
        'Container Processes',
        'List running processes inside a container (safe fields only). Requires containers:read.',
        'containers',
        'read',
        [{ operationId: 'get-container-processes' }],
        ['containers:read'],
    ),
    def(
        'container_logs',
        'Container Logs',
        'Download and return recent redacted container log lines. Requires containers:logs.',
        'containers',
        'read',
        [{ operationId: 'download-container-logs' }],
        ['containers:logs'],
    ),
    def(
        'project_list',
        'List Projects',
        'List Compose projects in an Arcane environment. Requires projects:list.',
        'projects',
        'read',
        [{ operationId: 'list-projects' }],
        ['projects:list'],
        true,
        true,
    ),
    def(
        'project_get',
        'Get Project',
        'Inspect one Compose project. Requires projects:read.',
        'projects',
        'read',
        [{ operationId: 'get-project' }],
        ['projects:read'],
    ),
    def(
        'project_compose',
        'Get Project Compose',
        'Read Compose content (best-effort redacted) and .env key names (values always redacted). Requires projects:read.',
        'projects',
        'read',
        [{ operationId: 'get-project-compose' }],
        ['projects:read'],
    ),
    def(
        'project_runtime',
        'Get Project Runtime',
        'Get runtime service counts and statuses for a Compose project. Requires projects:read.',
        'projects',
        'read',
        [{ operationId: 'get-project-runtime' }],
        ['projects:read'],
    ),
    def(
        'project_counts',
        'Project Status Counts',
        'Get Compose project status counts. Requires projects:list.',
        'projects',
        'read',
        [{ operationId: 'get-project-status-counts' }],
        ['projects:list'],
    ),
    def(
        'project_updates',
        'Get Project Updates',
        'Check image update status for a Compose project. Requires projects:read.',
        'projects',
        'read',
        [{ operationId: 'get-project-updates' }],
        ['projects:read'],
    ),
    def(
        'image_list',
        'List Images',
        'List Docker images in an Arcane environment. Requires images:list.',
        'images',
        'read',
        [{ operationId: 'list-images' }],
        ['images:list'],
        true,
        true,
    ),
    def(
        'image_get',
        'Get Image',
        'Inspect one Docker image. Requires images:read.',
        'images',
        'read',
        [{ operationId: 'get-image' }],
        ['images:read'],
    ),
    def(
        'image_update_summary',
        'Image Update Summary',
        'Get summary of available image updates in an environment. Requires image-updates:list.',
        'images',
        'read',
        [{ operationId: 'get-update-summary' }],
        ['image-updates:list'],
    ),
    def(
        'volume_list',
        'List Volumes',
        'List Docker volumes in an Arcane environment. Requires volumes:list.',
        'volumes',
        'read',
        [{ operationId: 'list-volumes' }],
        ['volumes:list'],
        true,
        true,
    ),
    def(
        'volume_get',
        'Get Volume',
        'Inspect one Docker volume. Requires volumes:read.',
        'volumes',
        'read',
        [{ operationId: 'get-volume' }],
        ['volumes:read'],
    ),
    def(
        'volume_usage',
        'Volume Usage',
        'Inspect usage details for one Docker volume. Requires volumes:read.',
        'volumes',
        'read',
        [{ operationId: 'get-volume-usage' }],
        ['volumes:read'],
    ),
    def(
        'network_list',
        'List Networks',
        'List Docker networks in an Arcane environment. Requires networks:list.',
        'networks',
        'read',
        [{ operationId: 'list-networks' }],
        ['networks:list'],
        true,
        true,
    ),
    def(
        'network_get',
        'Get Network',
        'Inspect one Docker network. Requires networks:read.',
        'networks',
        'read',
        [{ operationId: 'get-network' }],
        ['networks:read'],
    ),
    def(
        'system_docker_info',
        'Docker System Info',
        'Get Docker daemon info for an environment. Requires system:read.',
        'system',
        'read',
        [{ operationId: 'get-docker-info' }],
        ['system:read'],
    ),
    def(
        'system_disk_usage',
        'System Disk Usage',
        'Get Docker disk usage breakdown for an environment. Requires system:read.',
        'system',
        'read',
        [{ operationId: 'df' }],
        ['system:read'],
    ),
    def(
        'activity_list',
        'List Activities',
        'List recent activities in an environment. Requires activities:list.',
        'activities',
        'read',
        [{ operationId: 'list-activities' }],
        ['activities:list'],
        true,
        true,
    ),
    def(
        'activity_get',
        'Get Activity',
        'Inspect one activity record. Requires activities:read.',
        'activities',
        'read',
        [{ operationId: 'get-activity' }],
        ['activities:read'],
    ),
    def(
        'event_list',
        'List Events',
        'List recent events in an environment. Requires events:list.',
        'activities',
        'read',
        [{ operationId: 'listRecentEnvironmentEvents' }],
        ['events:list'],
        true,
        true,
    ),
    def(
        'vulnerability_summary',
        'Vulnerability Summary',
        'Get environment vulnerability summary counts. Requires vulnerabilities:list.',
        'vulnerabilities',
        'read',
        [{ operationId: 'get-environment-vulnerability-summary' }],
        ['vulnerabilities:list'],
    ),

    // Write tools (12)
    def(
        'project_create',
        'Create Project',
        'Create a Compose project via multipart upload and read it back. Requires projects:create, projects:read.',
        'projects-write',
        'write',
        [{ operationId: 'create-project' }, { operationId: 'get-project' }],
        ['projects:create', 'projects:read'],
    ),
    def(
        'project_update',
        'Update Project',
        'Update a Compose project using optimistic concurrency (expectedComposeHash) and read it back. Requires projects:read, projects:update.',
        'projects-write',
        'write',
        [
            { operationId: 'get-project-compose' },
            { operationId: 'update-project' },
            { operationId: 'get-project' },
        ],
        ['projects:read', 'projects:update'],
    ),
    def(
        'project_deploy',
        'Deploy Project',
        'Deploy (action=up) a Compose project and read back runtime state. Requires projects:deploy, projects:read.',
        'projects-write',
        'write',
        [
            { operationId: 'deploy-project', fixedQuery: { action: 'up' } },
            { operationId: 'get-project-runtime' },
        ],
        ['projects:deploy', 'projects:read'],
    ),
    def(
        'project_redeploy',
        'Redeploy Project',
        'Redeploy (action=redeploy) a Compose project and read back runtime state. Requires projects:deploy, projects:read.',
        'projects-write',
        'write',
        [
            { operationId: 'deploy-project', fixedQuery: { action: 'redeploy' } },
            { operationId: 'get-project-runtime' },
        ],
        ['projects:deploy', 'projects:read'],
    ),
    def(
        'project_pull',
        'Pull Project Images',
        'Pull images (action=pull) for a Compose project and read back runtime state. Requires projects:deploy, projects:read.',
        'projects-write',
        'write',
        [
            { operationId: 'deploy-project', fixedQuery: { action: 'pull' } },
            { operationId: 'get-project-runtime' },
        ],
        ['projects:deploy', 'projects:read'],
    ),
    def(
        'project_down',
        'Stop Project',
        'Stop and remove containers (action=down) for a Compose project while keeping the project. Requires projects:down, projects:read.',
        'projects-write',
        'write',
        [
            { operationId: 'project-action', fixedQuery: { action: 'down' } },
            { operationId: 'get-project-runtime' },
        ],
        ['projects:down', 'projects:read'],
    ),
    def(
        'project_restart',
        'Restart Project',
        'Restart all or selected services (action=restart) in a Compose project. Requires projects:restart, projects:read.',
        'projects-write',
        'write',
        [
            { operationId: 'project-action', fixedQuery: { action: 'restart' } },
            { operationId: 'get-project-runtime' },
        ],
        ['projects:restart', 'projects:read'],
    ),
    def(
        'container_start',
        'Start Container',
        'Start a container and read back its state. Requires containers:start, containers:read.',
        'containers-write',
        'write',
        [
            { operationId: 'container-action', fixedQuery: { action: 'start' } },
            { operationId: 'get-container' },
        ],
        ['containers:start', 'containers:read'],
    ),
    def(
        'container_stop',
        'Stop Container',
        'Stop a container and read back its state. Requires containers:stop, containers:read.',
        'containers-write',
        'write',
        [
            { operationId: 'container-action', fixedQuery: { action: 'stop' } },
            { operationId: 'get-container' },
        ],
        ['containers:stop', 'containers:read'],
    ),
    def(
        'container_restart',
        'Restart Container',
        'Restart a container and read back its state. Requires containers:restart, containers:read.',
        'containers-write',
        'write',
        [
            { operationId: 'container-action', fixedQuery: { action: 'restart' } },
            { operationId: 'get-container' },
        ],
        ['containers:restart', 'containers:read'],
    ),
    def(
        'container_redeploy',
        'Redeploy Container',
        'Redeploy a container and read back its state. Requires containers:redeploy, containers:read.',
        'containers-write',
        'write',
        [{ operationId: 'redeploy-container' }, { operationId: 'get-container' }],
        ['containers:redeploy', 'containers:read'],
    ),
    def(
        'container_create',
        'Create Container',
        'Create a container and read back its state. Requires containers:create, containers:read.',
        'containers-write',
        'write',
        [{ operationId: 'create-container' }, { operationId: 'get-container' }],
        ['containers:create', 'containers:read'],
    ),

    // Destructive tools (2)
    def(
        'project_destroy',
        'Destroy Project',
        'Permanently destroy a Compose project (removeFiles and removeVolumes default to false). Requires projects:delete, projects:read.',
        'projects-destroy',
        'destructive',
        [{ operationId: 'destroy-project' }, { operationId: 'get-project' }],
        ['projects:delete', 'projects:read'],
    ),
    def(
        'container_delete',
        'Delete Container',
        'Permanently delete a container (force and volumes default to false; warns if project-managed). Requires containers:read, containers:delete.',
        'containers-destroy',
        'destructive',
        [{ operationId: 'get-container' }, { operationId: 'delete-container' }],
        ['containers:read', 'containers:delete'],
    ),
];

export const CATALOGUE_BY_NAME: ReadonlyMap<string, ToolDef> = new Map(
    CATALOGUE.map((tool) => [tool.name, tool]),
);

export const ALL_GROUPS: ReadonlySet<string> = new Set(CATALOGUE.map((tool) => tool.group));

export const PRESET_CLASSES: Record<ServerConfig['toolPreset'], ReadonlySet<ToolClass>> = {
    'read-only': new Set<ToolClass>(['read']),
    operator: new Set<ToolClass>(['read', 'write']),
    full: new Set<ToolClass>(['read', 'write', 'destructive']),
};

export const BARE_NAME_PATTERN = /^[a-z]+(_[a-z]+)+$/;
export const MAX_BARE_NAME_LENGTH = 30;
export const MAX_PUBLISHED_NAME_LENGTH = 40;
export const MAX_COMPOSED_NAME_LENGTH = 64;

/**
 * Resolve enabled tools from preset + enable - disable (deny wins).
 * Implements data-model.md ToolConfig.preset, ToolConfig.enable, ToolConfig.disable.
 */
export function resolveEnabledTools(config: {
    toolPreset: ServerConfig['toolPreset'];
    enable: readonly string[];
    disable: readonly string[];
}): Set<string> {
    const allowedClasses = PRESET_CLASSES[config.toolPreset];
    const enabled = new Set<string>();
    for (const tool of CATALOGUE) {
        if (allowedClasses.has(tool.class)) enabled.add(tool.name);
    }
    const expand = (selector: string): string[] => {
        if (CATALOGUE_BY_NAME.has(selector)) return [selector];
        if (ALL_GROUPS.has(selector)) {
            return CATALOGUE.filter((t) => t.group === selector).map((t) => t.name);
        }
        throw new Error('Unknown tool or group selector.');
    };
    for (const selector of config.enable) {
        for (const name of expand(selector)) enabled.add(name);
    }
    for (const selector of config.disable) {
        for (const name of expand(selector)) enabled.delete(name);
    }
    return enabled;
}

/**
 * Validate name budgets for all enabled tools against FR-035 and data-model.md ToolDef.name:
 * - bare name <= 30 chars, matches ^[a-z]+(_[a-z]+)+$, no arcane_ prefix
 * - published name (optional prefix + bare name) <= 40 chars
 * - composed Claude/portal name: mcp__<connector>__<portal>_<published> <= 64 chars
 */
export function validateNameBudgets(
    tools: readonly ToolDef[],
    options: { toolPrefix?: string; connectorName?: string; portalId?: string } = {},
): void {
    const prefix = options.toolPrefix ?? '';
    const connector = options.connectorName ?? 'Arcane_MCP';
    const portal = options.portalId ?? 'arcane';
    for (const tool of tools) {
        if (!BARE_NAME_PATTERN.test(tool.name) || tool.name.startsWith('arcane_')) {
            throw new Error(`Invalid tool name "${tool.name}".`);
        }
        if (tool.name.length > MAX_BARE_NAME_LENGTH) {
            throw new Error(`Tool name "${tool.name}" exceeds 30 characters.`);
        }
        const published = `${prefix}${tool.name}`;
        if (published.length > MAX_PUBLISHED_NAME_LENGTH) {
            throw new Error(`Published tool name exceeds 40 characters.`);
        }
        const composed = `mcp__${connector}__${portal}_${published}`;
        if (composed.length > MAX_COMPOSED_NAME_LENGTH) {
            throw new Error(`Composed tool name exceeds 64 characters.`);
        }
    }
}

/** Sorted deduplicated union of Arcane permissions required by the given tools. */
export function permissionUnion(
    enabledToolNames: ReadonlySet<string>,
    options: { environmentScopedOnly?: boolean } = {},
): string[] {
    const perms = new Set<string>();
    for (const tool of CATALOGUE) {
        if (!enabledToolNames.has(tool.name)) continue;
        if (options.environmentScopedOnly && !tool.environmentScoped) continue;
        for (const perm of tool.permissions) perms.add(perm);
    }
    return [...perms].sort();
}

export type JsonSchema = Record<string, unknown>;

export async function loadInputSchemaTemplates(
    repoRoot: string,
): Promise<Record<string, JsonSchema>> {
    const raw = await readFile(
        path.join(repoRoot, 'specs/001-arcane-mcp-v1/contracts/tool-inputs.schema.json'),
        'utf8',
    );
    const parsed = JSON.parse(raw) as { $defs: Record<string, JsonSchema> };
    return parsed.$defs;
}

/** Materialize x-configMaximum / x-configDefault with effective ServerConfig. */
export function materializeInputSchema(
    template: JsonSchema,
    config: Pick<
        ServerConfig,
        'listMaxLimit' | 'listMaxStart' | 'activityMaxMessages' | 'logDefaultLines' | 'logMaxLines'
    >,
): JsonSchema {
    const lookup: Record<string, number> = {
        ARCANE_LIST_MAX_LIMIT: config.listMaxLimit,
        ARCANE_LIST_MAX_START: config.listMaxStart,
        ARCANE_ACTIVITY_MAX_MESSAGES: config.activityMaxMessages,
        ARCANE_LOG_DEFAULT_LINES: config.logDefaultLines,
        ARCANE_LOG_MAX_LINES: config.logMaxLines,
    };
    const walk = (node: unknown): unknown => {
        if (Array.isArray(node)) return node.map(walk);
        if (node === null || typeof node !== 'object') return node;
        const out: Record<string, unknown> = {};
        for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
            if (key === 'x-configMaximum' && typeof child === 'string') {
                out['maximum'] = lookup[child];
            } else if (key === 'x-configDefault' && typeof child === 'string') {
                out['default'] = lookup[child];
            } else if (!(key in out)) {
                out[key] = walk(child);
            }
        }
        return out;
    };
    const result = walk(template) as JsonSchema;
    const props = result['properties'];
    if (props !== null && typeof props === 'object' && !Array.isArray(props)) {
        for (const [propName, propSchema] of Object.entries(props as Record<string, unknown>)) {
            if (
                propSchema !== null &&
                typeof propSchema === 'object' &&
                !Array.isArray(propSchema)
            ) {
                const s = propSchema as Record<string, unknown>;
                if (typeof s['description'] !== 'string' || s['description'].trim() === '') {
                    s['description'] = `Input parameter ${propName}.`;
                }
            }
        }
    }
    return result;
}

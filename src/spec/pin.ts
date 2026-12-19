/**
 * Consumption of the shared pinned Arcane specification artefacts (tasks T003/T005).
 *
 * `spec/PIN` records the exact Arcane release this server targets; the vendored
 * OpenAPI document, permission map and action-permission map must agree with it.
 * Every error raised here is a fixed safe message: the artefacts are repository
 * content, but the module never echoes file contents into errors.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export interface Pin {
    version: string;
    commit: string;
    generated: string;
}

export interface ActionPermissionEntry {
    parameter: string;
    actions: Record<string, string>;
}

export interface PinnedArtifacts {
    pin: Pin;
    openapi: { info: { version?: string }; paths?: Record<string, unknown> };
    permissions: Record<string, string[]>;
    actionPermissions: Record<string, ActionPermissionEntry>;
}

export function parsePin(text: string): Pin {
    const fields = new Map<string, string>();
    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.length === 0) continue;
        const separator = trimmed.indexOf('=');
        if (separator <= 0) throw new Error('Malformed PIN entry.');
        fields.set(trimmed.slice(0, separator), trimmed.slice(separator + 1));
    }
    const version = fields.get('version');
    const commit = fields.get('commit');
    const generated = fields.get('generated');
    if (version === undefined || !/^v\d+\.\d+\.\d+$/.test(version)) {
        throw new Error('Malformed PIN version.');
    }
    if (commit === undefined || !/^[0-9a-f]{7,40}$/.test(commit)) {
        throw new Error('Malformed PIN commit.');
    }
    if (generated === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(generated)) {
        throw new Error('Malformed PIN generated date.');
    }
    return { version, commit, generated };
}

function parseJson(text: string, label: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        throw new Error(`Malformed ${label}.`);
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function loadPinnedArtifacts(specDir: string): Promise<PinnedArtifacts> {
    const pin = parsePin(await readFile(path.join(specDir, 'PIN'), 'utf8'));

    const openapiName = `arcane-openapi.${pin.version}.json`;
    const permissionsName = `arcane-permissions.${pin.version}.json`;
    const actionPermissionsName = `arcane-action-permissions.${pin.version}.json`;

    const openapi = parseJson(
        await readFile(path.join(specDir, openapiName), 'utf8'),
        'pinned OpenAPI document',
    );
    if (!isRecord(openapi) || !isRecord(openapi['info']) || !isRecord(openapi['paths'])) {
        throw new Error('Pinned OpenAPI document has an unexpected shape.');
    }
    const infoVersion = openapi['info']['version'];
    if (infoVersion !== pin.version.replace(/^v/, '')) {
        throw new Error('Pinned OpenAPI document does not agree with the PIN version.');
    }

    const permissions = parseJson(
        await readFile(path.join(specDir, permissionsName), 'utf8'),
        'pinned permission map',
    );
    if (!isRecord(permissions)) throw new Error('Pinned permission map has an unexpected shape.');
    for (const [operationId, value] of Object.entries(permissions)) {
        if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
            throw new Error(`Pinned permission map entry "${operationId}" has an unexpected shape.`);
        }
    }

    const actionPermissions = parseJson(
        await readFile(path.join(specDir, actionPermissionsName), 'utf8'),
        'pinned action-permission map',
    );
    if (!isRecord(actionPermissions)) {
        throw new Error('Pinned action-permission map has an unexpected shape.');
    }
    for (const [operationId, value] of Object.entries(actionPermissions)) {
        if (
            !isRecord(value) ||
            typeof value['parameter'] !== 'string' ||
            !isRecord(value['actions']) ||
            Object.values(value['actions']).some((item) => typeof item !== 'string')
        ) {
            throw new Error(
                `Pinned action-permission entry "${operationId}" has an unexpected shape.`,
            );
        }
    }

    return {
        pin,
        openapi: openapi as PinnedArtifacts['openapi'],
        permissions: permissions as Record<string, string[]>,
        actionPermissions: actionPermissions as Record<string, ActionPermissionEntry>,
    };
}

/** The set of every permission named by the pinned maps, for allowlist checks. */
export function permissionAllowlist(artifacts: PinnedArtifacts): ReadonlySet<string> {
    const allowlist = new Set<string>();
    for (const permissions of Object.values(artifacts.permissions)) {
        for (const permission of permissions) allowlist.add(permission);
    }
    for (const entry of Object.values(artifacts.actionPermissions)) {
        for (const permission of Object.values(entry.actions)) allowlist.add(permission);
    }
    return allowlist;
}
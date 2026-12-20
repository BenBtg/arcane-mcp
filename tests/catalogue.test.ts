import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    CATALOGUE,
    CATALOGUE_BY_NAME,
    loadInputSchemaTemplates,
    materializeInputSchema,
    permissionUnion,
    resolveEnabledTools,
    validateNameBudgets,
} from '../src/catalogue.js';
import { indexOperations, type OpenApiDoc } from '../src/drift.js';
import { renderPermissionsTable } from '../src/permissions-table.js';
import { loadPinnedArtifacts } from '../src/spec/pin.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

describe('tool catalogue and pinned spec contract (T006, T007, T012-T015, T032)', () => {
    it('defines all 42 unique tools (28 read, 12 write, 2 destructive)', () => {
        expect(CATALOGUE).toHaveLength(42);
        expect(CATALOGUE_BY_NAME.size).toBe(42);
        expect(CATALOGUE.filter((t) => t.class === 'read')).toHaveLength(28);
        expect(CATALOGUE.filter((t) => t.class === 'write')).toHaveLength(12);
        expect(CATALOGUE.filter((t) => t.class === 'destructive')).toHaveLength(2);
    });

    it('validates every operationId, fixedQuery enum, and permission against pinned Arcane v3.4.0 spec (T007, T013)', async () => {
        const artifacts = await loadPinnedArtifacts(path.join(REPO_ROOT, 'spec'));
        const ops = indexOperations(artifacts.openapi as unknown as OpenApiDoc);

        for (const tool of CATALOGUE) {
            expect(tool.operations.length).toBeGreaterThan(0);
            const allowedForTool = new Set<string>();
            for (const ref of tool.operations) {
                const opEntry = ops.get(ref.operationId);
                expect(
                    opEntry,
                    `missing operationId ${ref.operationId} for ${tool.name}`,
                ).toBeDefined();

                const actionMap = artifacts.actionPermissions[ref.operationId];
                if (ref.fixedQuery !== undefined) {
                    for (const [paramName, paramVal] of Object.entries(ref.fixedQuery)) {
                        const paramDef = opEntry?.operation.parameters?.find(
                            (p) => p.in === 'query' && p.name === paramName,
                        );
                        expect(
                            paramDef,
                            `missing query param ${paramName} on ${ref.operationId}`,
                        ).toBeDefined();
                        const enumVals = paramDef?.schema?.['enum'];
                        if (Array.isArray(enumVals)) {
                            expect(enumVals).toContain(paramVal);
                        }
                        if (actionMap && actionMap.parameter === paramName) {
                            const actionPerm = actionMap.actions[paramVal];
                            expect(actionPerm).toBeDefined();
                            if (actionPerm) allowedForTool.add(actionPerm);
                        }
                    }
                } else {
                    for (const perm of artifacts.permissions[ref.operationId] ?? []) {
                        allowedForTool.add(perm);
                    }
                }
            }
            for (const perm of tool.permissions) {
                expect(
                    allowedForTool.has(perm),
                    `permission ${perm} on ${tool.name} not in pinned maps`,
                ).toBe(true);
            }
        }
    });

    it('publishes materialized input schemas with non-empty property descriptions for all 42 tools (T006)', async () => {
        const templates = await loadInputSchemaTemplates(REPO_ROOT);
        for (const tool of CATALOGUE) {
            const template = templates[tool.name];
            expect(template).toBeDefined();
            const materialized = materializeInputSchema(template!, {
                listMaxLimit: 1000,
                listMaxStart: 1000000,
                activityMaxMessages: 1000,
                logDefaultLines: 200,
                logMaxLines: 2000,
            });
            const props = (materialized['properties'] ?? {}) as Record<
                string,
                { description?: string }
            >;
            for (const [propName, schema] of Object.entries(props)) {
                expect(typeof schema.description, `${tool.name}.${propName}`).toBe('string');
                expect(schema.description!.trim().length).toBeGreaterThan(0);
            }
        }
    });

    it('satisfies FR-035 bare, published, and composed name budgets (T014)', () => {
        expect(() => validateNameBudgets(CATALOGUE)).not.toThrow();
        expect(() => validateNameBudgets(CATALOGUE, { toolPrefix: 'lab_' })).not.toThrow();
        expect(() =>
            validateNameBudgets(CATALOGUE, {
                toolPrefix: 'this_prefix_is_far_too_long_for_budget_',
            }),
        ).toThrow();
    });

    it('enforces presets, allow/deny lists, deny-wins, and destructive opt-in (T015, T032)', () => {
        const ro = resolveEnabledTools({ toolPreset: 'read-only', enable: [], disable: [] });
        expect(ro.size).toBe(28);
        expect(ro.has('project_deploy')).toBe(false);
        expect(ro.has('project_destroy')).toBe(false);

        const op = resolveEnabledTools({ toolPreset: 'operator', enable: [], disable: [] });
        expect(op.size).toBe(40);
        expect(op.has('project_deploy')).toBe(true);
        expect(op.has('project_destroy')).toBe(false);
        expect(op.has('container_delete')).toBe(false);

        const full = resolveEnabledTools({ toolPreset: 'full', enable: [], disable: [] });
        expect(full.size).toBe(42);

        const optInDestroy = resolveEnabledTools({
            toolPreset: 'operator',
            enable: ['projects-destroy'],
            disable: [],
        });
        expect(optInDestroy.size).toBe(41);
        expect(optInDestroy.has('project_destroy')).toBe(true);
        expect(optInDestroy.has('container_delete')).toBe(false);

        // Deny wins over enable and preset
        const denyWins = resolveEnabledTools({
            toolPreset: 'full',
            enable: ['project_destroy'],
            disable: ['projects-destroy'],
        });
        expect(denyWins.has('project_destroy')).toBe(false);

        // Unknown selector fails
        expect(() =>
            resolveEnabledTools({ toolPreset: 'read-only', enable: ['no_such_tool'], disable: [] }),
        ).toThrow();

        // Permission union is sorted and excludes destructive permissions under read-only
        const roPerms = permissionUnion(ro);
        expect(roPerms).toEqual([...roPerms].sort());
        expect(roPerms).not.toContain('projects:delete');
        expect(roPerms).toContain('containers:list');
    });

    it('keeps docs/permissions.md in sync with the catalogue (T031)', async () => {
        const normalize = (md: string): string =>
            md
                .trim()
                .split('\n')
                .map((line) =>
                    line.startsWith('|')
                        ? line
                              .split('|')
                              .map((cell) => (/^-+$/.test(cell.trim()) ? '---' : cell.trim()))
                              .join('|')
                        : line.trim(),
                )
                .join('\n');
        const onDisk = await readFile(path.join(REPO_ROOT, 'docs/permissions.md'), 'utf8');
        expect(normalize(onDisk)).toBe(normalize(renderPermissionsTable()));
    });
});

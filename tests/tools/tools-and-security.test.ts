import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ArcaneClient } from '../../src/arcane/client.js';
import {
    ALL_GROUPS,
    CATALOGUE_BY_NAME,
    loadInputSchemaTemplates,
    resolveEnabledTools,
} from '../../src/catalogue.js';
import { formatStartupSummary } from '../../src/cli.js';
import { loadConfig } from '../../src/config.js';
import { AuditLogger } from '../../src/security/audit.js';
import { loadPinnedArtifacts, permissionAllowlist } from '../../src/spec/pin.js';
import { ToolExecutor } from '../../src/tools/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

async function makeHarness(options: {
    preset?: 'read-only' | 'operator' | 'full';
    enable?: string;
    disable?: string;
    fetcher: typeof fetch;
}) {
    const config = await loadConfig({
        env: {
            ARCANE_URL: 'http://arcane.invalid',
            ARCANE_API_KEY: 'seeded-api-key-999',
            ARCANE_DEFAULT_ENVIRONMENT: 'env-1',
            ARCANE_TOOL_PRESET: options.preset ?? 'full',
            ...(options.enable ? { ARCANE_ENABLE: options.enable } : {}),
            ...(options.disable ? { ARCANE_DISABLE: options.disable } : {}),
        },
        knownToolNames: [...CATALOGUE_BY_NAME.keys(), ...ALL_GROUPS],
    });
    const artifacts = await loadPinnedArtifacts(path.join(REPO_ROOT, 'spec'));
    const allowlist = permissionAllowlist(artifacts);
    const templates = await loadInputSchemaTemplates(REPO_ROOT);
    const enabled = resolveEnabledTools({
        toolPreset: config.toolPreset,
        enable: config.enable,
        disable: config.disable,
    });
    const auditLines: string[] = [];
    const diagnostics: string[] = [];
    const audit = new AuditLogger({
        primary: {
            write: (line) => {
                auditLines.push(line);
            },
        },
        diagnostic: (msg) => {
            diagnostics.push(msg);
        },
    });
    const client = new ArcaneClient(config.arcaneUrl, config.apiKey, {
        fetcher: options.fetcher,
        permissionAllowlist: allowlist,
        getRetries: 0,
    });
    const executor = new ToolExecutor({
        config,
        client,
        audit,
        enabledTools: enabled,
        inputTemplates: templates,
        pinnedVersion: artifacts.pin.version,
    });
    return { config, enabled, executor, auditLines, diagnostics };
}

describe('tool execution, security, writes and secret-leak invariants (T018-T019, T028, T033, T036-T042, T044-T046, T049, T065, T070)', () => {
    it('formats startup summary with preset, enabled count, and destructive tools (T033)', async () => {
        const { config, enabled } = await makeHarness({
            preset: 'read-only',
            fetcher: async () => new Response('{}', { status: 200 }),
        });
        expect(formatStartupSummary(config, enabled)).toBe(
            'Preset: read-only; enabled tools: 28; destructive tools: none.',
        );
    });

    it('hides disabled tools, refuses direct calls, and audits them as refused (T019, T042, T046)', async () => {
        let calledUpstream = false;
        const { executor, auditLines } = await makeHarness({
            preset: 'read-only',
            fetcher: async () => {
                calledUpstream = true;
                return new Response('{}', { status: 200 });
            },
        });
        expect(executor.enabledToolDefs.some((t) => t.name === 'project_deploy')).toBe(false);
        expect(executor.enabledToolDefs.some((t) => t.name === 'container_delete')).toBe(false);

        const res = await executor.execute('project_deploy', { projectId: 'p1' }, 'test');
        expect(res.isError).toBe(true);
        expect(res.structuredContent.data['errorKind']).toBe('disabled');
        expect(calledUpstream).toBe(false);
        expect(auditLines).toHaveLength(1);
        expect(JSON.parse(auditLines[0]!).outcome).toBe('refused');
    });

    it('surfaces 403 status and allowlisted permission while suppressing arbitrary upstream detail (T028, T042)', async () => {
        const { executor, auditLines } = await makeHarness({
            preset: 'operator',
            fetcher: async (url) => {
                if (String(url).endsWith('/agents')) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            data: [{ id: 'env-1', name: 'e' }],
                            pagination: { totalItems: 1 },
                        }),
                        { status: 200 },
                    );
                }
                return new Response(
                    JSON.stringify({
                        title: 'SENSITIVE_UPSTREAM_TITLE_MARKER',
                        detail: 'missing projects:deploy on secret host internal.lan',
                    }),
                    { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
                );
            },
        });
        const res = await executor.execute('project_deploy', { projectId: 'p1' }, 'test');
        expect(res.isError).toBe(true);
        expect(res.structuredContent.data['status']).toBe(403);
        expect(res.structuredContent.data['permission']).toBe('projects:deploy');
        const combined = JSON.stringify(res) + auditLines.join('\n');
        expect(combined).not.toContain('SENSITIVE_UPSTREAM_TITLE_MARKER');
        expect(combined).not.toContain('internal.lan');
    });

    it('builds multipart project_create with project + manifest parts, omits envContent when absent, and strips secrets from audit (T036, T037, T042)', async () => {
        const seenBodies: FormData[] = [];
        const { executor, auditLines } = await makeHarness({
            preset: 'operator',
            fetcher: async (url, init) => {
                const u = String(url);
                if (u.endsWith('/agents')) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            data: [{ id: 'env-1' }],
                            pagination: { totalItems: 1 },
                        }),
                        { status: 200 },
                    );
                }
                if (init?.method === 'POST' && u.endsWith('/projects')) {
                    seenBodies.push(init.body as FormData);
                    return new Response(
                        JSON.stringify({ success: true, data: { id: 'proj-new', name: 'demo' } }),
                        { status: 200 },
                    );
                }
                return new Response(
                    JSON.stringify({
                        success: true,
                        data: {
                            id: 'proj-new',
                            name: 'demo',
                            status: 'stopped',
                            runningCount: 0,
                            serviceCount: 1,
                        },
                    }),
                    { status: 200 },
                );
            },
        });

        // Without envContent
        const r1 = await executor.execute(
            'project_create',
            { name: 'demo', composeContent: 'services:\n  app:\n    image: alpine\n' },
            'test',
        );
        expect(r1.isError).toBe(false);
        // Regression: `project` and `manifest` must be plain string form fields,
        // not Blob/File parts (Arcane reads them from form.Value, not form.File).
        const projectPart1 = seenBodies[0]!.get('project');
        const manifestPart1 = seenBodies[0]!.get('manifest');
        expect(typeof projectPart1).toBe('string');
        expect(typeof manifestPart1).toBe('string');
        expect(projectPart1).not.toBeInstanceOf(Blob);
        expect(manifestPart1).not.toBeInstanceOf(Blob);
        const wire1 = await new Response(seenBodies[0]!).text();
        expect(wire1).not.toContain('filename=');
        expect(wire1).toMatch(/Content-Disposition: form-data; name="project"\r\n/);
        expect(wire1).toMatch(/Content-Disposition: form-data; name="manifest"\r\n/);

        const projJson1 = JSON.parse(projectPart1 as string);
        const manifestJson1 = JSON.parse(manifestPart1 as string);
        expect('envContent' in projJson1).toBe(false);
        expect(manifestJson1).toEqual({ fileChanges: [] });

        // With envContent secret -> absent from audit
        const r2 = await executor.execute(
            'project_create',
            {
                name: 'demo2',
                composeContent: 'services:\n  app:\n    image: alpine\n',
                envContent: 'SECRET_TOKEN=seeded-env-secret-xyz',
            },
            'test',
        );
        expect(r2.isError).toBe(false);
        expect(auditLines.join('\n')).not.toContain('seeded-env-secret-xyz');
        expect(typeof seenBodies[1]!.get('project')).toBe('string');
        expect(typeof seenBodies[1]!.get('manifest')).toBe('string');
        expect(await new Response(seenBodies[1]!).text()).not.toContain('filename=');
    });

    it('sends expectedComposeHash on project_update and handles 409 conflict (T038)', async () => {
        let patchBody: Record<string, unknown> | undefined;
        const { executor } = await makeHarness({
            preset: 'operator',
            fetcher: async (url, init) => {
                const u = String(url);
                if (u.endsWith('/agents')) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            data: [{ id: 'env-1' }],
                            pagination: { totalItems: 1 },
                        }),
                        { status: 200 },
                    );
                }
                if (u.endsWith('/compose')) {
                    return new Response(
                        JSON.stringify({ success: true, data: { composeHash: 'sha-hash-123' } }),
                        { status: 200 },
                    );
                }
                if (init?.method === 'PATCH') {
                    patchBody = JSON.parse(String(init.body));
                    return new Response(JSON.stringify({ title: 'conflict' }), { status: 409 });
                }
                return new Response('{}', { status: 404 });
            },
        });
        const res = await executor.execute(
            'project_update',
            { projectId: 'p1', composeContent: 'services: {}' },
            'test',
        );
        expect(patchBody?.['expectedComposeHash']).toBe('sha-hash-123');
        expect(res.isError).toBe(true);
        expect(res.structuredContent.data['status']).toBe(409);
    });

    it('reports confirmed-state-unknown and never retries write when read-back fails (T070)', async () => {
        let writeCalls = 0;
        const { executor } = await makeHarness({
            preset: 'operator',
            fetcher: async (url, init) => {
                const u = String(url);
                if (u.endsWith('/agents')) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            data: [{ id: 'env-1' }],
                            pagination: { totalItems: 1 },
                        }),
                        { status: 200 },
                    );
                }
                if (init?.method === 'POST') {
                    writeCalls += 1;
                    return new Response(
                        JSON.stringify({ success: true, data: { activityId: 'act-9' } }),
                        { status: 200 },
                    );
                }
                // Read-back fails
                return new Response('boom', { status: 503 });
            },
        });
        const res = await executor.execute('container_start', { containerId: 'c1' }, 'test');
        expect(writeCalls).toBe(1);
        expect(res.isError).toBe(false);
        expect(res.structuredContent.outcome).toBe('confirmed-state-unknown');
        expect(res.structuredContent.warnings).toContain('state-unknown');
        expect(res.structuredContent.data['confirmed']).toBe(true);
    });

    it('always sends removeFiles=false and removeVolumes=false on project_destroy when omitted (T041)', async () => {
        let deleteBody: Record<string, unknown> | undefined;
        const { executor } = await makeHarness({
            preset: 'full',
            fetcher: async (url, init) => {
                const u = String(url);
                if (u.endsWith('/agents')) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            data: [{ id: 'env-1' }],
                            pagination: { totalItems: 1 },
                        }),
                        { status: 200 },
                    );
                }
                if (init?.method === 'DELETE') {
                    deleteBody = JSON.parse(String(init.body));
                    return new Response(JSON.stringify({ success: true }), { status: 200 });
                }
                return new Response('{}', { status: 404 });
            },
        });
        const res = await executor.execute('project_destroy', { projectId: 'p1' }, 'test');
        expect(deleteBody).toEqual({ removeFiles: false, removeVolumes: false });
        expect(res.isError).toBe(false);
        expect(res.structuredContent.data['deletionReadBack']).toBe('not-found');
    });

    it('warns project-managed on container_delete and keeps seeded secrets out of audit/diagnostics across write tools (T046, T049)', async () => {
        const seeded = 'SEEDED_WRITE_SECRET_42';
        const { executor, auditLines, diagnostics } = await makeHarness({
            preset: 'full',
            fetcher: async (url, init) => {
                const u = String(url);
                if (u.endsWith('/agents')) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            data: [{ id: 'env-1' }],
                            pagination: { totalItems: 1 },
                        }),
                        { status: 200 },
                    );
                }
                if (init?.method === 'GET' && u.includes('/containers/c1')) {
                    return new Response(
                        JSON.stringify({
                            success: true,
                            data: { id: 'c1', composeInfo: { projectName: 'web' } },
                        }),
                        { status: 200 },
                    );
                }
                if (init?.method === 'DELETE') {
                    return new Response(JSON.stringify({ success: true }), { status: 200 });
                }
                return new Response(
                    JSON.stringify({ success: true, data: { id: 'c-new', name: 'box' } }),
                    { status: 200 },
                );
            },
        });
        const delRes = await executor.execute('container_delete', { containerId: 'c1' }, 'test');
        expect(delRes.structuredContent.warnings).toContain('project-managed');

        await executor.execute(
            'container_create',
            { name: 'box', image: 'alpine', env: [`API_TOKEN=${seeded}`] },
            'test',
        );
        const allServerLogs = auditLines.join('\n') + diagnostics.join('\n');
        expect(allServerLogs).not.toContain(seeded);
        expect(allServerLogs).not.toContain('seeded-api-key-999');
    });
});

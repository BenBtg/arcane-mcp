import { describe, expect, it } from 'vitest';
import { COMMANDS, isCommand, runAsync } from '../src/cli.js';

describe('cli entry', () => {
    it('accepts the contract commands', () => {
        expect(COMMANDS).toEqual(['serve', 'check', 'tools', 'permissions', 'version']);
        for (const command of COMMANDS) {
            expect(isCommand(command)).toBe(true);
        }
    });

    it('rejects unknown commands and arguments', () => {
        expect(isCommand('deploy')).toBe(false);
        expect(isCommand(undefined)).toBe(false);
    });

    it('reports the usage for a missing command', async () => {
        const result = await runAsync([]);
        expect(result.exitCode).toBe(1);
        expect(result.stderr).toContain(
            'Usage: arcane-mcp <serve|check|tools|permissions|version>',
        );
    });

    it('prints server version and pinned Arcane version for version / --version without config (T074)', async () => {
        for (const flag of ['version', '--version']) {
            const result = await runAsync([flag], { env: {} });
            expect(result.exitCode).toBe(0);
            expect(result.stdout).toMatch(/^arcane-mcp 0\.1\.0 \(Arcane pin v3\.4\.0\)$/);
            expect(result.stderr).toBeUndefined();
        }
    });

    it('lists 28 tools under the default read-only preset (T029)', async () => {
        const result = await runAsync(['tools'], {
            env: {
                ARCANE_URL: 'http://127.0.0.1:9999',
                ARCANE_API_KEY: 'test-key-value',
            },
        });
        expect(result.exitCode).toBe(0);
        const lines = (result.stdout ?? '').split('\n').filter(Boolean);
        expect(lines).toHaveLength(28);
    });

    it('prints sorted required Arcane permissions for enabled tools (T030)', async () => {
        const result = await runAsync(['permissions'], {
            env: {
                ARCANE_URL: 'http://127.0.0.1:9999',
                ARCANE_API_KEY: 'test-key-value',
                ARCANE_TOOL_PRESET: 'read-only',
            },
        });
        expect(result.exitCode).toBe(0);
        const lines = (result.stdout ?? '').split('\n').filter(Boolean);
        expect(lines).toEqual([...lines].sort());
        expect(lines).toContain('containers:list');
        expect(lines).toContain('projects:read');
        expect(lines).not.toContain('projects:delete');
    });
});

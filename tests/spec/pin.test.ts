import { describe, expect, it } from 'vitest';
import path from 'node:path';
import {
    parsePin,
    loadPinnedArtifacts,
    permissionAllowlist,
} from '../../src/spec/pin.js';

const SPEC_DIR = path.resolve(process.cwd(), 'spec');

describe('parsePin', () => {
    it('parses a well-formed PIN', () => {
        const pin = parsePin('version=v3.4.0\ncommit=576a007a4c68e72b590921466a7cc4d9bc592f1b\ngenerated=2026-12-19\n');
        expect(pin).toEqual({
            version: 'v3.4.0',
            commit: '576a007a4c68e72b590921466a7cc4d9bc592f1b',
            generated: '2026-12-19',
        });
    });

    it('rejects malformed entries with fixed safe messages', () => {
        expect(() => parsePin('version=3.4.0\n')).toThrow('Malformed PIN version.');
        expect(() => parsePin('version=v3.4.0\ncommit=ZZZZ\n')).toThrow('Malformed PIN commit.');
        expect(() => parsePin('version=v3.4.0\ncommit=576a007\ngenerated=19-12-2026\n')).toThrow(
            'Malformed PIN generated date.',
        );
        expect(() => parsePin('nonsense\n')).toThrow('Malformed PIN entry.');
        expect(() => parsePin('')).toThrow('Malformed PIN version.');
    });
});

describe('loadPinnedArtifacts', () => {
    it('loads the vendored artefacts and agrees with the pin (T005)', async () => {
        const artifacts = await loadPinnedArtifacts(SPEC_DIR);
        expect(artifacts.pin.version).toBe('v3.4.0');
        expect(artifacts.openapi.info.version).toBe('3.4.0');
        expect(Object.keys(artifacts.openapi.paths ?? {}).length).toBeGreaterThan(0);
        expect(Object.keys(artifacts.permissions).length).toBeGreaterThan(0);
        expect(Object.keys(artifacts.actionPermissions).length).toBeGreaterThan(0);
        for (const permissions of Object.values(artifacts.permissions)) {
            expect(permissions.every((item) => typeof item === 'string')).toBe(true);
        }
    });

    it('builds a permission allowlist covering both maps', () => {
        // The allowlist is used synchronously in error handling; exercise it
        // against a minimal synthetic shape.
        const allowlist = permissionAllowlist({
            pin: { version: 'v0.0.0', commit: 'abc1234', generated: '2026-01-01' },
            openapi: { info: {} },
            permissions: { 'list-containers': ['containers:list', 'containers:read'] },
            actionPermissions: {
                'project-action': {
                    parameter: 'action',
                    actions: { up: 'projects:deploy', down: 'projects:delete' },
                },
            },
        });
        expect([...allowlist].sort()).toEqual([
            'containers:list',
            'containers:read',
            'projects:delete',
            'projects:deploy',
        ]);
    });
});
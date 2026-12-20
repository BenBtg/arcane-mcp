import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOGUE_BY_NAME } from '../../src/catalogue.js';
import {
    buildBoundedResult,
    canonicalJson,
    renderText,
    utf8Bytes,
    validateOutputBudget,
} from '../../src/result/canonical.js';
import { loadPinnedArtifacts, permissionAllowlist } from '../../src/spec/pin.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

describe('canonical result, human rendering and output budgets (T027, T071)', () => {
    it('sorts object keys by Unicode code point and leaves slashes unescaped', () => {
        expect(canonicalJson({ b: 1, a: 'x/y' })).toBe('{"a":"x/y","b":1}');
        expect(() => canonicalJson({ x: 1.5 })).toThrow();
    });

    it('truncates list items cleanly, updating shown while keeping total unchanged', () => {
        const items = Array.from({ length: 10 }, (_, i) => ({
            id: `id-${String(i)}`,
            name: `container-${String(i).padStart(2, '0')}`,
            status: 'running',
        }));
        const { result, text } = buildBoundedResult({
            tool: 'environment_list',
            outcome: 'success',
            data: { items, shown: items.length, total: 100 },
            maxBytes: 260,
            direction: 'oldest',
        });
        expect(result.truncated).toBe(true);
        expect(result.warnings).toContain('truncated');
        expect(result.data['total']).toBe(100);
        const kept = result.data['items'] as unknown[];
        expect(kept.length).toBeLessThan(10);
        expect(result.data['shown']).toBe(kept.length);
        expect(utf8Bytes(text)).toBeLessThanOrEqual(260);
        expect(utf8Bytes(canonicalJson(result))).toBeLessThanOrEqual(260);
        expect(text).toBe(renderText(result));
    });

    it('never splits UTF-8 multi-byte scalars during string truncation (oldest and newest)', () => {
        const repeated = '😀'.repeat(100);
        for (const direction of ['oldest', 'newest'] as const) {
            const { result, text } = buildBoundedResult({
                tool: 'container_logs',
                outcome: 'success',
                data: { text: repeated },
                warnings: ['best-effort'],
                maxBytes: 260,
                direction,
            });
            expect(result.truncated).toBe(true);
            const logText = String(result.data['text']);
            expect(logText.includes('\uFFFD')).toBe(false);
            expect(utf8Bytes(text)).toBeLessThanOrEqual(260);
            expect(utf8Bytes(canonicalJson(result))).toBeLessThanOrEqual(260);
        }
    });

    it('enforces exact mandatory skeleton startup budgets (T071)', async () => {
        const artifacts = await loadPinnedArtifacts(path.join(REPO_ROOT, 'spec'));
        const allowlist = permissionAllowlist(artifacts);

        // container_logs boundary: 218 fails, 219 passes
        const logsTool = [CATALOGUE_BY_NAME.get('container_logs')!];
        expect(() =>
            validateOutputBudget(logsTool, allowlist, {
                logOutputBytes: 218,
                toolOutputBytes: 262144,
            }),
        ).toThrow();
        expect(() =>
            validateOutputBudget(logsTool, allowlist, {
                logOutputBytes: 219,
                toolOutputBytes: 262144,
            }),
        ).not.toThrow();

        // project_deploy (317), project_destroy (364), container_delete (408)
        for (const [name, minBytes] of [
            ['project_deploy', 317],
            ['project_destroy', 364],
            ['container_delete', 408],
        ] as const) {
            const tool = [CATALOGUE_BY_NAME.get(name)!];
            expect(() =>
                validateOutputBudget(tool, allowlist, {
                    logOutputBytes: 262144,
                    toolOutputBytes: minBytes - 1,
                }),
            ).toThrow();
            expect(() =>
                validateOutputBudget(tool, allowlist, {
                    logOutputBytes: 262144,
                    toolOutputBytes: minBytes,
                }),
            ).not.toThrow();
        }
    });
});

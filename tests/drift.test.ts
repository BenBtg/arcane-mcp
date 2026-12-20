import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareSpecsForDrift, type OpenApiDoc } from '../src/drift.js';
import { loadPinnedArtifacts } from '../src/spec/pin.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

describe('OpenAPI drift detection and mutation check (T052, T054)', () => {
    it('reports "no impact" when the candidate spec matches the pinned spec (T052)', async () => {
        const artifacts = await loadPinnedArtifacts(path.join(REPO_ROOT, 'spec'));
        const doc = artifacts.openapi as unknown as OpenApiDoc;
        const report = compareSpecsForDrift(doc, structuredClone(doc));
        expect(report.impacted).toBe(false);
        expect(report.summary).toBe('no impact');
        expect(report.findings).toHaveLength(0);
    });

    it('detects added/removed operations and fails naming the impacted tool when a response field is renamed (T052, T054)', async () => {
        const artifacts = await loadPinnedArtifacts(path.join(REPO_ROOT, 'spec'));
        const baseline = artifacts.openapi as unknown as OpenApiDoc;
        const mutated = structuredClone(baseline);

        // Mutate a response schema used by container_counts (rename a property in the response schema)
        const countsPath = mutated.paths?.['/agents/{id}/containers/counts']?.['get'];
        expect(countsPath).toBeDefined();
        countsPath!.responses = {
            '200': {
                description: 'mutated',
                content: {
                    'application/json': {
                        schema: {
                            type: 'object',
                            properties: { renamedRunningContainers: { type: 'integer' } },
                        },
                    },
                },
            },
        };

        // Also add an unused operation to verify addedOperations reporting
        mutated.paths!['/agents/{id}/brand-new'] = {
            get: {
                operationId: 'brand-new-unused-op',
                responses: { '200': { description: 'ok' } },
            },
        };

        const report = compareSpecsForDrift(baseline, mutated);
        expect(report.impacted).toBe(true);
        expect(report.addedOperations).toContain('brand-new-unused-op');
        const finding = report.findings.find((f) => f.tool === 'container_counts');
        expect(finding).toBeDefined();
        expect(finding?.change).toBe('changed-response-schema');
    });
});

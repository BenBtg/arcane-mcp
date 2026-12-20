import { describe, expect, it } from 'vitest';
import { loadFixtures, materializeAll, validateFixtures } from '../lib/fixtures.mjs';

const root = new URL('../..', import.meta.url).pathname;
const fixtures = await loadFixtures(root);
const scenarios = materializeAll(fixtures);
const byId = new Map(scenarios.map((s) => [s.id, s]));

describe('fixture loading', () => {
    it('finds the shared fixtures consistent', () => {
        expect(validateFixtures(fixtures)).toEqual([]);
    });

    it('materializes one scenario per baseline and edge entry with unique IDs', () => {
        expect(scenarios).toHaveLength(
            fixtures.baseline.scenarios.length + fixtures.edges.scenarios.length,
        );
        expect(new Set(scenarios.map((s) => s.id)).size).toBe(scenarios.length);
    });

    it('reports a broken edge reference', () => {
        const broken = structuredClone(fixtures);
        broken.edges.scenarios.push({ id: 'broken', base: 'no-such-base', expected: {} });
        broken.edges.scenarios.push({
            id: 'broken-pointer',
            base: 'container_get-success',
            removeFromExchangeResponse: { exchange: 0, pointer: '/nope' },
            expected: {},
        });
        const problems = validateFixtures(broken);
        expect(problems.some((p) => p.includes('no-such-base'))).toBe(true);
        expect(problems.some((p) => p.startsWith('broken-pointer'))).toBe(true);
    });
});

describe('edge materialization', () => {
    it('unsets a setting given as null and remembers it', () => {
        const s = byId.get('environment-duplicate-name');
        expect(s.settings.ARCANE_DEFAULT_ENVIRONMENT).toBeUndefined();
        expect(s.unset.has('ARCANE_DEFAULT_ENVIRONMENT')).toBe(true);
    });

    it('rebuilds the environment discovery response with derived pagination', () => {
        const env = byId
            .get('environment-duplicate-name')
            .auxiliary.find((a) => a.request.operationId === 'listEnvironments');
        expect(env.responses[0].json.pagination).toEqual({
            currentPage: 1,
            hasNextPage: false,
            itemsPerPage: 20,
            totalItems: 2,
            totalPages: 1,
        });
    });

    it('expands retry responses, including references to baseline responses', () => {
        const s = byId.get('retry-get-then-success');
        const baseline = byId.get(
            fixtures.edges.scenarios.find((e) => e.id === 'retry-get-then-success').base,
        );
        expect(s.exchanges[0].responses).toHaveLength(2);
        expect(s.exchanges[0].responses[0].status).toBe(503);
        expect(s.exchanges[0].responses[1]).toEqual(baseline.exchanges[0].responses[0]);
    });

    it('replaces response fields without touching the baseline scenario', () => {
        const s = byId.get('environment-url-removes-credential-components');
        expect(s.exchanges[0].responses[0].json.data.apiUrl).toContain('fixture-user');
        expect(byId.get('environment_get-success').exchanges[0].responses[0].json.data.apiUrl).toBe(
            'https://fixture.invalid/',
        );
    });

    it('turns stream lines into an NDJSON body and keeps the stream content type', () => {
        const r = byId.get('redeploy-stream-raw-progress-suppressed').exchanges[0].responses[0];
        expect(r.text).toBe('fixture-private-progress\n{"done":true}\n');
        expect(r.contentType).toBe('application/x-json-stream');
    });
});

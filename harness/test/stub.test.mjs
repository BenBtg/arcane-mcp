// End-to-end check of the harness against the stub variant: the harness must pass what the
// stub implements faithfully, fail what it gets wrong, and account for every scenario.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runConformance } from '../lib/conformance.mjs';
import { checkReportInvariants } from '../lib/report.mjs';

const root = new URL('../..', import.meta.url).pathname;
const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js').default;
const schema = JSON.parse(
    readFileSync(
        new URL(
            '../../specs/001-arcane-mcp-v1/contracts/fixtures/conformance-report.schema.json',
            import.meta.url,
        ),
        'utf8',
    ),
);
const validateReport = new Ajv2020({ strict: false }).compile(schema);
const sha = '0'.repeat(40);

async function run(transport, selection) {
    return runConformance({
        root,
        command: [process.execPath, 'harness/stub/stub-server.mjs'],
        cwd: root,
        transport,
        variant: { id: 'stub', revision: sha, dirty: false, executableLabel: 'harness-stub' },
        fixtureRevision: sha,
        selection,
        concurrency: 4,
        timeouts: { startup: 5000, call: 10000 },
    });
}

const statusOf = (report) => Object.fromEntries(report.results.map((r) => [r.scenario, r]));

describe('harness against the stub over stdio', async () => {
    const report = await run('stdio', [
        'environment_list-success',
        'container_counts-success',
        'image_list-success',
        'http-unauthorized-requests',
        'tls-self-signed-rejected-by-default',
        'logs-masking-before-truncation',
        'config-rejects-missing-arcane-key',
    ]);
    const results = statusOf(report);

    it('produces a schema-valid report covering every scenario', () => {
        expect(validateReport(report), JSON.stringify(validateReport.errors)).toBe(true);
        expect(
            checkReportInvariants(
                report,
                report.results.map((r) => r.scenario),
            ),
        ).toEqual([]);
        expect(report.results).toHaveLength(692);
    });

    it('passes faithfully implemented tools', () => {
        expect(results['environment_list-success'].status).toBe('pass');
        expect(results['container_counts-success'].status).toBe('pass');
    });

    it('passes a startup refusal the stub enforces', () => {
        expect(results['config-rejects-missing-arcane-key'].status).toBe('pass');
    });

    it('fails a tool the stub does not implement', () => {
        expect(results['image_list-success']).toMatchObject({
            status: 'fail',
            reasonCodes: expect.arrayContaining(['result-mismatch']),
        });
    });

    it('marks other-transport, unsupported and unselected scenarios as not run', () => {
        expect(results['http-unauthorized-requests'].reasonCodes).toEqual(['not-applicable']);
        expect(results['tls-self-signed-rejected-by-default'].reasonCodes).toEqual(['unsupported']);
        expect(results['container_get-success'].reasonCodes).toEqual(['not-selected']);
    });

    it('plans one subcase per byte split and never passes the unverified splits', () => {
        const r = results['logs-masking-before-truncation'];
        expect(r.subcases).toBeGreaterThan(1000);
        expect(r.status).not.toBe('pass');
    });
});

describe('harness against the stub over HTTP', async () => {
    const report = await run('http', [
        'environment_list-success',
        'http-unauthorized-requests',
        'origin-*',
        'http-auth-rejects-*',
    ]);
    const results = statusOf(report);

    it('drives tool calls over Streamable HTTP', () => {
        expect(results['environment_list-success'].status).toBe('pass');
    });

    it('checks bearer authentication, Origin gating and preflight with raw requests', () => {
        const probed = report.results.filter(
            (r) => r.scenario.startsWith('origin-') || r.scenario.startsWith('http-auth-rejects-'),
        );
        expect(probed.length).toBeGreaterThan(20);
        expect(probed.filter((r) => r.status !== 'pass')).toEqual([]);
        expect(results['http-unauthorized-requests'].status).toBe('pass');
    });
});

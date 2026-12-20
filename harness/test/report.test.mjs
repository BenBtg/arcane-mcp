import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildReport, checkReportInvariants, scenarioResult } from '../lib/report.mjs';
import { classifyResidual, cliToolSets, mcpDispatched } from '../lib/assertions.mjs';
import { parseResponse, headerValues } from '../lib/http-probe.mjs';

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
export const validateReport = new Ajv2020({ strict: false }).compile(schema);

const sha = 'a'.repeat(40);

describe('report', () => {
    it('aggregates subcases: any failure fails, otherwise any not-run is not-run', () => {
        expect(
            scenarioResult('a', [
                { status: 'pass', reasonCodes: [] },
                { status: 'not-run', reasonCodes: ['unsupported'] },
            ]),
        ).toMatchObject({
            status: 'not-run',
            reasonCodes: ['unsupported'],
            subcases: 2,
            notRunSubcases: 1,
        });
        expect(
            scenarioResult('b', [
                { status: 'fail', reasonCodes: ['timeout'] },
                { status: 'not-run', reasonCodes: ['unsupported'] },
            ]).status,
        ).toBe('fail');
        expect(scenarioResult('c', [{ status: 'pass', reasonCodes: [] }]).reasonCodes).toEqual([]);
    });

    it('builds a schema-valid report whose invariants hold', () => {
        const results = [
            scenarioResult('a', [{ status: 'pass', reasonCodes: [] }]),
            scenarioResult('b', [{ status: 'fail', reasonCodes: ['result-mismatch'] }]),
        ];
        const report = buildReport({
            variant: { id: 'x', revision: sha, dirty: false, executableLabel: 'x' },
            fixtureRevision: sha,
            transport: 'stdio',
            results,
        });
        expect(validateReport(report)).toBe(true);
        expect(checkReportInvariants(report, ['a', 'b'])).toEqual([]);
        expect(report.summary).toEqual({ pass: 1, fail: 1, notRun: 0 });
    });

    it('detects missing scenarios and inconsistent counts', () => {
        const report = buildReport({
            variant: { id: 'x', revision: sha, dirty: false, executableLabel: 'x' },
            fixtureRevision: sha,
            transport: 'http',
            results: [scenarioResult('a', [{ status: 'pass', reasonCodes: [] }])],
        });
        report.summary.fail = 3;
        const problems = checkReportInvariants(report, ['a', 'b']);
        expect(problems).toContain('missing result b');
        expect(problems).toContain('summary counts do not match results');
    });
});

describe('assertion helpers', () => {
    it('reads CLI check tool sets from one-line-per-tool output', () => {
        const catalogue = new Map([
            ['version_get', 'read'],
            ['container_get', 'read'],
            ['container_get_x', 'read'],
        ]);
        const sets = cliToolSets(
            'version_get: ok\ncontainer_get: not-checked (requires input)\n',
            catalogue,
        );
        expect([...sets.checkedTools]).toEqual(['version_get']);
        expect([...sets.notCheckedTools]).toEqual(['container_get']);
    });

    it('treats a JSON-RPC response body as evidence of MCP dispatch', () => {
        expect(
            mcpDispatched({
                status: 200,
                headers: [],
                body: '{"jsonrpc":"2.0","id":1,"result":{}}',
            }),
        ).toBe(true);
        expect(
            mcpDispatched({
                status: 200,
                headers: [],
                body: 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{}}\n\n',
            }),
        ).toBe(true);
        expect(mcpDispatched({ status: 401, headers: [], body: '' })).toBe(false);
    });

    it('classifies residual exposure without storing the probe', () => {
        const probe = { full: 'abc%2Ddef', fragments: ['abc', 'def'] };
        expect(classifyResidual('x abc%2Ddef', probe)).toBe('visible');
        expect(classifyResidual('x abc', probe)).toBe('partial');
        expect(classifyResidual('[REDACTED]', probe)).toBe('masked');
        expect(classifyResidual('nothing', probe)).toBe('not-observed');
    });

    it('keeps duplicate response header fields from a raw HTTP response', () => {
        const r = parseResponse(
            Buffer.from(
                'HTTP/1.1 401 Unauthorized\r\nVary: Origin\r\nVary: Accept\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nok\r\n0\r\n\r\n',
            ),
        );
        expect(r.status).toBe(401);
        expect(headerValues(r, 'vary')).toEqual(['Origin', 'Accept']);
        expect(r.body).toBe('ok');
    });
});

describe('HTTP port reservation', () => {
    it('never hands the same port to two concurrent scenarios and stays below ephemeral ranges', async () => {
        const { reservePort, releasePort } = await import('../lib/variant.mjs');
        const ports = await Promise.all(Array.from({ length: 16 }, () => reservePort()));
        expect(new Set(ports).size).toBe(16);
        expect(ports.every((p) => p >= 20000 && p <= 29999)).toBe(true);
        ports.forEach(releasePort);
    });
});

describe('CLI argument validation', () => {
    const { execFileSync } = require('node:child_process');
    const cli = (args) => {
        try {
            execFileSync(process.execPath, ['harness/run.mjs', ...args], {
                cwd: new URL('../..', import.meta.url).pathname,
                stdio: 'pipe',
            });
            return 0;
        } catch (error) {
            return error.status;
        }
    };
    const base = ['--variant', 'x', '--label', 'x', '--select', 'none'];

    it('rejects non-numeric options and an invalid revision override with a usage error', () => {
        expect(cli([...base, '--concurrency', 'NaN', '--', 'true'])).toBe(2);
        expect(cli([...base, '--call-timeout', 'soon', '--', 'true'])).toBe(2);
        expect(cli([...base, '--variant-revision', 'local', '--', 'true'])).toBe(2);
    });
});

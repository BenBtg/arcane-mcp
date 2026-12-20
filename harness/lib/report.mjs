// Conformance report assembly and the cross-field invariants that JSON Schema cannot express.
// Contract: specs/001-arcane-mcp-v1/contracts/fixtures/conformance-report.md.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

export const REPORT_FORMAT = 'arcane-mcp-conformance-v1';
export const REVISION = /^([0-9a-f]{40}|[0-9a-f]{64})$/;

let schemaValidator;
/** Validate a report against conformance-report.schema.json (needs the repo's ajv). */
export function validateReportSchema(root, report) {
    if (!schemaValidator) {
        const require = createRequire(path.join(root, 'package.json'));
        const Ajv2020 = require('ajv/dist/2020.js').default ?? require('ajv/dist/2020.js');
        const file = path.join(
            root,
            'specs/001-arcane-mcp-v1/contracts/fixtures/conformance-report.schema.json',
        );
        schemaValidator = new Ajv2020({ strict: false }).compile(
            JSON.parse(readFileSync(file, 'utf8')),
        );
    }
    return schemaValidator(report);
}

/** Aggregate subcase verdicts into one result entry. */
export function scenarioResult(id, subcases, residualExposure) {
    const failed = subcases.filter((s) => s.status === 'fail');
    const notRun = subcases.filter((s) => s.status === 'not-run');
    const status = failed.length ? 'fail' : notRun.length ? 'not-run' : 'pass';
    const source = status === 'fail' ? failed : status === 'not-run' ? notRun : [];
    const reasonCodes = [...new Set(source.flatMap((s) => s.reasonCodes))];
    const entry = {
        scenario: id,
        status,
        reasonCodes,
        subcases: subcases.length,
        failedSubcases: failed.length,
        notRunSubcases: notRun.length,
    };
    if (residualExposure !== undefined) entry.residualExposure = residualExposure;
    return entry;
}

export function buildReport({ variant, fixtureRevision, transport, results, configuration }) {
    const summary = { pass: 0, fail: 0, notRun: 0 };
    for (const r of results) {
        if (r.status === 'pass') summary.pass++;
        else if (r.status === 'fail') summary.fail++;
        else summary.notRun++;
    }
    const report = {
        format: REPORT_FORMAT,
        variant,
        fixtureRevision,
        transport,
        platform: {
            os: `${os.platform()} ${os.release()}`,
            architecture: os.arch(),
            runtime: `node ${process.version}`,
        },
        results,
        summary,
    };
    if (configuration && Object.keys(configuration).length) report.configuration = configuration;
    return report;
}

/** Invariants from conformance-report.md; returns problems (empty when the report is sound). */
export function checkReportInvariants(report, scenarioIds) {
    const problems = [];
    const seen = new Set();
    for (const r of report.results) {
        if (seen.has(r.scenario)) problems.push(`duplicate result ${r.scenario}`);
        seen.add(r.scenario);
        if (r.failedSubcases + r.notRunSubcases > r.subcases)
            problems.push(`${r.scenario}: subcase counts exceed total`);
        const expectedStatus = r.failedSubcases ? 'fail' : r.notRunSubcases ? 'not-run' : 'pass';
        if (r.status !== expectedStatus)
            problems.push(`${r.scenario}: status does not follow subcases`);
        if (r.status === 'pass' && r.reasonCodes.length)
            problems.push(`${r.scenario}: pass with reasons`);
        if (r.status !== 'pass' && !r.reasonCodes.length)
            problems.push(`${r.scenario}: missing reason`);
    }
    for (const id of scenarioIds) if (!seen.has(id)) problems.push(`missing result ${id}`);
    for (const id of seen) if (!scenarioIds.includes(id)) problems.push(`unknown result ${id}`);
    const counts = { pass: 0, fail: 0, notRun: 0 };
    for (const r of report.results) counts[r.status === 'not-run' ? 'notRun' : r.status]++;
    if (
        counts.pass !== report.summary.pass ||
        counts.fail !== report.summary.fail ||
        counts.notRun !== report.summary.notRun
    ) {
        problems.push('summary counts do not match results');
    }
    return problems;
}

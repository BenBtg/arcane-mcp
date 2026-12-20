#!/usr/bin/env node
// Shared conformance harness CLI. Runs every baseline and edge fixture against one variant over
// one transport and writes a conformance report. See harness/README.md.
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runConformance } from './lib/conformance.mjs';
import { REVISION, checkReportInvariants, validateReportSchema } from './lib/report.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const USAGE = `Usage: node harness/run.mjs --variant <id> --label <name> --transport stdio|http
       [--cwd <dir>] [--out <report.json>] [--select <id|prefix*>,...] [--concurrency <n>]
       [--startup-timeout <ms>] [--call-timeout <ms>] [--variant-revision <sha>] -- <command...>

The command is started with "serve" (or "check" for CLI scenarios) appended.`;

function git(cwd, args) {
    try {
        return execFileSync('git', args, {
            cwd,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        return undefined;
    }
}

async function main() {
    const separator = process.argv.indexOf('--');
    const flags = separator < 0 ? process.argv.slice(2) : process.argv.slice(2, separator);
    const command = separator < 0 ? [] : process.argv.slice(separator + 1);
    const { values } = parseArgs({
        args: flags,
        options: {
            variant: { type: 'string' },
            label: { type: 'string' },
            transport: { type: 'string', default: 'stdio' },
            cwd: { type: 'string' },
            out: { type: 'string' },
            select: { type: 'string' },
            concurrency: { type: 'string', default: '4' },
            'startup-timeout': { type: 'string', default: '10000' },
            'call-timeout': { type: 'string', default: '30000' },
            'variant-revision': { type: 'string' },
            help: { type: 'boolean' },
        },
    });
    if (
        values.help ||
        !values.variant ||
        !values.label ||
        command.length === 0 ||
        !['stdio', 'http'].includes(values.transport)
    ) {
        process.stderr.write(`${USAGE}\n`);
        process.exitCode = 2;
        return;
    }
    const numbers = {};
    for (const key of ['concurrency', 'startup-timeout', 'call-timeout']) {
        const value = Number(values[key]);
        if (!/^\d+$/.test(values[key]) || !Number.isSafeInteger(value) || value < 1) {
            process.stderr.write(`--${key} must be a positive integer\n${USAGE}\n`);
            process.exitCode = 2;
            return;
        }
        numbers[key] = value;
    }
    if (values['variant-revision'] !== undefined && !REVISION.test(values['variant-revision'])) {
        process.stderr.write(
            `--variant-revision must be a full 40- or 64-character lowercase hex SHA\n${USAGE}\n`,
        );
        process.exitCode = 2;
        return;
    }
    const cwd = path.resolve(values.cwd ?? process.cwd());
    const revision = values['variant-revision'] ?? git(cwd, ['rev-parse', 'HEAD']);
    const fixtureRevision = git(root, ['rev-parse', 'HEAD']);
    if (!revision || !fixtureRevision)
        throw new Error('variant and fixture checkouts must be git revisions');
    const dirty = (git(cwd, ['status', '--porcelain']) ?? '') !== '';

    let done = 0;
    const report = await runConformance({
        root,
        command,
        cwd,
        transport: values.transport,
        variant: { id: values.variant, revision, dirty, executableLabel: values.label },
        fixtureRevision,
        selection: values.select
            ? values.select
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
            : [],
        concurrency: Number(values.concurrency),
        timeouts: {
            startup: Number(values['startup-timeout']),
            call: Number(values['call-timeout']),
        },
        onResult: (r) => {
            done++;
            if (r.status !== 'not-run' || !r.reasonCodes.includes('not-selected')) {
                process.stderr.write(
                    `[${done}] ${r.status.padEnd(7)} ${r.scenario}${r.reasonCodes.length ? ` (${r.reasonCodes.join(', ')})` : ''}\n`,
                );
            }
        },
    });
    const ids = report.results.map((r) => r.scenario);
    const problems = checkReportInvariants(report, ids);
    if (problems.length) throw new Error(`report invariants failed: ${problems.join('; ')}`);
    if (!validateReportSchema(root, report))
        throw new Error('report does not match conformance-report.schema.json');
    const json = `${JSON.stringify(report, null, 2)}\n`;
    if (values.out) await writeFile(values.out, json, 'utf8');
    else process.stdout.write(json);
    const { pass, fail, notRun } = report.summary;
    process.stderr.write(`pass ${pass}, fail ${fail}, not run ${notRun}\n`);
    process.exitCode = fail > 0 ? 1 : 0;
}

main().catch((error) => {
    process.stderr.write(`harness error: ${error.message}\n`);
    process.exitCode = 2;
});

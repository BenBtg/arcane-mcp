// Orchestrates a full conformance run: selection, applicability, subcase planning,
// execution and report assembly.
import { loadCatalogue, loadInputTemplates } from './catalogue.mjs';
import { assess } from './assertions.mjs';
import { loadFixtures, materializeAll, validateFixtures } from './fixtures.mjs';
import { buildReport, checkReportInvariants, scenarioResult } from './report.mjs';
import { runScenario } from './runner.mjs';

/** Does `id` match the selection (exact IDs or `prefix*` patterns)? Empty selection = all. */
export function selected(id, selection) {
    if (!selection || selection.length === 0) return true;
    return selection.some((pattern) =>
        pattern.endsWith('*') ? id.startsWith(pattern.slice(0, -1)) : id === pattern,
    );
}

/** Byte length of the selected exchange's replaced body, for split subcase planning. */
function splitBodyLength(scenario) {
    const response = scenario.exchanges[scenario.selectedExchange]?.responses[0];
    if (!response) return 0;
    if (response.rawBytesHex !== undefined) return response.rawBytesHex.length / 2;
    if (response.text !== undefined) return Buffer.byteLength(response.text, 'utf8');
    return Buffer.byteLength(JSON.stringify(response.json ?? null), 'utf8');
}

/** Reason a whole scenario cannot run in this harness version, if any. */
export function unsupportedFeature(scenario) {
    if (scenario.mockTls) return 'mock TLS';
    if (scenario.faults) return 'audit sink fault injection';
    return undefined;
}

/**
 * @param {{ root: string, command: string[], cwd: string, transport: 'stdio'|'http',
 *   variant: object, fixtureRevision: string, selection?: string[], concurrency?: number,
 *   timeouts?: { startup: number, call: number }, onResult?: (r) => void }} options
 */
export async function runConformance(options) {
    const fixtures = await loadFixtures(options.root);
    const problems = validateFixtures(fixtures);
    if (problems.length) throw new Error(`fixtures are inconsistent: ${problems.join('; ')}`);
    const scenarios = materializeAll(fixtures);
    const ctx = {
        root: options.root,
        catalogue: await loadCatalogue(options.root),
        templates: await loadInputTemplates(options.root),
    };
    const timeouts = options.timeouts ?? { startup: 10_000, call: 30_000 };
    const results = new Array(scenarios.length);

    const runOne = async (index) => {
        const scenario = scenarios[index];
        const explicit = scenario.settings.MCP_TRANSPORT;
        let entry;
        if (!selected(scenario.id, options.selection)) {
            entry = scenarioResult(scenario.id, [
                { status: 'not-run', reasonCodes: ['not-selected'] },
            ]);
        } else if (explicit !== undefined && explicit !== options.transport) {
            entry = scenarioResult(scenario.id, [
                { status: 'not-run', reasonCodes: ['not-applicable'] },
            ]);
        } else if (unsupportedFeature(scenario)) {
            entry = scenarioResult(scenario.id, [
                { status: 'not-run', reasonCodes: ['unsupported'] },
            ]);
        } else {
            const obs = await runScenario(scenario, {
                command: options.command,
                cwd: options.cwd,
                transport: options.transport,
                timeouts,
            });
            const verdict = assess(scenario, obs, ctx);
            const subcases = [verdict];
            if (scenario.splitAtEveryByteBoundary) {
                // The harness cannot yet guarantee that a split reaches the consumer as a real
                // chunk boundary, so every interior split is reported as not run.
                const interior = Math.max(0, splitBodyLength(scenario) - 1);
                for (let i = 0; i < interior; i++)
                    subcases.push({ status: 'not-run', reasonCodes: ['unsupported'] });
            }
            entry = scenarioResult(scenario.id, subcases, verdict.residualExposure);
        }
        results[index] = entry;
        options.onResult?.(entry);
    };

    let next = 0;
    const workers = Array.from({ length: Math.max(1, options.concurrency ?? 4) }, async () => {
        while (next < scenarios.length) await runOne(next++);
    });
    await Promise.all(workers);
    const report = buildReport({
        variant: options.variant,
        fixtureRevision: options.fixtureRevision,
        transport: options.transport,
        results,
        configuration: options.configuration,
    });
    // Check coverage against the materialized fixture set, not the report's own entries.
    const invariantProblems = checkReportInvariants(
        report,
        scenarios.map((s) => s.id),
    );
    if (invariantProblems.length) {
        throw new Error(`report invariants failed: ${invariantProblems.join('; ')}`);
    }
    return report;
}

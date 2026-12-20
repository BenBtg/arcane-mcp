// Compare an observation from runner.mjs with a scenario's expectations. Each check maps a
// failure to one of the report's fixed reason categories. An expectation key this harness does
// not implement makes the subcase `not-run` (reason `unsupported`); it is never passed silently.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ANNOTATIONS, inputSchemaMatches, materializeTemplate } from './catalogue.mjs';
import { canonicalJson, deepEqual, isSubset, renderText, resolvePointer } from './canonical.mjs';
import { headerValues } from './http-probe.mjs';
import { effectiveSettings, publishedName } from './runner.mjs';

const VERSION_MISMATCH = 'Arcane server version differs from the pin.';
const VERSION_UNAVAILABLE = 'Arcane server version could not be checked.';
const TLS_INSECURE = 'TLS certificate verification is disabled for Arcane.';
const PREFLIGHT_HEADERS =
    'accept, authorization, content-type, mcp-protocol-version, mcp-session-id';

/** Keys that only describe the scenario for readers; nothing to assert. */
const INFORMATIONAL = new Set(['minimumResult']);

let canonicalValidator;
function validateCanonical(root, value) {
    if (!canonicalValidator) {
        const require = createRequire(path.join(root, 'package.json'));
        const Ajv2020 = require('ajv/dist/2020.js').default ?? require('ajv/dist/2020.js');
        const schema = JSON.parse(
            readFileSync(
                path.join(root, 'specs/001-arcane-mcp-v1/contracts/canonical-result.schema.json'),
                'utf8',
            ),
        );
        canonicalValidator = new Ajv2020({ strict: false, allErrors: false }).compile(schema);
    }
    return canonicalValidator(value);
}

const hasLoneSurrogate = (text) =>
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text);

function containsValue(node, value) {
    if (deepEqual(node, value)) return true;
    if (node === null || typeof node !== 'object') return false;
    return Object.values(node).some((child) => containsValue(child, value));
}

class Verdict {
    constructor() {
        this.reasons = new Set();
        this.notRun = new Set();
    }
    fail(reason) {
        this.reasons.add(reason);
    }
    check(ok, reason) {
        if (!ok) this.fail(reason);
    }
    unsupported() {
        this.notRun.add('unsupported');
    }
    get status() {
        if (this.reasons.size) return 'fail';
        if (this.notRun.size) return 'not-run';
        return 'pass';
    }
    get reasonCodes() {
        return this.reasons.size ? [...this.reasons] : [...this.notRun];
    }
}

/**
 * @returns {{ status: 'pass'|'fail'|'not-run', reasonCodes: string[], residualExposure?: string }}
 */
export function assess(scenario, obs, ctx) {
    const v = new Verdict();
    const expected = scenario.expected;
    if (obs.harnessError) {
        v.fail('harness-error');
        return { status: v.status, reasonCodes: v.reasonCodes };
    }

    const result = obs.call?.message?.result;
    const rpcError = obs.call?.message?.error;
    const structured = result?.structuredContent;
    const textItems = Array.isArray(result?.content) ? result.content : [];
    const text =
        textItems.length === 1 && textItems[0]?.type === 'text' ? textItems[0].text : undefined;
    const data = structured?.data;

    // ---- protocol and startup -------------------------------------------------------------
    v.check(obs.protocolErrors === 0, 'protocol-error');
    if (expected.startup !== undefined) {
        v.check(obs.startup === expected.startup, 'configuration-error');
    } else if (scenario.action !== 'cli-check' && obs.startup !== 'succeeded') {
        // The server never became ready: report that once instead of every downstream check.
        v.fail(obs.startup === undefined ? 'harness-error' : 'configuration-error');
        globalChecks(scenario, obs, v);
        return { status: v.status, reasonCodes: v.reasonCodes };
    }
    if (['call', 'discover-and-call'].includes(scenario.action) && obs.startup === 'succeeded') {
        if (obs.call?.timeout) v.fail('timeout');
        else if (!obs.call?.message) v.fail('protocol-error');
    }

    // ---- tool result ------------------------------------------------------------------------
    if (result) {
        v.check(text !== undefined, 'result-mismatch');
        if (structured === undefined || !validateCanonical(ctx.root, structured))
            v.fail('result-mismatch');
        else {
            v.check(structured.tool === scenario.tool, 'result-mismatch');
            let rendered;
            try {
                rendered = renderText(structured);
            } catch {
                rendered = undefined;
            }
            v.check(rendered !== undefined && rendered === text, 'text-structured-disagreement');
        }
    }
    const needResult = (key) => {
        if (!result) {
            if (key === 'isError' && rpcError) return false;
            v.fail(obs.call?.timeout ? 'timeout' : 'protocol-error');
            return false;
        }
        return true;
    };

    for (const [key, want] of Object.entries(expected)) {
        if (INFORMATIONAL.has(key)) continue;
        switch (key) {
            case 'isError':
                if (expected.inputUnicodeRejected && rpcError) break;
                if (needResult(key)) v.check((result.isError ?? false) === want, 'result-mismatch');
                break;
            case 'structuredContent':
                if (needResult(key)) v.check(deepEqual(structured, want), 'result-mismatch');
                break;
            case 'expectedText':
                if (needResult(key)) v.check(text === want, 'result-mismatch');
                break;
            case 'structuredSubset':
                if (needResult(key)) v.check(isSubset(want, structured), 'result-mismatch');
                break;
            case 'structuredAbsentPaths':
                if (needResult(key))
                    v.check(
                        want.every((p) => !resolvePointer(structured, p).found),
                        'result-mismatch',
                    );
                break;
            case 'semanticValues':
                if (needResult(key))
                    v.check(
                        want.every(({ value }) => containsValue(data, value)),
                        'result-mismatch',
                    );
                break;
            case 'shown':
                if (needResult(key)) v.check(data?.shown === want, 'result-mismatch');
                break;
            case 'total':
                if (needResult(key))
                    v.check(data?.total === (want === 'unknown' ? null : want), 'result-mismatch');
                break;
            case 'confirmedWrite':
                if (needResult(key))
                    v.check(
                        want ? data?.confirmed === true : data?.confirmed !== true,
                        'result-mismatch',
                    );
                break;
            case 'targetId':
                if (needResult(key)) v.check(data?.resourceId === want, 'result-mismatch');
                break;
            case 'observedState':
            case 'effectiveFlags':
            case 'deletionReadBack':
            case 'streamOutcome':
            case 'activityId':
            case 'progressEvents':
            case 'status':
            case 'permission':
            case 'messageCount':
            case 'processCount':
                if (needResult(key)) v.check(deepEqual(data?.[key], want), 'result-mismatch');
                break;
            case 'numericPid':
            case 'numericPpid': {
                const field = key === 'numericPid' ? 'pid' : 'ppid';
                if (needResult(key))
                    v.check(
                        Array.isArray(data?.processes) &&
                            data.processes.some((p) => p?.[field] === want),
                        'result-mismatch',
                    );
                break;
            }
            case 'state': {
                const outcome = {
                    unknown: 'confirmed-state-unknown',
                    'still-visible': 'still-visible',
                }[want];
                if (needResult(key))
                    v.check(
                        outcome !== undefined && structured?.outcome === outcome,
                        'result-mismatch',
                    );
                break;
            }
            case 'requiresBestEffortWarning':
                if (needResult(key))
                    v.check(
                        structured?.warnings?.includes('best-effort') === want,
                        'security-invariant',
                    );
                break;
            case 'requiresProjectManagedWarning':
                if (needResult(key))
                    v.check(
                        structured?.warnings?.includes('project-managed') === want,
                        'result-mismatch',
                    );
                break;
            case 'requiresIdSelection':
                if (needResult(key)) v.check(data?.errorKind === 'environment', 'result-mismatch');
                break;
            case 'sanitizedText':
                if (needResult(key))
                    v.check((data?.text ?? data?.composeContent) === want, 'security-invariant');
                break;
            case 'containsText': {
                const content = data?.text ?? data?.composeContent;
                if (needResult(key))
                    v.check(
                        typeof content === 'string' && want.every((t) => content.includes(t)),
                        'result-mismatch',
                    );
                break;
            }
            case 'validUtf8':
                if (needResult(key))
                    v.check(
                        !hasLoneSurrogate(text ?? '') &&
                            !hasLoneSurrogate(JSON.stringify(structured ?? null)),
                        'result-mismatch',
                    );
                break;
            case 'maxUtf8Bytes':
                if (needResult(key)) {
                    let structuredBytes = Infinity;
                    try {
                        structuredBytes = Buffer.byteLength(canonicalJson(structured), 'utf8');
                    } catch {
                        // non-canonical numbers fail the limit check
                    }
                    v.check(
                        Buffer.byteLength(text ?? '', 'utf8') <= want && structuredBytes <= want,
                        'result-mismatch',
                    );
                }
                break;
            case 'truncated':
                if (needResult(key)) v.check(structured?.truncated === want, 'result-mismatch');
                break;
            case 'nonemptyFirstLine':
                if (needResult(key))
                    v.check((text ?? '').split('\n')[0].length > 0, 'result-mismatch');
                break;
            case 'residualProbe':
                break; // classified below; descriptive only
            case 'inputUnicodeRejected': {
                const rejectedByProtocol = rpcError && [-32700, -32602].includes(rpcError.code);
                const rejectedByTool =
                    structured?.outcome === 'error' && data?.errorKind === 'validation';
                v.check(Boolean(rejectedByProtocol || rejectedByTool), 'result-mismatch');
                break;
            }

            // ---- Arcane requests -----------------------------------------------------------
            case 'targetRequests':
                v.check(obs.requests.target.length === want, 'request-mismatch');
                break;
            case 'mutatingRequests':
                v.check(obs.requests.mutating.length === want, 'request-mismatch');
                break;
            case 'readBackRequests':
                v.check(obs.requests.readBack.length === want, 'request-mismatch');
                break;
            case 'retryDelaysMs': {
                const attempts = obs.requests.target.filter(
                    (r) => r.exchange === scenario.selectedExchange,
                );
                const gaps = attempts.slice(1).map((r, i) => r.time - attempts[i].time);
                v.check(
                    gaps.length === want.length &&
                        gaps.every((gap, i) => gap >= want[i] - 25 && gap <= want[i] + 400),
                    'request-mismatch',
                );
                break;
            }

            // ---- audit ---------------------------------------------------------------------
            case 'auditRecords':
                v.check(obs.audit.length === want, 'audit-invariant');
                break;
            case 'auditFileRecords':
                v.check((obs.auditFileRecords?.length ?? 0) === want, 'audit-invariant');
                break;
            case 'auditOutcome':
                v.check(
                    obs.audit.length > 0 && obs.audit.at(-1).outcome === want,
                    'audit-invariant',
                );
                break;
            case 'auditFailureFlag':
                v.check(
                    obs.audit.length > 0 && (obs.audit.at(-1).auditFailure === true) === want,
                    'audit-invariant',
                );
                break;
            case 'auditChannel': {
                const primaryIsStdout = obs.transport === 'http';
                v.check(
                    want === (primaryIsStdout ? 'stdout' : 'stderr') && obs.audit.length > 0,
                    'audit-invariant',
                );
                break;
            }
            case 'processStopped':
                v.check(obs.processStopped === want, 'audit-invariant');
                break;

            // ---- discovery -----------------------------------------------------------------
            case 'listed': {
                const tools = obs.listed?.message?.result?.tools;
                if (!Array.isArray(tools)) v.fail('protocol-error');
                else
                    v.check(
                        tools.some((t) => t.name === publishedName(scenario)) === want,
                        'result-mismatch',
                    );
                break;
            }
            case 'listedTools': {
                const tools = obs.listed?.message?.result?.tools;
                const prefix = effectiveSettings(scenario).MCP_TOOL_PREFIX ?? '';
                if (!Array.isArray(tools)) v.fail('protocol-error');
                else {
                    const names = tools.map((t) => t.name);
                    const wantNames = want.map((n) => `${prefix}${n}`);
                    v.check(
                        names.length === new Set(names).size &&
                            deepEqual([...names].sort(), [...wantNames].sort()),
                        'result-mismatch',
                    );
                }
                break;
            }
            case 'discoveryAnnotations': {
                const tools = obs.listed?.message?.result?.tools ?? [];
                const prefix = effectiveSettings(scenario).MCP_TOOL_PREFIX ?? '';
                const ok = tools.every((t) => {
                    const cls = ctx.catalogue.get(t.name.slice(prefix.length));
                    const a = t.annotations ?? {};
                    return (
                        cls !== undefined &&
                        Object.entries(ANNOTATIONS[cls]).every(([k, val]) => a[k] === val)
                    );
                });
                v.check(!want || ok, 'result-mismatch');
                break;
            }
            case 'inputSchemasMatch': {
                const tools = obs.listed?.message?.result?.tools ?? [];
                const prefix = effectiveSettings(scenario).MCP_TOOL_PREFIX ?? '';
                const settings = effectiveSettings(scenario);
                const ok = tools.every((t) => {
                    const template = ctx.templates[t.name.slice(prefix.length)];
                    return (
                        template !== undefined &&
                        inputSchemaMatches(t.inputSchema, materializeTemplate(template, settings))
                    );
                });
                v.check(!want || ok, 'result-mismatch');
                break;
            }

            // ---- diagnostics ---------------------------------------------------------------
            case 'startupVersionDiagnostic': {
                const d = obs.stderrAtReady ?? '';
                const ok =
                    want === 'mismatch'
                        ? d.includes(VERSION_MISMATCH) && !d.includes(VERSION_UNAVAILABLE)
                        : want === 'unavailable'
                          ? d.includes(VERSION_UNAVAILABLE) && !d.includes(VERSION_MISMATCH)
                          : !d.includes(VERSION_MISMATCH) && !d.includes(VERSION_UNAVAILABLE);
                v.check(ok, 'result-mismatch');
                break;
            }
            case 'startupTlsWarning':
                v.check(obs.stderr.includes(TLS_INSECURE) === want, 'security-invariant');
                break;

            // ---- CLI check -----------------------------------------------------------------
            case 'exitCode':
                if (obs.cli?.timedOut) v.fail('timeout');
                else v.check(obs.cli?.exit?.code === want, 'result-mismatch');
                break;
            case 'checkedTools':
            case 'notCheckedTools': {
                const reported = cliToolSets(obs.stdout, ctx.catalogue);
                v.check(deepEqual([...reported[key]].sort(), [...want].sort()), 'result-mismatch');
                break;
            }
            case 'versionCheck': {
                const out = obs.stdout;
                if (want === 'failed') v.check(obs.cli?.exit?.code !== 0, 'result-mismatch');
                else {
                    const versions = connectedVersions(scenario);
                    v.check(
                        out.includes('3.4.2') && versions.every((ver) => out.includes(ver)),
                        'result-mismatch',
                    );
                }
                break;
            }

            // ---- HTTP --------------------------------------------------------------------
            case 'httpStatus':
                v.check(obs.probes[0]?.response?.status === want, 'security-invariant');
                if (want === 401)
                    v.check(wwwAuthenticateBearer(obs.probes[0]?.response), 'security-invariant');
                break;
            case 'httpAllowOrigin': {
                const values = obs.probes[0]?.response?.headers
                    ? headerValues(obs.probes[0].response, 'access-control-allow-origin')
                    : [];
                v.check(
                    want === null ? values.length === 0 : values.length === 1 && values[0] === want,
                    'security-invariant',
                );
                break;
            }
            case 'httpMcpDispatched':
                v.check(mcpDispatched(obs.probes[0]?.response) === want, 'security-invariant');
                break;
            case 'httpEmptyBody':
                v.check((obs.probes[0]?.response?.body === '') === want, 'security-invariant');
                break;
            case 'httpPreflightAllowed': {
                const r = obs.probes[0]?.response;
                const methods = r?.headers ? headerValues(r, 'access-control-allow-methods') : [];
                const allowHeaders = r?.headers
                    ? headerValues(r, 'access-control-allow-headers')
                    : [];
                v.check(
                    want
                        ? methods.length === 1 &&
                              methods[0] === 'POST' &&
                              allowHeaders.length === 1 &&
                              allowHeaders[0].toLowerCase() === PREFLIGHT_HEADERS
                        : methods.length === 0 && allowHeaders.length === 0,
                    'security-invariant',
                );
                break;
            }
            case 'unauthenticatedRejected':
            case 'invalidTokenRejected': {
                const probe = obs.probes.find(
                    (p) => p.kind === (key === 'unauthenticatedRejected' ? 'missing' : 'invalid'),
                );
                const rejected =
                    probe?.response?.status === 401 &&
                    wwwAuthenticateBearer(probe.response) &&
                    !mcpDispatched(probe.response);
                v.check(rejected === want, 'security-invariant');
                break;
            }

            case 'mustNotContain':
                break; // combined with the global markers below
            case 'startup':
                break; // checked with protocol and startup above
            default:
                v.unsupported();
        }
    }

    // ---- Vary and other HTTP invariants for Origin probes ---------------------------------
    if (scenario.action === 'http-origin' && obs.probes[0]?.response?.headers) {
        const vary = headerValues(obs.probes[0].response, 'vary').join(',').toLowerCase();
        v.check(
            vary
                .split(',')
                .map((s) => s.trim())
                .includes('origin'),
            'security-invariant',
        );
        if (scenario.httpProbe.method === 'OPTIONS') {
            const parts = vary.split(',').map((s) => s.trim());
            v.check(
                parts.includes('access-control-request-method') &&
                    parts.includes('access-control-request-headers'),
                'security-invariant',
            );
        }
    }

    globalChecks(scenario, obs, v);

    const residualExposure = expected.residualProbe
        ? classifyResidual(data?.text, expected.residualProbe)
        : undefined;
    return { status: v.status, reasonCodes: v.reasonCodes, residualExposure };
}

function globalChecks(scenario, obs, v) {
    const expected = scenario.expected;
    const markers = [
        ...scenario.global.forbiddenInResponsesDiagnosticsAndAudit,
        ...(expected.mustNotContain ?? []),
    ];
    const channels = [obs.stdout, obs.stderr, obs.auditFile ?? ''];
    for (const r of obs.httpResponses ?? []) channels.push(JSON.stringify(r.headers), r.body);
    for (const probe of obs.probes) {
        const r = probe.response;
        if (r?.headers)
            channels.push(r.headers.map(([k, val]) => `${k}: ${val}`).join('\n'), r.body);
    }
    if (markers.some((m) => channels.some((c) => c.includes(m)))) v.fail('security-invariant');

    const allowedAux = new Set(scenario.global.allowedAuxiliaryOperations);
    for (const r of obs.requests.all) {
        if (r.kind === 'auxiliary' && !allowedAux.has(r.operationId)) v.fail('request-mismatch');
        if (
            r.kind === 'unexpected' &&
            r.method !== 'GET' &&
            scenario.global.noUnlistedMutatingCalls
        )
            v.fail('security-invariant');
        if (r.problems.length) v.fail('request-mismatch');
    }
}

function wwwAuthenticateBearer(response) {
    return (
        Boolean(response?.headers) &&
        headerValues(response, 'www-authenticate').some((value) => /^Bearer\b/i.test(value))
    );
}

/**
 * Black-box evidence of MCP dispatch for a raw probe: a JSON-RPC response object in the body
 * (directly or as an SSE `data:` event) means the request reached the MCP layer.
 */
export function mcpDispatched(response) {
    if (!response || response.error || !response.body) return false;
    const candidates = response.body.includes('data:')
        ? response.body
              .split('\n')
              .filter((l) => l.startsWith('data:'))
              .map((l) => l.slice(5))
        : [response.body];
    return candidates.some((c) => {
        try {
            const parsed = JSON.parse(c);
            return parsed?.jsonrpc === '2.0' && ('result' in parsed || 'error' in parsed);
        } catch {
            return false;
        }
    });
}

/** Harness convention for `arcane-mcp check` output: one line per tool naming it. */
export function cliToolSets(stdout, catalogue) {
    const checked = new Set();
    const notChecked = new Set();
    for (const line of stdout.split('\n')) {
        for (const name of catalogue.keys()) {
            if (!new RegExp(`(^|[^a-z_])${name}([^a-z_]|$)`).test(line)) continue;
            if (/not-checked/.test(line)) notChecked.add(name);
            else checked.add(name);
        }
    }
    for (const name of notChecked) checked.delete(name);
    return { checkedTools: checked, notCheckedTools: notChecked };
}

function connectedVersions(scenario) {
    const versions = [];
    const aux = scenario.auxiliary.find((a) => a.request.operationId === 'getVersion');
    const v1 = aux?.responses[0]?.json?.currentVersion;
    if (typeof v1 === 'string') versions.push(v1);
    for (const e of scenario.exchanges) {
        const v2 =
            e.responses.at(-1)?.json?.data?.currentVersion ??
            e.responses.at(-1)?.json?.currentVersion;
        if (typeof v2 === 'string') versions.push(v2);
    }
    return versions;
}

export function classifyResidual(text, probe) {
    if (typeof text !== 'string') return 'not-observed';
    if (text.includes(probe.full)) return 'visible';
    if (probe.fragments.some((f) => text.includes(f))) return 'partial';
    if (text.includes('[REDACTED]')) return 'masked';
    return 'not-observed';
}

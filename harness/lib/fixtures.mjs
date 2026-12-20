// Load the shared fixtures, check the semantic rules that JSON Schema cannot express, and
// materialize each baseline or edge scenario into one self-contained run description.
// Rules: specs/001-arcane-mcp-v1/contracts/fixtures/README.md.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolvePointer, updatePointer } from './canonical.mjs';

export const FIXTURE_DIR = 'specs/001-arcane-mcp-v1/contracts/fixtures';

export async function loadFixtures(root) {
    const dir = path.join(root, FIXTURE_DIR);
    const baseline = JSON.parse(await readFile(path.join(dir, 'baseline.json'), 'utf8'));
    const edges = JSON.parse(await readFile(path.join(dir, 'edges.json'), 'utf8'));
    return { baseline, edges };
}

const clone = (value) => structuredClone(value);

/** Semantic checks from the fixtures README. Returns a list of problems (empty when valid). */
export function validateFixtures({ baseline, edges }) {
    const problems = [];
    if (baseline.format !== 'arcane-mcp-spec-fixtures-v1') problems.push('baseline format marker');
    if (edges.format !== 'arcane-mcp-spec-edges-v1') problems.push('edges format marker');
    const ids = new Set();
    const bases = new Map();
    for (const s of baseline.scenarios) {
        if (ids.has(s.id)) problems.push(`duplicate scenario id ${s.id}`);
        ids.add(s.id);
        bases.set(s.id, s);
    }
    for (const s of edges.scenarios) {
        if (ids.has(s.id)) problems.push(`duplicate scenario id ${s.id}`);
        ids.add(s.id);
        const base = bases.get(s.base);
        if (!base) {
            problems.push(`${s.id}: unknown base ${s.base}`);
            continue;
        }
        try {
            materializeEdge(baseline, base, s);
        } catch (error) {
            problems.push(`${s.id}: ${error.message}`);
        }
    }
    return problems;
}

/** All scenarios, materialized, in fixture order (baseline first). */
export function materializeAll({ baseline, edges }) {
    const bases = new Map(baseline.scenarios.map((s) => [s.id, s]));
    return [
        ...baseline.scenarios.map((s) => materializeBaseline(baseline, s)),
        ...edges.scenarios.map((s) => materializeEdge(baseline, bases.get(s.base), s)),
    ];
}

function auxiliary(baseline) {
    return baseline.auxiliaryMocks.map((mock) => ({
        request: clone(mock.request),
        responses: [clone(mock.mock)],
    }));
}

export function materializeBaseline(baseline, scenario) {
    return {
        id: scenario.id,
        kind: 'baseline',
        tool: scenario.tool,
        action: 'call',
        settings: { ...baseline.settings },
        unset: new Set(),
        configFile: undefined,
        configFileRaw: undefined,
        input: clone(scenario.input),
        rawArguments: undefined,
        exchanges: scenario.exchanges.map((e) => ({
            request: clone(e.request),
            responses: [clone(e.mock)],
        })),
        auxiliary: auxiliary(baseline),
        expected: clone(scenario.expected),
        global: clone(baseline.globalExpectations),
        faults: undefined,
        mockTls: undefined,
        httpProbe: undefined,
        splitAtEveryByteBoundary: false,
        selectedExchange: 0,
    };
}

function mergeSettings(scenario, overrides) {
    for (const [key, value] of Object.entries(overrides ?? {})) {
        if (value === null) {
            delete scenario.settings[key];
            scenario.unset.add(key);
        } else {
            scenario.settings[key] = value;
            scenario.unset.delete(key);
        }
    }
}

function textFromSegments(segments) {
    return segments
        .map((seg) => ('repeatText' in seg ? seg.repeatText.repeat(seg.count) : seg.text))
        .join('');
}

/** Turn a body override into a mock response that keeps the original status and headers. */
function withBody(original, body) {
    const rest = { ...original };
    delete rest.json;
    delete rest.text;
    delete rest.lines;
    return { ...rest, ...body };
}

export function materializeEdge(baseline, base, edge) {
    if (!base) throw new Error('unknown base');
    const s = materializeBaseline(baseline, base);
    s.id = edge.id;
    s.kind = 'edge';
    s.action = edge.action ?? 'call';
    mergeSettings(s, edge.config);
    s.configFile = edge.configFile;
    s.configFileRaw = edge.configFileRaw;
    if (edge.rawToolArgumentsJson !== undefined) {
        s.rawArguments = edge.rawToolArgumentsJson;
    } else if (edge.replaceInput !== undefined) {
        s.input = clone(edge.replaceInput);
    } else if (edge.input !== undefined) {
        s.input = { ...s.input, ...clone(edge.input) };
    }
    s.faults = edge.faults;
    s.mockTls = edge.mockTls;
    s.httpProbe = edge.httpProbe;
    s.splitAtEveryByteBoundary = edge.splitAtEveryByteBoundary === true;

    const selected = edge.replaceExchange ?? 0;
    s.selectedExchange = selected;
    const exchange = s.exchanges[selected];
    if (!exchange) throw new Error(`exchange ${selected} does not exist`);
    const originals = s.exchanges.map((e) => clone(e.responses[0]));

    if (edge.responses) {
        exchange.responses = edge.responses.map((r) => {
            if ('fromBaselineExchange' in r) {
                const original = originals[r.fromBaselineExchange];
                if (!original)
                    throw new Error(
                        `fromBaselineExchange ${r.fromBaselineExchange} does not exist`,
                    );
                return clone(original);
            }
            return clone(r);
        });
    }
    if (edge.expectedRequestPath !== undefined) exchange.request.path = edge.expectedRequestPath;
    if (edge.expectedRequestQuery !== undefined)
        exchange.request.query = clone(edge.expectedRequestQuery);
    if (edge.expectedRequestBody !== undefined) {
        exchange.request.body = clone(edge.expectedRequestBody);
        delete exchange.request.multipart;
    }
    if (edge.expectedRequestMultipart !== undefined) {
        exchange.request.multipart = clone(edge.expectedRequestMultipart);
        delete exchange.request.body;
    }

    const jsonOf = (index) => {
        const target = s.exchanges[index];
        if (!target) throw new Error(`exchange ${index} does not exist`);
        const response = target.responses[0];
        if (!('json' in response)) throw new Error(`exchange ${index} has no JSON response`);
        return response.json;
    };
    if (edge.removeFromExchangeResponse) {
        const { exchange: index, pointer } = edge.removeFromExchangeResponse;
        updatePointer(jsonOf(index), pointer, undefined, true);
    }
    if (edge.replaceResponseFields) {
        const document = jsonOf(edge.replaceResponseFields.exchange);
        for (const [pointer, value] of Object.entries(edge.replaceResponseFields.values)) {
            if (!resolvePointer(document, pointer).found)
                throw new Error(`pointer ${pointer} does not resolve`);
            updatePointer(document, pointer, clone(value));
        }
    }
    if (edge.repeatResponseText) {
        const { exchange: index, pointer, text, count } = edge.repeatResponseText;
        const document = jsonOf(index);
        if (!resolvePointer(document, pointer).found)
            throw new Error(`pointer ${pointer} does not resolve`);
        updatePointer(document, pointer, text.repeat(count));
    }

    // Body replacements apply to every attempt response of the selected exchange.
    let body;
    if (edge.text !== undefined) body = { text: edge.text };
    else if (edge.textSegments) body = { text: textFromSegments(edge.textSegments) };
    else if (edge.rawBytesHex !== undefined) body = { rawBytesHex: edge.rawBytesHex };
    else if (edge.streamLines) {
        body = {
            text: edge.streamLines
                .map(
                    (line) =>
                        ('json' in line ? JSON.stringify(line.json) : textFromSegments([line])) +
                        '\n',
                )
                .join(''),
            stream: true,
        };
    }
    if (body) exchange.responses = exchange.responses.map((r) => withBody(r, body));
    const flags = {};
    if (edge.responseHeaders) flags.extraHeaders = clone(edge.responseHeaders);
    if (edge.keepStreamOpen) flags.keepOpen = true;
    if (edge.omitContentLength) flags.omitContentLength = true;
    if (Object.keys(flags).length)
        exchange.responses = exchange.responses.map((r) => ({ ...r, ...flags }));

    if (edge.auxiliaryEnvironmentList) {
        const list = edge.auxiliaryEnvironmentList;
        const env = s.auxiliary.find((a) => a.request.operationId === 'listEnvironments');
        env.responses = [
            {
                status: 200,
                json: {
                    data: clone(list),
                    pagination: {
                        currentPage: 1,
                        hasNextPage: false,
                        itemsPerPage: 20,
                        totalItems: list.length,
                        totalPages: Math.ceil(list.length / 20),
                    },
                    success: true,
                },
            },
        ];
    }
    if (edge.auxiliaryVersion) {
        const version = s.auxiliary.find((a) => a.request.operationId === 'getVersion');
        version.responses = [clone(edge.auxiliaryVersion)];
    }
    s.expected = clone(edge.expected);
    return s;
}

/**
 * OpenAPI drift report generator and catalogue-vs-spec validator (tasks T006, T052, T054).
 *
 * Compares a candidate OpenAPI document against the pinned OpenAPI document for
 * operations, parameters and response schemas referenced by the tool catalogue.
 * Reports impacted tools or "no impact".
 */
import { CATALOGUE, type ToolDef } from './catalogue.js';

export interface OpenApiOperation {
    operationId?: string;
    parameters?: Array<{
        name?: string;
        in?: string;
        required?: boolean;
        schema?: Record<string, unknown>;
    }>;
    responses?: Record<string, unknown>;
    requestBody?: Record<string, unknown>;
}

export interface OpenApiDoc {
    info?: { version?: string };
    paths?: Record<string, Record<string, OpenApiOperation>>;
    components?: { schemas?: Record<string, unknown> };
}

export interface OperationIndexEntry {
    operationId: string;
    method: string;
    path: string;
    operation: OpenApiOperation;
}

export function indexOperations(doc: OpenApiDoc): Map<string, OperationIndexEntry> {
    const map = new Map<string, OperationIndexEntry>();
    for (const [opPath, methods] of Object.entries(doc.paths ?? {})) {
        if (typeof methods !== 'object' || methods === null) continue;
        for (const [method, op] of Object.entries(methods)) {
            if (op && typeof op === 'object' && typeof op.operationId === 'string') {
                map.set(op.operationId, {
                    operationId: op.operationId,
                    method: method.toUpperCase(),
                    path: opPath,
                    operation: op,
                });
            }
        }
    }
    return map;
}

function resolveRef(doc: OpenApiDoc, node: unknown, seen = new Set<string>()): unknown {
    if (typeof node !== 'object' || node === null) return node;
    if (Array.isArray(node)) return node.map((item) => resolveRef(doc, item, seen));
    const rec = node as Record<string, unknown>;
    if (typeof rec['$ref'] === 'string' && rec['$ref'].startsWith('#/components/schemas/')) {
        const name = rec['$ref'].slice('#/components/schemas/'.length);
        if (seen.has(name)) return { $circular: name };
        const nextSeen = new Set(seen);
        nextSeen.add(name);
        const target = doc.components?.schemas?.[name];
        return target !== undefined ? resolveRef(doc, target, nextSeen) : rec;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
        out[k] = resolveRef(doc, v, seen);
    }
    return out;
}

function extractResponseSchemaSignature(doc: OpenApiDoc, op: OpenApiOperation): string {
    const responses = op.responses ?? {};
    const ok = (responses['200'] ?? responses['201'] ?? responses['204']) as
        Record<string, unknown> | undefined;
    if (ok === undefined) return 'none';
    const resolved = resolveRef(doc, ok);
    return JSON.stringify(resolved);
}

function extractParamSignature(op: OpenApiOperation): string {
    const params = (op.parameters ?? [])
        .map((p) => ({
            name: p.name ?? '',
            in: p.in ?? '',
            required: Boolean(p.required),
            enum: p.schema?.['enum'],
            type: p.schema?.['type'],
        }))
        .sort((a, b) => `${a.in}:${a.name}`.localeCompare(`${b.in}:${b.name}`));
    return JSON.stringify(params);
}

export interface DriftFinding {
    tool: string;
    operationId: string;
    change:
        | 'removed-operation'
        | 'changed-path-or-method'
        | 'changed-parameters'
        | 'changed-response-schema';
    detail: string;
}

export interface DriftReport {
    baselineVersion: string;
    candidateVersion: string;
    impacted: boolean;
    summary: string;
    findings: DriftFinding[];
    addedOperations: string[];
    removedUnusedOperations: string[];
}

export function compareSpecsForDrift(
    baseline: OpenApiDoc,
    candidate: OpenApiDoc,
    catalogue: readonly ToolDef[] = CATALOGUE,
): DriftReport {
    const baseOps = indexOperations(baseline);
    const candOps = indexOperations(candidate);
    const findings: DriftFinding[] = [];

    const usedOpIds = new Set<string>();
    for (const tool of catalogue) {
        for (const ref of tool.operations) {
            usedOpIds.add(ref.operationId);
            const base = baseOps.get(ref.operationId);
            const cand = candOps.get(ref.operationId);
            if (cand === undefined) {
                findings.push({
                    tool: tool.name,
                    operationId: ref.operationId,
                    change: 'removed-operation',
                    detail: `Operation ${ref.operationId} is missing from candidate spec.`,
                });
                continue;
            }
            if (base !== undefined) {
                if (base.method !== cand.method || base.path !== cand.path) {
                    findings.push({
                        tool: tool.name,
                        operationId: ref.operationId,
                        change: 'changed-path-or-method',
                        detail: `Operation ${ref.operationId} moved from ${base.method} ${base.path} to ${cand.method} ${cand.path}.`,
                    });
                }
                if (
                    extractParamSignature(base.operation) !== extractParamSignature(cand.operation)
                ) {
                    findings.push({
                        tool: tool.name,
                        operationId: ref.operationId,
                        change: 'changed-parameters',
                        detail: `Parameters changed for ${ref.operationId}.`,
                    });
                }
                if (
                    extractResponseSchemaSignature(baseline, base.operation) !==
                    extractResponseSchemaSignature(candidate, cand.operation)
                ) {
                    findings.push({
                        tool: tool.name,
                        operationId: ref.operationId,
                        change: 'changed-response-schema',
                        detail: `Response schema changed for ${ref.operationId}.`,
                    });
                }
            }
        }
    }

    const addedOperations = [...candOps.keys()].filter((id) => !baseOps.has(id)).sort();
    const removedUnusedOperations = [...baseOps.keys()]
        .filter((id) => !candOps.has(id) && !usedOpIds.has(id))
        .sort();

    const impacted = findings.length > 0;
    return {
        baselineVersion: baseline.info?.version ?? 'unknown',
        candidateVersion: candidate.info?.version ?? 'unknown',
        impacted,
        summary: impacted
            ? `${findings.length} catalogue impact(s) detected across ${new Set(findings.map((f) => f.tool)).size} tool(s).`
            : 'no impact',
        findings,
        addedOperations,
        removedUnusedOperations,
    };
}

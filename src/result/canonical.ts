/**
 * Canonical JSON serialization, deterministic human rendering, bounded
 * selection and startup output-budget validation (tasks T027, T071).
 *
 * Implements contracts/canonical-result.md and contracts/human-rendering.md
 * byte-for-byte.
 */
import type { ToolDef } from '../catalogue.js';

export type ResultOutcome =
    'success' | 'error' | 'confirmed-state-unknown' | 'still-visible' | 'write-outcome-unknown';

export type WarningCode =
    | 'best-effort'
    | 'env-unparsed'
    | 'version-mismatch'
    | 'project-managed'
    | 'ownership-unknown'
    | 'state-unknown'
    | 'still-visible'
    | 'write-outcome-unknown'
    | 'audit-failure'
    | 'truncated';

export const WARNING_ORDER: readonly WarningCode[] = [
    'best-effort',
    'env-unparsed',
    'version-mismatch',
    'project-managed',
    'ownership-unknown',
    'state-unknown',
    'still-visible',
    'write-outcome-unknown',
    'audit-failure',
    'truncated',
];

export const OUTCOME_LABELS: Record<ResultOutcome, string> = {
    success: 'OK',
    error: 'ERROR',
    'confirmed-state-unknown': 'CONFIRMED (state unknown)',
    'still-visible': 'CONFIRMED (still visible)',
    'write-outcome-unknown': 'UNKNOWN',
};

export const WARNING_SENTENCES: Record<WarningCode, string> = {
    'best-effort': 'Unknown or transformed secrets may remain.',
    'env-unparsed': 'Environment content could not be parsed and was suppressed.',
    'version-mismatch': 'A connected Arcane version differs from the pin.',
    'project-managed': 'The container is managed by a project.',
    'ownership-unknown': 'Container ownership could not be determined.',
    'state-unknown': 'The write was confirmed but resulting state is unknown.',
    'still-visible': 'Arcane still finds the resource after the confirmed deletion.',
    'write-outcome-unknown': 'The write outcome is unknown; do not assume a retry is safe.',
    'audit-failure': 'An audit sink failed; a confirmed write remains confirmed.',
    truncated: 'The result was truncated.',
};

export interface CanonicalResult {
    contractVersion: '1';
    tool: string;
    outcome: ResultOutcome;
    data: Record<string, unknown>;
    warnings: WarningCode[];
    truncated: boolean;
}

const ESCAPES: Record<string, string> = {
    '"': '\\"',
    '\\': '\\\\',
    '\b': '\\b',
    '\f': '\\f',
    '\n': '\\n',
    '\r': '\\r',
    '\t': '\\t',
};

/** Replace unpaired surrogates with U+FFFD so strings are valid Unicode scalar sequences. */
export function sanitizeString(value: string): string {
    let out = '';
    for (let i = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff) {
            const next = value.charCodeAt(i + 1);
            if (next >= 0xdc00 && next <= 0xdfff) {
                out += value[i]! + value[i + 1]!;
                i += 1;
            } else {
                out += '\uFFFD';
            }
        } else if (code >= 0xdc00 && code <= 0xdfff) {
            out += '\uFFFD';
        } else {
            out += value[i]!;
        }
    }
    return out;
}

export function sanitizeValue(value: unknown): unknown {
    if (typeof value === 'string') return sanitizeString(value);
    if (Array.isArray(value)) return value.map(sanitizeValue);
    if (value !== null && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (v !== undefined) out[sanitizeString(k)] = sanitizeValue(v);
        }
        return out;
    }
    return value;
}

/** Lexicographic comparison by Unicode code point (not UTF-16 code unit). */
export function compareCodePoints(a: string, b: string): number {
    const left = Array.from(a);
    const right = Array.from(b);
    const len = Math.min(left.length, right.length);
    for (let i = 0; i < len; i += 1) {
        const diff = (left[i]?.codePointAt(0) ?? 0) - (right[i]?.codePointAt(0) ?? 0);
        if (diff !== 0) return diff;
    }
    return left.length - right.length;
}

function canonicalString(value: string): string {
    let out = '"';
    for (const char of value) {
        const escaped = ESCAPES[char];
        if (escaped !== undefined) {
            out += escaped;
        } else {
            const code = char.codePointAt(0) ?? 0;
            if (code < 0x20) out += `\\u${code.toString(16).padStart(4, '0')}`;
            else out += char;
        }
    }
    return `${out}"`;
}

/** Compact canonical JSON: sorted keys, no whitespace, '/' unescaped, safe integers only. */
export function canonicalJson(value: unknown): string {
    if (value === null) return 'null';
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    if (typeof value === 'number') {
        if (!Number.isSafeInteger(value)) {
            throw new TypeError('canonical JSON allows only safe integers');
        }
        return Object.is(value, -0) ? '0' : String(value);
    }
    if (typeof value === 'string') return canonicalString(value);
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
    if (typeof value === 'object') {
        const record = value as Record<string, unknown>;
        const keys = Object.keys(record)
            .filter((k) => record[k] !== undefined)
            .sort(compareCodePoints);
        return `{${keys.map((key) => `${canonicalString(key)}:${canonicalJson(record[key])}`).join(',')}}`;
    }
    throw new TypeError(`unsupported JSON value: ${typeof value}`);
}

export function sortWarnings(warnings: Iterable<WarningCode>): WarningCode[] {
    const set = new Set<WarningCode>(warnings);
    return WARNING_ORDER.filter((code) => set.has(code));
}

/** Render the exact human text for a canonical structured result. */
export function renderText(result: CanonicalResult): string {
    const label = OUTCOME_LABELS[result.outcome];
    let text = `${label} ${result.tool}\n`;
    for (const code of result.warnings) {
        text += `WARNING: ${WARNING_SENTENCES[code]}\n`;
    }
    const data = result.data;
    if (result.outcome === 'success' && result.tool === 'container_logs') {
        const logText = typeof data['text'] === 'string' ? data['text'] : '[omitted]';
        return `${text}Log:\n${logText}`;
    }
    if (result.outcome === 'success' && result.tool === 'project_compose') {
        const compose =
            typeof data['composeContent'] === 'string' ? data['composeContent'] : '[omitted]';
        const keys = data['envKeys'] === undefined ? 'unavailable' : canonicalJson(data['envKeys']);
        return `${text}Compose:\n${compose}\nEnvironment keys: ${keys}\n`;
    }
    return `${text}Data: ${canonicalJson(data)}\n`;
}

export function utf8Bytes(value: string): number {
    return Buffer.byteLength(value, 'utf8');
}

function fitsLimit(result: CanonicalResult, maxBytes: number): boolean {
    return (
        utf8Bytes(renderText(result)) <= maxBytes && utf8Bytes(canonicalJson(result)) <= maxBytes
    );
}

/** Mandatory skeleton fields retained during truncation per human-rendering.md. */
const SKELETON_KEYS = new Set([
    'errorKind',
    'status',
    'permission',
    'action',
    'confirmed',
    'effectiveFlags',
    'deletionReadBack',
    'streamOutcome',
]);

function buildSkeleton(
    tool: string,
    outcome: ResultOutcome,
    data: Record<string, unknown>,
    warnings: WarningCode[],
): CanonicalResult {
    const skeletonData: Record<string, unknown> = {};
    for (const key of SKELETON_KEYS) {
        if (data[key] !== undefined) {
            skeletonData[key] = structuredClone(data[key]);
        }
    }
    if ('items' in data && Array.isArray(data['items']) && 'shown' in data && 'total' in data) {
        skeletonData['items'] = [];
        skeletonData['shown'] = 0;
        skeletonData['total'] = data['total'];
    }
    if (outcome === 'success' && tool === 'container_logs' && typeof data['text'] === 'string') {
        skeletonData['text'] = '';
    }
    if (
        outcome === 'success' &&
        tool === 'project_compose' &&
        typeof data['composeContent'] === 'string'
    ) {
        skeletonData['composeContent'] = '';
    }
    return {
        contractVersion: '1',
        tool,
        outcome,
        data: skeletonData,
        warnings: sortWarnings([...warnings, 'truncated']),
        truncated: true,
    };
}

interface Candidate {
    path: (string | number)[];
    value: unknown;
    isArrayElement: boolean;
    isListItem: boolean;
}

function collectCandidates(
    node: unknown,
    currentPath: (string | number)[],
    direction: 'oldest' | 'newest',
    skeletonData: Record<string, unknown>,
    isListData: boolean,
    out: Candidate[],
): void {
    if (Array.isArray(node)) {
        const isListItems = isListData && currentPath.length === 1 && currentPath[0] === 'items';
        if (node.length === 0) {
            if (!isListItems) {
                out.push({
                    path: currentPath,
                    value: [],
                    isArrayElement: false,
                    isListItem: false,
                });
            }
            return;
        }
        const indices = node.map((_, i) => i);
        if (direction === 'newest') indices.reverse();
        for (const i of indices) {
            out.push({
                path: [...currentPath, i],
                value: node[i],
                isArrayElement: true,
                isListItem: isListItems,
            });
        }
        return;
    }
    if (node !== null && typeof node === 'object') {
        const record = node as Record<string, unknown>;
        const keys = Object.keys(record)
            .filter((k) => record[k] !== undefined)
            .sort(compareCodePoints);
        if (direction === 'newest') keys.reverse();
        if (keys.length === 0 && currentPath.length > 0) {
            out.push({ path: currentPath, value: {}, isArrayElement: false, isListItem: false });
            return;
        }
        for (const key of keys) {
            if (currentPath.length === 0) {
                if (SKELETON_KEYS.has(key)) continue;
                if (isListData && (key === 'shown' || key === 'total')) continue;
            }
            collectCandidates(
                record[key],
                [...currentPath, key],
                direction,
                skeletonData,
                isListData,
                out,
            );
        }
        return;
    }
    out.push({ path: currentPath, value: node, isArrayElement: false, isListItem: false });
}

function setAtPath(
    root: Record<string, unknown>,
    pathParts: (string | number)[],
    value: unknown,
    isArrayElement: boolean,
): void {
    let cursor: unknown = root;
    for (let i = 0; i < pathParts.length - 1; i += 1) {
        const key = pathParts[i]!;
        const nextKey = pathParts[i + 1]!;
        const container = cursor as Record<string | number, unknown>;
        if (container[key] === undefined) {
            container[key] = typeof nextKey === 'number' ? [] : {};
        }
        cursor = container[key];
    }
    const lastKey = pathParts[pathParts.length - 1]!;
    if (isArrayElement && Array.isArray(cursor)) {
        // Maintain sparse slots temporarily and compact preserving original order.
        (cursor as Record<number, unknown>)[lastKey as number] = value;
    } else {
        (cursor as Record<string | number, unknown>)[lastKey] = value;
    }
}

function compactArrays(node: unknown): unknown {
    if (Array.isArray(node)) {
        const compacted: unknown[] = [];
        for (let i = 0; i < node.length; i += 1) {
            if (Object.hasOwn(node, i)) compacted.push(compactArrays(node[i]));
        }
        return compacted;
    }
    if (node !== null && typeof node === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
            if (v !== undefined) out[k] = compactArrays(v);
        }
        return out;
    }
    return node;
}

function binarySearchFittingString(
    base: CanonicalResult,
    pathParts: (string | number)[],
    fullValue: string,
    direction: 'oldest' | 'newest',
    maxBytes: number,
): string {
    const scalars = Array.from(fullValue);
    let low = 0;
    let high = scalars.length;
    let best = '';
    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const slice =
            direction === 'oldest'
                ? scalars.slice(0, mid).join('')
                : scalars.slice(scalars.length - mid).join('');
        const trial = structuredClone(base);
        setAtPath(trial.data, pathParts, slice, false);
        trial.data = compactArrays(trial.data) as Record<string, unknown>;
        if (fitsLimit(trial, maxBytes)) {
            best = slice;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    return best;
}

/**
 * Construct a canonical result and its rendered text, applying deterministic
 * bounded selection when either representation exceeds maxBytes.
 */
export function buildBoundedResult(input: {
    tool: string;
    outcome: ResultOutcome;
    data: Record<string, unknown>;
    warnings?: readonly WarningCode[];
    maxBytes: number;
    direction: 'oldest' | 'newest';
}): { result: CanonicalResult; text: string } {
    const cleanData = sanitizeValue(input.data) as Record<string, unknown>;
    const cleanWarnings = sortWarnings((input.warnings ?? []).filter((w) => w !== 'truncated'));
    const fullResult: CanonicalResult = {
        contractVersion: '1',
        tool: input.tool,
        outcome: input.outcome,
        data: cleanData,
        warnings: cleanWarnings,
        truncated: false,
    };
    if (fitsLimit(fullResult, input.maxBytes)) {
        return { result: fullResult, text: renderText(fullResult) };
    }

    const skeleton = buildSkeleton(input.tool, input.outcome, cleanData, cleanWarnings);
    const isListData =
        Array.isArray(cleanData['items']) && 'shown' in cleanData && 'total' in cleanData;
    const candidates: Candidate[] = [];
    collectCandidates(cleanData, [], input.direction, skeleton.data, isListData, candidates);

    const working = structuredClone(skeleton);
    let listCount = 0;

    for (const candidate of candidates) {
        const trial = structuredClone(working);
        setAtPath(
            trial.data,
            candidate.path,
            structuredClone(candidate.value),
            candidate.isArrayElement,
        );
        if (candidate.isListItem) {
            trial.data['shown'] = listCount + 1;
        }
        const compacted: CanonicalResult = {
            ...trial,
            data: compactArrays(trial.data) as Record<string, unknown>,
        };
        if (fitsLimit(compacted, input.maxBytes)) {
            setAtPath(
                working.data,
                candidate.path,
                structuredClone(candidate.value),
                candidate.isArrayElement,
            );
            if (candidate.isListItem) {
                listCount += 1;
                working.data['shown'] = listCount;
            }
            continue;
        }

        // First candidate that does not fit: string fields may be partially retained.
        if (!candidate.isArrayElement && typeof candidate.value === 'string') {
            const fitted = binarySearchFittingString(
                working,
                candidate.path,
                candidate.value,
                input.direction,
                input.maxBytes,
            );
            if (fitted.length > 0) {
                setAtPath(working.data, candidate.path, fitted, false);
            }
        }
        break;
    }

    working.data = compactArrays(working.data) as Record<string, unknown>;
    if (isListData) {
        working.data['shown'] = Array.isArray(working.data['items'])
            ? working.data['items'].length
            : 0;
    }
    return { result: working, text: renderText(working) };
}

/**
 * Startup validation required by human-rendering.md and T071:
 * Verify that the maximum mandatory skeleton for every enabled tool and every
 * applicable outcome/warning combination fits within the configured byte limit.
 */
export function validateOutputBudget(
    enabledTools: readonly ToolDef[],
    allowlist: ReadonlySet<string>,
    limits: { logOutputBytes: number; toolOutputBytes: number },
): void {
    let longestPermission = '';
    for (const perm of allowlist) {
        if (utf8Bytes(canonicalJson(perm)) > utf8Bytes(canonicalJson(longestPermission))) {
            longestPermission = perm;
        }
    }
    const maxTotal = Number.MAX_SAFE_INTEGER;
    const errorKinds = [
        'validation',
        'disabled',
        'transport',
        'invalid-response',
        'http',
        'stream',
        'audit',
        'environment',
    ];
    let longestErrorKind = errorKinds[0]!;
    for (const kind of errorKinds) {
        if (kind.length > longestErrorKind.length) longestErrorKind = kind;
    }

    for (const tool of enabledTools) {
        const limit =
            tool.name === 'container_logs' ? limits.logOutputBytes : limits.toolOutputBytes;
        const cases: CanonicalResult[] = [];

        // Error outcome (all tools)
        const errorData: Record<string, unknown> = {
            errorKind: longestErrorKind,
            status: 500,
        };
        if (longestPermission.length > 0) {
            errorData['permission'] = longestPermission;
        }
        cases.push({
            contractVersion: '1',
            tool: tool.name,
            outcome: 'error',
            data: errorData,
            warnings: sortWarnings(['audit-failure', 'truncated']),
            truncated: true,
        });

        // Success outcome
        if (tool.name === 'container_logs') {
            cases.push({
                contractVersion: '1',
                tool: tool.name,
                outcome: 'success',
                data: { text: '' },
                warnings: sortWarnings(['best-effort', 'truncated']),
                truncated: true,
            });
        } else if (tool.name === 'project_compose') {
            cases.push({
                contractVersion: '1',
                tool: tool.name,
                outcome: 'success',
                data: { composeContent: '' },
                warnings: sortWarnings(['best-effort', 'env-unparsed', 'truncated']),
                truncated: true,
            });
        } else if (tool.name === 'version_get') {
            cases.push({
                contractVersion: '1',
                tool: tool.name,
                outcome: 'success',
                data: {},
                warnings: sortWarnings(['version-mismatch', 'truncated']),
                truncated: true,
            });
        } else if (tool.isList) {
            cases.push({
                contractVersion: '1',
                tool: tool.name,
                outcome: 'success',
                data: { items: [], shown: 0, total: maxTotal },
                warnings: sortWarnings(['truncated']),
                truncated: true,
            });
        }

        // Write & destructive outcomes
        if (tool.class === 'write' || tool.class === 'destructive') {
            const writeWarnings: WarningCode[] = ['audit-failure', 'truncated'];
            if (tool.name === 'container_delete') {
                writeWarnings.push('ownership-unknown');
            }
            const writeBaseData: Record<string, unknown> = {
                action: tool.name,
                confirmed: true,
            };
            if (
                tool.name === 'project_deploy' ||
                tool.name === 'project_redeploy' ||
                tool.name === 'project_pull'
            ) {
                writeBaseData['streamOutcome'] = 'unknown';
            }
            if (tool.name === 'project_destroy') {
                writeBaseData['effectiveFlags'] = { removeFiles: false, removeVolumes: false };
                writeBaseData['deletionReadBack'] = 'still-visible';
            }
            if (tool.name === 'container_delete') {
                writeBaseData['effectiveFlags'] = { force: false, volumes: false };
                writeBaseData['deletionReadBack'] = 'still-visible';
            }

            cases.push({
                contractVersion: '1',
                tool: tool.name,
                outcome: 'confirmed-state-unknown',
                data: writeBaseData,
                warnings: sortWarnings([...writeWarnings, 'state-unknown']),
                truncated: true,
            });

            const unknownData: Record<string, unknown> = {
                errorKind: longestErrorKind,
                status: 500,
                ...(longestPermission.length > 0 ? { permission: longestPermission } : {}),
                ...(tool.name === 'project_deploy' ||
                tool.name === 'project_redeploy' ||
                tool.name === 'project_pull'
                    ? { streamOutcome: 'unknown' }
                    : {}),
                ...(tool.name === 'project_destroy'
                    ? { effectiveFlags: { removeFiles: false, removeVolumes: false } }
                    : {}),
                ...(tool.name === 'container_delete'
                    ? { effectiveFlags: { force: false, volumes: false } }
                    : {}),
            };
            cases.push({
                contractVersion: '1',
                tool: tool.name,
                outcome: 'write-outcome-unknown',
                data: unknownData,
                warnings: sortWarnings([...writeWarnings, 'write-outcome-unknown']),
                truncated: true,
            });

            if (tool.class === 'destructive') {
                cases.push({
                    contractVersion: '1',
                    tool: tool.name,
                    outcome: 'still-visible',
                    data: writeBaseData,
                    warnings: sortWarnings([...writeWarnings, 'still-visible']),
                    truncated: true,
                });
            }
        }

        for (const candidate of cases) {
            if (!fitsLimit(candidate, limit)) {
                throw new Error(
                    'Configured output byte limit is too small for mandatory result skeleton.',
                );
            }
        }
    }
}

// Canonical JSON and the deterministic human-text renderer from
// specs/001-arcane-mcp-v1/contracts/canonical-result.md and human-rendering.md.

const ESCAPES = {
    '"': '\\"',
    '\\': '\\\\',
    '\b': '\\b',
    '\f': '\\f',
    '\n': '\\n',
    '\r': '\\r',
    '\t': '\\t',
};

function canonicalString(value) {
    let out = '"';
    for (const char of value) {
        const code = char.codePointAt(0);
        if (ESCAPES[char] !== undefined) out += ESCAPES[char];
        else if (code < 0x20) out += `\\u${code.toString(16).padStart(4, '0')}`;
        else out += char;
    }
    return `${out}"`;
}

/** Compact canonical JSON: sorted keys, no whitespace, `/` unescaped, safe integers only. */
export function canonicalJson(value) {
    if (value === null) return 'null';
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    if (typeof value === 'number') {
        if (!Number.isSafeInteger(value))
            throw new TypeError('canonical JSON allows only safe integers');
        return Object.is(value, -0) ? '0' : String(value);
    }
    if (typeof value === 'string') return canonicalString(value);
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
    if (typeof value === 'object') {
        const keys = Object.keys(value).sort(compareCodePoints);
        return `{${keys.map((key) => `${canonicalString(key)}:${canonicalJson(value[key])}`).join(',')}}`;
    }
    throw new TypeError(`unsupported JSON value: ${typeof value}`);
}

/** Lexicographic comparison by Unicode code point (not UTF-16 code unit). */
export function compareCodePoints(a, b) {
    const left = Array.from(a);
    const right = Array.from(b);
    for (let i = 0; i < Math.min(left.length, right.length); i++) {
        const diff = left[i].codePointAt(0) - right[i].codePointAt(0);
        if (diff !== 0) return diff;
    }
    return left.length - right.length;
}

export const OUTCOME_LABELS = {
    success: 'OK',
    error: 'ERROR',
    'confirmed-state-unknown': 'CONFIRMED (state unknown)',
    'still-visible': 'CONFIRMED (still visible)',
    'write-outcome-unknown': 'UNKNOWN',
};

export const WARNING_SENTENCES = {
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

/** Render the exact human text for a canonical structured result. Throws on unknown codes. */
export function renderText(result) {
    const label = OUTCOME_LABELS[result.outcome];
    if (label === undefined) throw new TypeError('unknown outcome');
    let text = `${label} ${result.tool}\n`;
    for (const code of result.warnings) {
        const sentence = WARNING_SENTENCES[code];
        if (sentence === undefined) throw new TypeError('unknown warning code');
        text += `WARNING: ${sentence}\n`;
    }
    const data = result.data;
    if (result.outcome === 'success' && result.tool === 'container_logs') {
        return `${text}Log:\n${typeof data?.text === 'string' ? data.text : '[omitted]'}`;
    }
    if (result.outcome === 'success' && result.tool === 'project_compose') {
        const compose =
            typeof data?.composeContent === 'string' ? data.composeContent : '[omitted]';
        const keys = data?.envKeys === undefined ? 'unavailable' : canonicalJson(data.envKeys);
        return `${text}Compose:\n${compose}\nEnvironment keys: ${keys}\n`;
    }
    return `${text}Data: ${canonicalJson(data)}\n`;
}

/** Order-insensitive deep equality for objects; arrays keep order. */
export function deepEqual(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a))
        return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    return keys.every((key) => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
}

/**
 * Recursive subset: every property in `expected` must match `actual`; arrays must match
 * exactly in length, order and elements (elements themselves compared as subsets).
 */
export function isSubset(expected, actual) {
    if (expected === null || typeof expected !== 'object') return expected === actual;
    if (actual === null || typeof actual !== 'object') return false;
    if (Array.isArray(expected)) {
        return (
            Array.isArray(actual) &&
            expected.length === actual.length &&
            expected.every((item, i) => isSubset(item, actual[i]))
        );
    }
    if (Array.isArray(actual)) return false;
    return Object.entries(expected).every(
        ([key, value]) => Object.hasOwn(actual, key) && isSubset(value, actual[key]),
    );
}

/** Resolve an RFC 6901 JSON Pointer; returns { found, value }. */
export function resolvePointer(document, pointer) {
    if (pointer === '') return { found: true, value: document };
    let current = document;
    for (const raw of pointer.slice(1).split('/')) {
        const key = raw.replaceAll('~1', '/').replaceAll('~0', '~');
        if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) {
            return { found: false, value: undefined };
        }
        current = current[key];
    }
    return { found: true, value: current };
}

/** Set (or with `remove`, delete) the target of an existing JSON Pointer. */
export function updatePointer(document, pointer, value, remove = false) {
    const parts = pointer
        .slice(1)
        .split('/')
        .map((p) => p.replaceAll('~1', '/').replaceAll('~0', '~'));
    const last = parts.pop();
    const parent = resolvePointer(
        document,
        parts.length ? `/${parts.map(escapePointer).join('/')}` : '',
    );
    if (
        !parent.found ||
        parent.value === null ||
        typeof parent.value !== 'object' ||
        !Object.hasOwn(parent.value, last)
    ) {
        throw new Error(`JSON Pointer does not resolve: ${pointer}`);
    }
    if (remove) {
        if (Array.isArray(parent.value)) parent.value.splice(Number(last), 1);
        else delete parent.value[last];
    } else {
        parent.value[last] = value;
    }
}

function escapePointer(part) {
    return part.replaceAll('~', '~0').replaceAll('/', '~1');
}

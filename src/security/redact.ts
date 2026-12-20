/**
 * Secret redaction (task T011), implemented per contracts/redaction.md.
 *
 * Two layers:
 *
 * 1. Known secrets — nonempty configured credentials and values from `.env` or
 *    container-environment arguments in the current call — are masked as exact
 *    occurrences anywhere they appear, including across line boundaries.
 * 2. Best-effort recognizers for unstructured text: `Authorization` scheme
 *    credentials, URL user information, and sensitive single-line assignments.
 *
 * All recognized spans are found in the original decoded text, merged when
 * they overlap, and replaced once each; text is never mutated before search.
 * Unsupported transformations (base64, URL encoding, multiline YAML blocks
 * that do not match a known value) may remain visible; callers must pair
 * unstructured output with the `best-effort` warning.
 */

export const REDACTED = '[REDACTED]';

interface Span {
    start: number;
    end: number;
}

function isHorizontalSpace(character: string | undefined): boolean {
    return character === ' ' || character === '\t';
}

/** All nonempty occurrences of `needle` in `text`, as spans. */
function occurrences(text: string, needle: string): Span[] {
    const spans: Span[] = [];
    if (needle.length === 0) return spans;
    let index = text.indexOf(needle);
    while (index !== -1) {
        spans.push({ start: index, end: index + needle.length });
        index = text.indexOf(needle, index + 1);
    }
    return spans;
}

/** Merge overlapping spans; adjacent-but-unmerged spans stay separate. */
function mergeSpans(spans: Span[]): Span[] {
    if (spans.length <= 1) return spans;
    const sorted = [...spans].sort((a, b) => a.start - b.start || a.end - b.end);
    const merged: Span[] = [{ ...sorted[0]! }];
    for (let index = 1; index < sorted.length; index += 1) {
        const next = sorted[index]!;
        const last = merged[merged.length - 1]!;
        if (next.start <= last.end) {
            last.end = Math.max(last.end, next.end);
        } else {
            merged.push({ ...next });
        }
    }
    return merged;
}

/** Replace merged spans from the end backwards so offsets stay valid. */
function applySpans(text: string, spans: Span[]): string {
    let result = text;
    for (const span of [...spans].sort((a, b) => b.start - a.start)) {
        result = result.slice(0, span.start) + REDACTED + result.slice(span.end);
    }
    return result;
}

/**
 * Find the index of the closing quote matching `quote`, or -1. A quote is
 * escaped when immediately preceded by an odd number of backslashes.
 */
function findClosingQuote(text: string, from: number, quote: string, limit: number): number {
    let index = from;
    while (index < limit) {
        if (text[index] === quote) {
            let backslashes = 0;
            let cursor = index - 1;
            while (cursor >= 0 && text[cursor] === '\\') {
                backslashes += 1;
                cursor -= 1;
            }
            if (backslashes % 2 === 0) return index;
        }
        index += 1;
    }
    return -1;
}

// ---------------------------------------------------------------------------
// Recognizers
// ---------------------------------------------------------------------------

/** `Authorization:` with a Bearer or Basic scheme; the credential token is masked. */
function authorizationSpans(text: string): Span[] {
    const spans: Span[] = [];
    const pattern = /authorization[ \t]*:[ \t]*(?:bearer|basic)[ \t]+(\S+)/gi;
    for (const match of text.matchAll(pattern)) {
        const start = match.index + match[0].indexOf(match[1]!);
        spans.push({ start, end: start + match[1]!.length });
    }
    return spans;
}

/** User information in absolute http(s) URLs; scheme and host are retained. */
function urlUserInfoSpans(text: string): Span[] {
    const spans: Span[] = [];
    const pattern = /(https?:\/\/)([^/\s?#]+)@/gi;
    for (const match of text.matchAll(pattern)) {
        const start = match.index + match[1]!.length;
        spans.push({ start, end: start + match[2]!.length });
    }
    return spans;
}

const SENSITIVE_KEY = /^(?:password|passwd|secret|token|api_key|api-key|apikey)$/i;

/** Value terminators for unquoted assignment values. */
function isValueTerminator(character: string): boolean {
    return /[\s,;}\]]/.test(character);
}

/**
 * Sensitive single-line assignments: the key may be optionally quoted, is
 * case-insensitive, and must not be immediately preceded by an ASCII letter,
 * digit, underscore or hyphen. Quoted values mask through the matching
 * unescaped closing quote (or the rest of the line when it is missing);
 * unquoted values mask through the next whitespace, comma, semicolon, `}` or
 * `]`, or the end of the line.
 */
function assignmentSpans(text: string): Span[] {
    const spans: Span[] = [];
    const pattern =
        /(^|[^A-Za-z0-9_])("[^"\r\n]*"|'[^'\r\n]*'|(?:password|passwd|secret|token|api_key|api-key|apikey))[ \t]*[=:][ \t]*/gi;
    let lineStart = 0;
    for (let offset = 0; offset <= text.length; offset += 1) {
        if (offset < text.length && text[offset] !== '\n') continue;
        const lineEnd = Math.min(offset, text.length);
        const line = text.slice(lineStart, lineEnd);
        pattern.lastIndex = 0;
        for (const match of line.matchAll(pattern)) {
            const rawKey = match[2]!;
            const key =
                rawKey.startsWith('"') || rawKey.startsWith("'") ? rawKey.slice(1, -1) : rawKey;
            if (!SENSITIVE_KEY.test(key)) continue;
            const valueStart = lineStart + match.index + match[0].length;
            const quote = text[valueStart];
            if (quote === '"' || quote === "'") {
                const closing = findClosingQuote(text, valueStart + 1, quote, lineEnd);
                if (closing === -1) {
                    // Missing closing quote: keep opening quote and mask the remainder of the line.
                    if (valueStart + 1 < lineEnd) {
                        spans.push({ start: valueStart + 1, end: lineEnd });
                    }
                } else if (closing > valueStart + 1) {
                    spans.push({ start: valueStart + 1, end: closing });
                }
            } else {
                let end = valueStart;
                while (end < lineEnd && !isValueTerminator(text[end]!)) end += 1;
                if (end > valueStart) spans.push({ start: valueStart, end });
            }
        }
        lineStart = lineEnd + 1;
    }
    return spans;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Mask exact occurrences of known secrets in `text`. */
export function maskKnownSecrets(text: string, secrets: readonly string[]): string {
    const spans: Span[] = [];
    for (const secret of secrets) {
        for (const span of occurrences(text, secret)) spans.push(span);
    }
    if (spans.length === 0) return text;
    return applySpans(text, mergeSpans(spans));
}

/**
 * Best-effort redaction of unstructured text: known secrets plus the minimum
 * recognizer set. Find all recognized spans in the original text, merge
 * overlapping spans, and replace each merged span once.
 */
export function redactUnstructured(text: string, secrets: readonly string[]): string {
    const spans: Span[] = [
        ...authorizationSpans(text),
        ...urlUserInfoSpans(text),
        ...assignmentSpans(text),
    ];
    for (const secret of secrets) {
        for (const span of occurrences(text, secret)) spans.push(span);
    }
    if (spans.length === 0) return text;
    return applySpans(text, mergeSpans(spans));
}

// ---------------------------------------------------------------------------
// Conservative .env parsing
// ---------------------------------------------------------------------------

export interface DotenvEntry {
    name: string;
    value: string;
}

export type DotenvParseResult = { ok: true; entries: DotenvEntry[] } | { ok: false };

const NAME_PATTERN = /[A-Za-z_][A-Za-z0-9_]*/y;
const EXPORT_PATTERN = /export[ \t]+/y;
const HORIZONTAL_SPACE = /[ \t]+/y;

function parseQuotedValue(
    text: string,
    start: number,
    quote: string,
): { value: string; end: number } | undefined {
    let index = start + 1;
    let value = '';
    while (index < text.length) {
        const character = text[index]!;
        if (character === '\\') {
            const next = text[index + 1];
            if (quote === "'") {
                if (next === '\\' || next === "'") {
                    value += next;
                    index += 2;
                    continue;
                }
                return undefined;
            }
            if (next === '\\' || next === '"' || next === 'n' || next === 'r' || next === 't') {
                value += next === 'n' ? '\n' : next === 'r' ? '\r' : next === 't' ? '\t' : next;
                index += 2;
                continue;
            }
            return undefined;
        }
        if (character === quote) return { value, end: index + 1 };
        if (character === '\r' && text[index + 1] === '\n') {
            value += '\n';
            index += 2;
            continue;
        }
        if (character === '\n') {
            value += '\n';
            index += 1;
            continue;
        }
        value += character;
        index += 1;
    }
    return undefined;
}

/**
 * Parse the conservative dotenv subset from contracts/redaction.md. Names are
 * preserved in source order, including duplicates. Any unrecognized line,
 * escape or quoted value fails the entire parse.
 */
export function parseDotenv(text: string): DotenvParseResult {
    const entries: DotenvEntry[] = [];
    let index = 0;
    while (index < text.length) {
        // Skip horizontal whitespace at the start of a line.
        HORIZONTAL_SPACE.lastIndex = index;
        if (HORIZONTAL_SPACE.exec(text) !== null) index = HORIZONTAL_SPACE.lastIndex;
        if (index >= text.length) break;
        const character = text[index]!;
        if (character === '\n') {
            index += 1;
            continue;
        }
        if (character === '\r') {
            if (text[index + 1] !== '\n') return { ok: false };
            index += 2;
            continue;
        }
        if (character === '#') {
            while (index < text.length && text[index] !== '\n') index += 1;
            continue;
        }
        // Optional `export` keyword.
        EXPORT_PATTERN.lastIndex = index;
        if (EXPORT_PATTERN.exec(text) !== null) index = EXPORT_PATTERN.lastIndex;
        // Variable name.
        NAME_PATTERN.lastIndex = index;
        const nameMatch = NAME_PATTERN.exec(text);
        if (nameMatch === null) return { ok: false };
        const name = nameMatch[0];
        index = NAME_PATTERN.lastIndex;
        // Optional horizontal whitespace, then `=`.
        HORIZONTAL_SPACE.lastIndex = index;
        if (HORIZONTAL_SPACE.exec(text) !== null) index = HORIZONTAL_SPACE.lastIndex;
        if (text[index] !== '=') return { ok: false };
        index += 1;
        // Optional horizontal whitespace, then the value.
        HORIZONTAL_SPACE.lastIndex = index;
        if (HORIZONTAL_SPACE.exec(text) !== null) index = HORIZONTAL_SPACE.lastIndex;

        const atLineEnd = index >= text.length || text[index] === '\n';
        if (!atLineEnd && (text[index] === '"' || text[index] === "'")) {
            const quote = text[index]!;
            const parsed = parseQuotedValue(text, index, quote);
            if (parsed === undefined) return { ok: false };
            index = parsed.end;
            // After the closing quote only horizontal whitespace and an
            // optional comment are allowed before the line ending.
            HORIZONTAL_SPACE.lastIndex = index;
            if (HORIZONTAL_SPACE.exec(text) !== null) index = HORIZONTAL_SPACE.lastIndex;
            if (index < text.length && text[index] === '#') {
                while (index < text.length && text[index] !== '\n') index += 1;
            }
            entries.push({ name, value: parsed.value });
            continue;
        }
        if (atLineEnd) {
            entries.push({ name, value: '' });
            continue;
        }
        // Unquoted value: ends at the line ending or at a `#` preceded by
        // horizontal whitespace; trailing horizontal whitespace is stripped.
        let end = index;
        while (end < text.length) {
            const current = text[end]!;
            if (current === '\n') break;
            if (current === '\r') {
                if (text[end + 1] !== '\n') return { ok: false };
                break;
            }
            if (current === '#' && end > index && isHorizontalSpace(text[end - 1])) break;
            end += 1;
        }
        const raw = text.slice(index, end);
        entries.push({ name, value: raw.replace(/[ \t]+$/, '') });
        index = end;
    }
    return { ok: true, entries };
}

// ---------------------------------------------------------------------------
// Structured redaction helpers
// ---------------------------------------------------------------------------

const ENV_KEY = /^(?:env|envcontent)$/i;
const SENSITIVE_OBJECT_KEY =
    /^(?:password|passwd|secret|token|api[_-]?key|credential|authorization)$/i;

/**
 * Known-secret values contributed by a call argument: parsed values of
 * `env`/`envContent` fields (string, array of strings or object) and values
 * of sensitive keys. Empty values are never used as patterns.
 */
export function collectKnownSecrets(value: unknown): string[] {
    const secrets: string[] = [];
    const visit = (node: unknown): void => {
        if (Array.isArray(node)) {
            for (const item of node) visit(item);
            return;
        }
        if (typeof node !== 'object' || node === null) return;
        for (const [key, item] of Object.entries(node)) {
            if (ENV_KEY.test(key)) {
                const parsed = envValues(item);
                for (const value of parsed) {
                    if (value.length > 0) secrets.push(value);
                }
                continue;
            }
            if (SENSITIVE_OBJECT_KEY.test(key) && typeof item === 'string' && item.length > 0) {
                secrets.push(item);
                continue;
            }
            visit(item);
        }
    };
    visit(value);
    return secrets;
}

/** Extract candidate `.env` values from a string, array or object field. */
function envValues(field: unknown): string[] {
    if (typeof field === 'string') {
        const parsed = parseDotenv(field);
        return parsed.ok ? parsed.entries.map((entry) => entry.value) : [];
    }
    if (Array.isArray(field) && field.every((item) => typeof item === 'string')) {
        const parsed = parseDotenv(field.join('\n'));
        return parsed.ok ? parsed.entries.map((entry) => entry.value) : [];
    }
    if (typeof field === 'object' && field !== null && !Array.isArray(field)) {
        return Object.values(field).filter(
            (item): item is string => typeof item === 'string' && item.length > 0,
        );
    }
    return [];
}

/**
 * Variable names of an `.env` field in source order, for `envKeys` output.
 * Returns undefined when the field cannot be parsed; the caller must then
 * suppress the entire field and emit `env-unparsed`.
 */
export function envFieldNames(field: unknown): string[] | undefined {
    if (
        typeof field === 'string' ||
        (Array.isArray(field) && field.every((i) => typeof i === 'string'))
    ) {
        const text = typeof field === 'string' ? field : field.join('\n');
        const parsed = parseDotenv(text);
        return parsed.ok ? parsed.entries.map((entry) => entry.name) : undefined;
    }
    if (typeof field === 'object' && field !== null && !Array.isArray(field)) {
        return Object.keys(field);
    }
    return undefined;
}

/**
 * Structured redaction for audit and diagnostic records: `.env` fields are
 * replaced by their variable names (or fully suppressed when unparsable),
 * sensitive keys are replaced, and strings get known-secret masking.
 */
export function redactStructured(value: unknown, secrets: readonly string[]): unknown {
    if (typeof value === 'string') return maskKnownSecrets(value, secrets);
    if (Array.isArray(value)) return value.map((item) => redactStructured(item, secrets));
    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => {
                if (ENV_KEY.test(key)) {
                    const names = envFieldNames(item);
                    return [key, names ?? REDACTED];
                }
                if (SENSITIVE_OBJECT_KEY.test(key)) return [key, REDACTED];
                return [key, redactStructured(item, secrets)];
            }),
        );
    }
    return value;
}

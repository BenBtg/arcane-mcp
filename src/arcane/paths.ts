/**
 * Validation and encoding of Arcane path segments (task T008).
 *
 * Resource IDs, project and container names travel inside URL paths. The shared
 * behavioural contract rejects malformed path segments before the target
 * operation, so validation happens here, once, and encoding is applied only to
 * values that passed it.
 *
 * Percent handling follows the shared `path-valid-literal-percent` fixture:
 * valid `%HH` escapes are decoded and the decoded form is validated for
 * forbidden shapes and UTF-8 validity, while malformed escapes are literal
 * text. The original input is then percent-encoded exactly once.
 */

/** Characters that must never appear in a raw or decoded path segment. */
const FORBIDDEN_CHARACTERS = /[/\\?#]/;

/** C0 controls, DEL and Unicode line/paragraph separators. */
// eslint-disable-next-line no-control-regex -- detecting control characters is the point
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/;

const HEX_ESCAPE = /^[0-9A-Fa-f]{2}$/;

function hasUnpairedSurrogate(value: string): boolean {
    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index);
        if (code >= 0xd800 && code <= 0xdbff) {
            // High surrogate: the next code unit must be a low surrogate.
            const next = value.charCodeAt(index + 1);
            if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
            index += 1;
        } else if (code >= 0xdc00 && code <= 0xdfff) {
            // Low surrogate reached without a preceding high surrogate.
            return true;
        }
    }
    return false;
}

/**
 * Decode valid `%HH` escapes into their byte form and re-interpret as UTF-8.
 * Malformed escapes (for example `%2g` or a trailing `%`) are literal text.
 * Returns undefined when the decoded bytes are not valid UTF-8.
 */
function decodePercentEscapesOnce(value: string): string | undefined {
    const bytes: number[] = [];
    const encoder = new TextEncoder();
    let index = 0;
    let plainStart = 0;
    const flushPlain = (end: number): void => {
        if (end > plainStart) {
            for (const byte of encoder.encode(value.slice(plainStart, end))) bytes.push(byte);
        }
    };
    while (index < value.length) {
        if (value[index] === '%' && HEX_ESCAPE.test(value.slice(index + 1, index + 3))) {
            flushPlain(index);
            bytes.push(Number.parseInt(value.slice(index + 1, index + 3), 16));
            index += 3;
            plainStart = index;
            continue;
        }
        index += 1;
    }
    flushPlain(value.length);
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    } catch {
        return undefined;
    }
}

/**
 * Validate a single raw path segment. Returns the value unchanged when valid.
 * Throws a fixed-message error otherwise; the message never echoes the value.
 */
export function validatePathSegment(value: unknown): string {
    if (typeof value !== 'string') {
        throw new Error('Invalid path segment: expected a string.');
    }
    if (value.length === 0) {
        throw new Error('Invalid path segment: must not be empty.');
    }
    if (value.trim().length === 0) {
        throw new Error('Invalid path segment: must contain non-whitespace content.');
    }
    if (value === '.' || value === '..') {
        throw new Error('Invalid path segment: traversal is not allowed.');
    }
    if (FORBIDDEN_CHARACTERS.test(value)) {
        throw new Error('Invalid path segment: contains a forbidden character.');
    }
    if (CONTROL_CHARACTERS.test(value)) {
        throw new Error('Invalid path segment: contains a control character.');
    }
    if (hasUnpairedSurrogate(value)) {
        throw new Error('Invalid path segment: contains an unpaired surrogate.');
    }
    // The shared read-inputs contract requires repeated decoding: a value is
    // rejected when any decoded form (for example `%252F` -> `%2F` -> `/`)
    // contains a forbidden shape, even though the original stays unchanged.
    let decoded = value;
    for (let pass = 0; pass < 32; pass += 1) {
        const next = decodePercentEscapesOnce(decoded);
        if (next === undefined) {
            throw new Error('Invalid path segment: escape sequences are not valid UTF-8.');
        }
        if (next === '.' || next === '..') {
            throw new Error('Invalid path segment: traversal is not allowed.');
        }
        if (FORBIDDEN_CHARACTERS.test(next) || CONTROL_CHARACTERS.test(next)) {
            throw new Error('Invalid path segment: decoded value contains a forbidden character.');
        }
        if (next === decoded) break;
        decoded = next;
    }
    return value;
}

/** Validate and then percent-encode a single raw path segment, exactly once. */
export function encodePathSegment(value: unknown): string {
    return encodeURIComponent(validatePathSegment(value));
}

/**
 * Validation and encoding of Arcane path segments (task T008).
 *
 * Resource IDs, project and container names travel inside URL paths. The shared
 * behavioural contract rejects malformed path segments before the target
 * operation, so validation happens here, once, and encoding is applied only to
 * values that passed it.
 */

/** Characters that must never appear in a raw path segment. */
const FORBIDDEN_CHARACTERS = /[/\\?#%]/;

/** C0 controls, DEL and Unicode line/paragraph separators. */
// eslint-disable-next-line no-control-regex -- detecting control characters is the point
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/;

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
    return value;
}

/** Validate and then percent-encode a single raw path segment. */
export function encodePathSegment(value: unknown): string {
    return encodeURIComponent(validatePathSegment(value));
}

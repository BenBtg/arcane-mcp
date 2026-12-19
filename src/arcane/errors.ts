/**
 * Fixed, safe error representation (task T009).
 *
 * The behavioural contract forbids returning or logging upstream freeform
 * title, detail, field errors or exception text. Every `ArcaneError` carries a
 * fixed summary, the actual HTTP status when one was received, and — only when
 * the upstream refusal identifies an exact pinned allowlisted permission — the
 * allowlisted permission name. Upstream text is scanned for allowlisted
 * permissions but never stored.
 */

export const ERROR_KINDS = [
    'validation',
    'disabled',
    'transport',
    'invalid-response',
    'http',
    'stream',
    'audit',
    'environment',
] as const;

export type ErrorKind = (typeof ERROR_KINDS)[number];

const SAFE_SUMMARIES: Record<ErrorKind, string> = {
    validation: 'Invalid tool input.',
    disabled: 'Tool is not enabled.',
    transport: 'Arcane request could not be completed.',
    'invalid-response': 'Arcane returned an unusable response.',
    http: 'Arcane request failed.',
    stream: 'Arcane stream ended without a terminal result.',
    audit: 'Audit logging failed.',
    environment: 'No unambiguous Arcane environment could be selected.',
};

export interface ArcaneErrorOptions {
    status?: number;
    operationId?: string;
    permission?: string;
}

export class ArcaneError extends Error {
    readonly kind: ErrorKind;
    readonly status: number | undefined;
    readonly operationId: string | undefined;
    readonly permission: string | undefined;

    constructor(kind: ErrorKind, options: ArcaneErrorOptions = {}) {
        const summary =
            kind === 'http' && options.status !== undefined
                ? `${SAFE_SUMMARIES.http} HTTP ${String(options.status)}.`
                : SAFE_SUMMARIES[kind];
        super(summary);
        this.name = 'ArcaneError';
        this.kind = kind;
        this.status = options.status;
        this.operationId = options.operationId;
        this.permission = options.permission;
    }
}

/** Candidate permission-shaped tokens in freeform text. */
const PERMISSION_TOKEN = /[A-Za-z0-9_-]+(?::[A-Za-z0-9_-]+)+/g;

/**
 * Return the first token in `text` that exactly matches the pinned permission
 * allowlist, or undefined. Only the allowlisted name is returned; the
 * surrounding text is discarded.
 */
export function identifyPermission(
    text: string | undefined,
    allowlist: ReadonlySet<string>,
): string | undefined {
    if (text === undefined || text.length === 0) return undefined;
    for (const candidate of text.match(PERMISSION_TOKEN) ?? []) {
        if (allowlist.has(candidate)) return candidate;
    }
    return undefined;
}

/** Collect every string value inside a parsed response body, for permission scanning. */
function collectStrings(value: unknown, collected: string[]): void {
    if (typeof value === 'string') {
        collected.push(value);
    } else if (Array.isArray(value)) {
        for (const item of value) collectStrings(item, collected);
    } else if (typeof value === 'object' && value !== null) {
        for (const item of Object.values(value)) collectStrings(item, collected);
    }
}

/**
 * Build the safe HTTP error for a non-OK response. The parsed body is scanned
 * only to identify an allowlisted permission; no upstream text is retained.
 */
export function httpError(
    status: number,
    body: unknown,
    allowlist: ReadonlySet<string>,
    operationId?: string,
): ArcaneError {
    const strings: string[] = [];
    collectStrings(body, strings);
    let permission: string | undefined;
    for (const text of strings) {
        permission = identifyPermission(text, allowlist);
        if (permission !== undefined) break;
    }
    return new ArcaneError('http', { status, operationId, permission });
}

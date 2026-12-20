/**
 * Structured, secret-safe JSON-line audit logging (tasks T017, T048).
 *
 * Implements data-model.md AuditRecord redaction rules and contracts/audit.md:
 * - primary sink is stderr in stdio mode and stdout in HTTP mode;
 * - optional AUDIT_LOG_FILE is opened per-append with O_APPEND (rotation-safe);
 * - composeContent is replaced by { length, sha256 };
 * - envContent, container env entries, credentials and auth headers are never copied;
 * - startup fails if a configured audit file cannot be opened for appending;
 * - preflight writable check runs before any mutation.
 */
import { createHash } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { access, open } from 'node:fs/promises';
import type { ToolClass } from '../catalogue.js';
import { redactStructured } from './redact.js';

export type AuditOutcome = 'success' | 'failed' | 'unknown' | 'refused' | 'error';

export interface AuditRecord {
    ts: string;
    event: 'tool_call' | 'auth_refused';
    tool?: string;
    class?: ToolClass;
    client: string;
    environment?: string;
    args?: Record<string, unknown>;
    outcome: AuditOutcome;
    status?: number;
    activityId?: string;
    durationMs: number;
    auditFailure?: true;
}

export interface ComposeAuditSummary {
    length: number;
    sha256: string;
}

export function summarizeComposeForAudit(content: string): ComposeAuditSummary {
    return {
        length: Buffer.byteLength(content, 'utf8'),
        sha256: createHash('sha256').update(content, 'utf8').digest('hex'),
    };
}

/**
 * Redact tool arguments for AuditRecord per data-model.md:
 * - envContent and container env entries are never copied;
 * - composeContent is replaced by its UTF-8 byte length and SHA-256 hex digest;
 * - remaining fields go through redactStructured with all known secrets.
 */
export function sanitizeAuditArgs(
    args: Record<string, unknown> | undefined,
    knownSecrets: readonly string[],
): Record<string, unknown> {
    if (args === undefined) return {};
    const copy: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(args)) {
        if (key === 'envContent' || key === 'env') {
            continue;
        }
        if (key === 'composeContent' && typeof value === 'string') {
            copy['composeContent'] = summarizeComposeForAudit(value);
            continue;
        }
        copy[key] = value;
    }
    return redactStructured(copy, knownSecrets) as Record<string, unknown>;
}

export interface AuditSink {
    write(line: string): Promise<void> | void;
}

export interface AuditLoggerOptions {
    primary: AuditSink;
    diagnostic?: (message: string) => void;
    auditLogFile?: string;
}

export const AUDIT_FILE_FAILURE_DIAGNOSTIC = 'Failed to append audit record to audit log file.';
export const PRIMARY_AUDIT_FAILURE_DIAGNOSTIC = 'Primary audit sink write failed.';

export class AuditLogger {
    readonly #primary: AuditSink;
    readonly #diagnostic: (message: string) => void;
    readonly #auditLogFile: string | undefined;
    #primaryFailed = false;

    constructor(options: AuditLoggerOptions) {
        this.#primary = options.primary;
        this.#diagnostic =
            options.diagnostic ??
            ((msg: string) => {
                process.stderr.write(`${msg}\n`);
            });
        this.#auditLogFile = options.auditLogFile;
    }

    get primaryFailed(): boolean {
        return this.#primaryFailed;
    }

    /** Verify configured audit file can be opened for appending at startup. */
    async verifyStartup(): Promise<void> {
        if (this.#auditLogFile === undefined) return;
        let handle;
        try {
            handle = await open(this.#auditLogFile, 'a', 0o600);
        } catch {
            throw new Error('Configured audit log file cannot be opened for appending.');
        } finally {
            await handle?.close();
        }
    }

    /** Best-effort writable preflight before sending any Arcane mutation. */
    async preflightMutation(): Promise<boolean> {
        if (this.#primaryFailed) return false;
        if (this.#auditLogFile === undefined) return true;
        try {
            await access(this.#auditLogFile, fsConstants.W_OK);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Emit one JSON-line audit record. Appends to the optional audit file first
     * (using O_APPEND for rotation safety), then writes to the primary sink.
     * Returns whether any sink failed.
     */
    async emit(record: AuditRecord): Promise<{ fileFailed: boolean; primaryFailed: boolean }> {
        let fileFailed = false;
        let primaryFailed = false;

        if (this.#auditLogFile !== undefined) {
            const line = `${JSON.stringify(record)}\n`;
            let handle;
            try {
                handle = await open(this.#auditLogFile, 'a', 0o600);
                await handle.writeFile(line, 'utf8');
            } catch {
                fileFailed = true;
                try {
                    this.#diagnostic(AUDIT_FILE_FAILURE_DIAGNOSTIC);
                } catch {
                    // Best-effort diagnostic only.
                }
            } finally {
                await handle?.close().catch(() => undefined);
            }
        }

        const primaryRecord: AuditRecord = fileFailed ? { ...record, auditFailure: true } : record;
        const primaryLine = `${JSON.stringify(primaryRecord)}\n`;
        try {
            await this.#primary.write(primaryLine);
        } catch {
            primaryFailed = true;
            this.#primaryFailed = true;
            try {
                this.#diagnostic(PRIMARY_AUDIT_FAILURE_DIAGNOSTIC);
            } catch {
                // Best-effort diagnostic only.
            }
        }

        return { fileFailed, primaryFailed };
    }
}

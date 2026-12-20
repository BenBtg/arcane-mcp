import { mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    AuditLogger,
    sanitizeAuditArgs,
    summarizeComposeForAudit,
} from '../../src/security/audit.js';

describe('audit logging and redaction (T017, T048, T066)', () => {
    it('replaces composeContent with length and sha256 and strips envContent/env', () => {
        const compose = 'services:\n  web:\n    image: nginx:alpine\n';
        const sanitized = sanitizeAuditArgs(
            {
                projectId: 'proj-1',
                composeContent: compose,
                envContent: 'DB_PASS=super-secret-123',
                env: ['TOKEN=another-secret-456'],
            },
            ['super-secret-123', 'another-secret-456'],
        );
        expect(sanitized['envContent']).toBeUndefined();
        expect(sanitized['env']).toBeUndefined();
        expect(sanitized['composeContent']).toEqual(summarizeComposeForAudit(compose));
        expect(JSON.stringify(sanitized)).not.toContain('super-secret-123');
        expect(JSON.stringify(sanitized)).not.toContain('another-secret-456');
    });

    it('supports rotation-safe append to AUDIT_LOG_FILE and emits one JSON line per call (T048)', async () => {
        const dir = await mkdtemp(path.join(os.tmpdir(), 'arcane-audit-'));
        try {
            const logFile = path.join(dir, 'audit.jsonl');
            const primaryLines: string[] = [];
            const logger = new AuditLogger({
                primary: {
                    write: (line) => {
                        primaryLines.push(line);
                    },
                },
                auditLogFile: logFile,
            });
            await logger.verifyStartup();

            await logger.emit({
                ts: '2026-12-20T00:00:00.000Z',
                event: 'tool_call',
                tool: 'project_list',
                class: 'read',
                client: 'stdio',
                outcome: 'success',
                durationMs: 12,
            });

            // Simulate log rotation by renaming the file while logger is live
            const rotated = path.join(dir, 'audit.jsonl.1');
            await rename(logFile, rotated);

            await logger.emit({
                ts: '2026-12-20T00:00:01.000Z',
                event: 'tool_call',
                tool: 'project_deploy',
                class: 'write',
                client: 'stdio',
                outcome: 'success',
                durationMs: 55,
            });

            expect(primaryLines).toHaveLength(2);
            const oldContent = (await readFile(rotated, 'utf8')).trim().split('\n');
            const newContent = (await readFile(logFile, 'utf8')).trim().split('\n');
            expect(oldContent).toHaveLength(1);
            expect(newContent).toHaveLength(1);
            expect(JSON.parse(oldContent[0]!).tool).toBe('project_list');
            expect(JSON.parse(newContent[0]!).tool).toBe('project_deploy');
        } finally {
            await rm(dir, { recursive: true, force: true });
        }
    });

    it('fails startup if AUDIT_LOG_FILE cannot be opened and marks primary record on append failure', async () => {
        const badLogger = new AuditLogger({
            primary: { write: () => undefined },
            auditLogFile: '/nonexistent-dir-arcane-test/audit.jsonl',
        });
        await expect(badLogger.verifyStartup()).rejects.toThrow();

        const primary: string[] = [];
        const diagnostics: string[] = [];
        const failingFileLogger = new AuditLogger({
            primary: {
                write: (line) => {
                    primary.push(line);
                },
            },
            diagnostic: (msg) => {
                diagnostics.push(msg);
            },
            auditLogFile: '/nonexistent-dir-arcane-test/audit.jsonl',
        });
        const status = await failingFileLogger.emit({
            ts: '2026-12-20T00:00:00.000Z',
            event: 'tool_call',
            tool: 'project_get',
            class: 'read',
            client: 'stdio',
            outcome: 'success',
            durationMs: 5,
        });
        expect(status.fileFailed).toBe(true);
        expect(status.primaryFailed).toBe(false);
        expect(JSON.parse(primary[0]!).auditFailure).toBe(true);
        expect(diagnostics.length).toBe(1);
        expect(diagnostics[0]).not.toContain('/nonexistent-dir-arcane-test');
    });
});

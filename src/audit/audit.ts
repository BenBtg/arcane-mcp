import { createHash } from 'node:crypto';
import type { Writable } from 'node:stream';
import type { ToolClass } from '../catalogue/types.js';
import { collectSecrets, redact } from '../security/redact.js';

export interface AuditInput {
  tool: string;
  class: ToolClass | 'unknown';
  args: Record<string, unknown>;
  outcome: 'success' | 'failed' | 'unknown' | 'refused' | 'error';
  durationMs: number;
  client?: string;
  environment?: string;
  status?: number;
  activityId?: string;
}

export function createAuditRecord(input: AuditInput, secrets: readonly string[] = []) {
  const args = { ...input.args };
  const allSecrets = [...secrets, ...collectSecrets(input.args)];
  const safe = (value: string | undefined) => {
    if (value === undefined) return undefined;
    const result = redact(value, allSecrets);
    return typeof result === 'string' ? result : '[REDACTED]';
  };
  if (typeof args.composeContent === 'string') {
    args.composeContent = {
      length: args.composeContent.length,
      sha256: createHash('sha256').update(args.composeContent).digest('hex'),
    };
  }

  return {
    ts: new Date().toISOString(),
    event: 'tool_call',
    ...input,
    tool: safe(input.tool),
    client: safe(input.client),
    environment: safe(input.environment),
    activityId: safe(input.activityId),
    args: redact(args, allSecrets),
  };
}

export function createAuditWriter(stream: Writable) {
  return (record: ReturnType<typeof createAuditRecord>): Promise<void> =>
    new Promise((resolve, reject) => {
      stream.write(`${JSON.stringify(record)}\n`, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
}

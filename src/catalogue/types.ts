import type { z } from 'zod';
import type { ArcaneClient } from '../arcane/client.js';
import type { operations } from '../arcane/generated.js';

export type ToolClass = 'read' | 'write' | 'destructive';
export type ToolPreset = 'read-only' | 'operator' | 'full';

export interface ToolAccess {
  name: string;
  group: string;
  class: ToolClass;
}

export interface ToolResult {
  text: string;
  isError?: boolean;
  outcome?: 'success' | 'failed' | 'unknown';
  status?: number;
  activityId?: string;
}

export interface ToolDef extends ToolAccess {
  title: string;
  description: string;
  operations: {
    operationId: keyof operations;
    fixedQuery?: Record<string, string>;
    parameters?: { path?: string[]; query?: string[] };
  }[];
  permissions: string[];
  input: z.ZodObject<z.ZodRawShape>;
  idempotent: boolean;
  openWorld: boolean;
  exampleInput: Record<string, unknown>;
  handler: (args: Record<string, unknown>, client: ArcaneClient) => Promise<ToolResult>;
}

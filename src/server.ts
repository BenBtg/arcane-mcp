import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { ArcaneClient } from './arcane/client.js';
import { ArcaneError } from './arcane/errors.js';
import { createAuditRecord } from './audit/audit.js';
import type { ToolDef } from './catalogue/types.js';
import { collectSecrets, redact } from './security/redact.js';

interface ServerOptions {
  prefix?: string;
  secrets?: readonly string[];
  client: ArcaneClient;
  audit: (record: ReturnType<typeof createAuditRecord>) => void | Promise<void>;
}

export function createServer(
  tools: readonly ToolDef[],
  enabled: ReadonlySet<string>,
  options: ServerOptions,
): McpServer {
  const server = new McpServer(
    { name: 'arcane-mcp', version: '0.1.0' },
    { capabilities: { tools: {} } },
  );
  const prefix = options.prefix ?? '';
  const byName = new Map(tools.map((tool) => [`${prefix}${tool.name}`, tool]));
  if (byName.size !== tools.length) throw new Error('Duplicate tool names');

  for (const tool of tools) {
    if (!enabled.has(tool.name)) continue;
    server.registerTool(
      `${prefix}${tool.name}`,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: {
          readOnlyHint: tool.class === 'read',
          destructiveHint: tool.class === 'destructive',
          idempotentHint: tool.idempotent,
          openWorldHint: tool.openWorld,
        },
      },
      async () => ({ content: [{ type: 'text', text: 'Tool request handler unavailable' }], isError: true }),
    );
  }

  server.server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const started = Date.now();
    const name = request.params.name;
    const tool = byName.get(name);
    const args = request.params.arguments ?? {};
    const secrets = [...(options.secrets ?? []), ...collectSecrets(args)];
    let outcome: 'success' | 'failed' | 'unknown' | 'refused' | 'error' = 'error';
    let status: number | undefined;
    let activityId: string | undefined;
    let text: string;
    let isError = true;
    try {
      if (!tool || !enabled.has(tool.name)) {
        outcome = 'refused';
        text = 'Tool is not enabled';
      } else {
        const parsed = tool.input.safeParse(args);
        if (!parsed.success) {
          outcome = 'refused';
          text = `Invalid tool arguments: ${parsed.error.issues.map((issue) => issue.path.join('.') || 'input').join(', ')}`;
        } else {
          const result = await tool.handler(parsed.data, options.client);
          outcome = result.outcome ?? (result.isError ? 'failed' : 'success');
          if (result.isError && outcome === 'success') outcome = 'failed';
          status = result.status;
          activityId = result.activityId;
          text = result.text;
          isError = result.isError === true || outcome !== 'success';
        }
      }
    } catch (error) {
      if (error instanceof ArcaneError) status = error.status;
      text = error instanceof Error ? error.message : 'Tool failed with a non-Error exception';
    }
    const safeText = redact(text, secrets);
    await options.audit(
      createAuditRecord(
        {
          tool: name,
          class: tool?.class ?? 'unknown',
          client: extra.authInfo?.clientId,
          args,
          outcome,
          status,
          activityId,
          durationMs: Date.now() - started,
        },
        secrets,
      ),
    );
    return {
      content: [{ type: 'text', text: typeof safeText === 'string' ? safeText : '[REDACTED]' }],
      isError,
    };
  });
  return server;
}

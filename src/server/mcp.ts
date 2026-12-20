/**
 * MCP Server factory (tasks T018, T019).
 *
 * Registers enabled tools with their materialized JSON Schema, annotations, and
 * optional prefix; routes all tools/call invocations through ToolExecutor so
 * disabled tools are refused and audited cleanly.
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { ToolExecutor } from '../tools/index.js';

export const SERVER_NAME = 'arcane-mcp';
export const SERVER_VERSION = '0.1.0';

export function createMcpServer(executor: ToolExecutor, clientLabel = 'stdio'): Server {
    const server = new Server(
        { name: SERVER_NAME, version: SERVER_VERSION },
        { capabilities: { tools: {} } },
    );

    server.setRequestHandler(ListToolsRequestSchema, async () => {
        return {
            tools: executor.enabledToolDefs.map((tool) => ({
                name: executor.publishedName(tool),
                title: tool.title,
                description: tool.description,
                inputSchema: executor.schemaFor(tool.name) as {
                    type: 'object';
                    properties?: Record<string, object>;
                    required?: string[];
                },
                annotations: {
                    readOnlyHint: tool.annotations.readOnlyHint,
                    destructiveHint: tool.annotations.destructiveHint,
                    idempotentHint: tool.annotations.idempotentHint,
                    openWorldHint: tool.annotations.openWorldHint,
                },
            })),
        };
    });

    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const result = await executor.execute(
            request.params.name,
            request.params.arguments as Record<string, unknown> | undefined,
            clientLabel,
        );
        return {
            content: result.content,
            structuredContent: result.structuredContent as unknown as Record<string, unknown>,
            isError: result.isError,
        };
    });

    return server;
}

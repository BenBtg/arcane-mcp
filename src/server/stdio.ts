/**
 * Stdio MCP transport runner (task T029).
 */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { ToolExecutor } from '../tools/index.js';
import { createMcpServer } from './mcp.js';

export async function runStdioServer(executor: ToolExecutor): Promise<void> {
    const server = createMcpServer(executor, 'stdio');
    const transport = new StdioServerTransport();
    await server.connect(transport);
}

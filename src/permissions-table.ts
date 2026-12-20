/**
 * Generates the Markdown permission table from the tool catalogue (task T031).
 */
import { CATALOGUE } from './catalogue.js';

export function renderPermissionsTable(): string {
    const lines: string[] = [
        '# Arcane MCP Tool Permissions',
        '',
        '<!-- Generated from src/catalogue.ts. Do not edit manually. -->',
        '',
        '| Tool | Group | Class | Operation IDs | Required Arcane Permissions |',
        '|---|---|---|---|---|',
    ];
    for (const tool of CATALOGUE) {
        const ops = tool.operations
            .map((op) => {
                if (op.fixedQuery === undefined) return `\`${op.operationId}\``;
                const q = Object.entries(op.fixedQuery)
                    .map(([k, v]) => `${k}=${v}`)
                    .join('&');
                return `\`${op.operationId}\` (${q})`;
            })
            .join(', ');
        const perms =
            tool.permissions.length === 0
                ? '_(authenticated)_'
                : tool.permissions.map((p) => `\`${p}\``).join(', ');
        lines.push(`| \`${tool.name}\` | \`${tool.group}\` | ${tool.class} | ${ops} | ${perms} |`);
    }
    lines.push('');
    return lines.join('\n');
}

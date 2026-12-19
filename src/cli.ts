/**
 * Command-line entry for the arcane-mcp server.
 *
 * The contracts (specs/001-arcane-mcp-v1/contracts/config.md) define two commands:
 * - `serve`: start the MCP server over the configured transport (stdio or HTTP).
 * - `check`: run configuration and connectivity checks against the pinned Arcane API.
 *
 * Both are not implemented yet; this entry point establishes the project layout
 * (task T001) and the invocation contract the conformance fixtures expect.
 */

export const COMMANDS = ['serve', 'check'] as const;

export type Command = (typeof COMMANDS)[number];

export interface RunResult {
    exitCode: number;
    stderr?: string;
}

export function isCommand(value: string | undefined): value is Command {
    return value !== undefined && (COMMANDS as readonly string[]).includes(value);
}

export function run(argv: readonly string[]): RunResult {
    const command = argv[0];
    if (!isCommand(command)) {
        return { exitCode: 1, stderr: `Usage: arcane-mcp <${COMMANDS.join('|')}>` };
    }
    return {
        exitCode: 1,
        stderr: `The \`${command}\` command is not implemented yet.`,
    };
}

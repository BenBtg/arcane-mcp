import { describe, expect, it } from 'vitest';
import { COMMANDS, isCommand, run } from '../src/cli.js';

describe('cli entry', () => {
    it('accepts the contract commands', () => {
        expect(COMMANDS).toEqual(['serve', 'check']);
        for (const command of COMMANDS) {
            expect(isCommand(command)).toBe(true);
        }
    });

    it('rejects unknown commands and arguments', () => {
        expect(isCommand('deploy')).toBe(false);
        expect(isCommand(undefined)).toBe(false);
    });

    it('reports the usage for a missing command', () => {
        const result = run([]);
        expect(result.exitCode).toBe(1);
        expect(result.stderr).toContain('Usage: arcane-mcp <serve|check>');
    });

    it('reports known commands as not implemented until the server exists', () => {
        for (const command of COMMANDS) {
            const result = run([command]);
            expect(result.exitCode).toBe(1);
            expect(result.stderr).toContain('not implemented yet');
        }
    });
});

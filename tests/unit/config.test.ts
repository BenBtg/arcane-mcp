import { describe, expect, it } from 'vitest';
import { loadConfig, parseConfig } from '../../src/config.js';

describe('configuration', () => {
  const required = { ARCANE_URL: 'http://arcane:3552', ARCANE_API_KEY: 'secret-key' };

  it('uses environment over file and safe defaults', () => {
    const config = parseConfig(
      { ...required, ARCANE_TOOL_PRESET: 'operator' },
      { ARCANE_TOOL_PRESET: 'full', ARCANE_ENABLE: 'projects-write,project_destroy' },
    );
    expect(config.preset).toBe('operator');
    expect(config.enable).toEqual(['projects-write', 'project_destroy']);
    expect(config.deployTimeoutSeconds).toBe(600);
    expect(config.transport).toBe('stdio');
  });

  it('rejects unknown file keys and invalid values', () => {
    expect(() => parseConfig(required, { ARCANE_UNKNOWN: 'x' })).toThrow();
    expect(() => parseConfig({ ...required, ARCANE_UNKNOWN: 'x' })).toThrow();
    expect(() => parseConfig({ ...required, ARCANE_TOOL_PRESET: 'typo' })).toThrow();
    expect(() => parseConfig({ ...required, ARCANE_DEPLOY_TIMEOUT_S: '0' })).toThrow();
    expect(() => parseConfig({ ...required, MCP_PORTAL_ID: 'not_valid' })).toThrow();
  });

  it('never serializes credentials', () => {
    const config = parseConfig({ ...required, MCP_AUTH_TOKEN: 'bearer-secret' });
    expect(JSON.stringify(config)).not.toContain('secret-key');
    expect(JSON.stringify(config)).not.toContain('bearer-secret');
    expect(config.apiKey.reveal()).toBe('secret-key');
  });

  it('requires HTTP authentication unless explicitly loopback-only', () => {
    expect(() => parseConfig({ ...required, MCP_TRANSPORT: 'http' })).toThrow();
    expect(() =>
      parseConfig({ ...required, MCP_TRANSPORT: 'http', MCP_AUTH_DISABLED: 'true' }),
    ).toThrow();
    expect(() =>
      parseConfig({
        ...required,
        MCP_TRANSPORT: 'http',
        MCP_AUTH_DISABLED: 'true',
        MCP_HTTP_HOST: '127.0.0.1',
      }),
    ).not.toThrow();
  });

  it('loads the configured JSON file before applying environment overrides', async () => {
    const config = await loadConfig(
      { ARCANE_CONFIG: '/config/test.json', ARCANE_TOOL_PRESET: 'operator' },
      async (path) => {
        expect(path).toBe('/config/test.json');
        return JSON.stringify({ ...required, ARCANE_TOOL_PRESET: 'full' });
      },
    );
    expect(config.preset).toBe('operator');
    expect(config.apiKey.reveal()).toBe('secret-key');
  });

  it('fails when an explicitly selected config file is missing', async () => {
    const missing = Object.assign(new Error('missing'), { code: 'ENOENT' });
    await expect(
      loadConfig({ ...required, ARCANE_CONFIG: '/missing' }, async () => {
        throw missing;
      }),
    ).rejects.toThrow('missing');
  });
});

import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createAuditRecord, createAuditWriter } from '../../src/audit/audit.js';

describe('audit records', () => {
  it('redacts secrets and summarizes compose content', () => {
    const record = createAuditRecord(
      {
        tool: 'project_create',
        class: 'write',
        args: { composeContent: 'services: {}', envContent: 'TOKEN=secret' },
        outcome: 'success',
        durationMs: 42,
      },
      ['secret'],
    );
    expect(record.args).toEqual({
      composeContent: {
        length: 12,
        sha256: 'd4fd3af6d6ccdaeefeec3b0c2fe3ae2d5dde874cc4ed1b7acbb2cec4dfdfe032',
      },
      envContent: ['TOKEN'],
    });
    expect(JSON.stringify(record)).not.toContain('secret');
  });

  it('redacts known secrets outside argument fields too', () => {
    const record = createAuditRecord(
      {
        tool: 'unknown-secret',
        class: 'unknown',
        args: { envContent: 'TOKEN=secret' },
        outcome: 'refused',
        durationMs: 1,
        client: 'secret',
      },
    );
    expect(JSON.stringify(record)).not.toContain('secret');
  });

  it('writes one JSON line and reports stream errors', async () => {
    let output = '';
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        output += chunk.toString();
        callback();
      },
    });
    const record = createAuditRecord({
      tool: 'container_get',
      class: 'read',
      args: {},
      outcome: 'success',
      durationMs: 1,
    });
    await createAuditWriter(stream)(record);
    expect(output.split('\n')).toHaveLength(2);
    expect(JSON.parse(output)).toMatchObject({ event: 'tool_call', tool: 'container_get' });
    const failing = new Writable({
      write(_chunk, _encoding, callback) {
        callback(new Error('audit unavailable'));
      },
    });
    failing.on('error', () => {});
    await expect(createAuditWriter(failing)(record)).rejects.toThrow('audit unavailable');
  });
});

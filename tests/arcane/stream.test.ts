import { describe, expect, it } from 'vitest';
import { readJsonStream } from '../../src/arcane/stream.js';

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder();
    return new ReadableStream<Uint8Array>({
        start(controller) {
            for (const c of chunks) controller.enqueue(encoder.encode(c));
            controller.close();
        },
    });
}

describe('application/x-json-stream reader (T034, T035)', () => {
    it('parses activity, raw progress, and done=true as success and ignores trailing lines', async () => {
        const body = streamFromChunks([
            '{"type":"activity","activityId":"act-1"}\n',
            'pulling image layer 1\n',
            '{"message":"starting container"}\n',
            '{"done":true}\n',
            '{"error":"ignored after terminal"}\n',
        ]);
        const out = await readJsonStream(body, { maxLineBytes: 1024, timeoutMs: 5000 });
        expect(out.result).toBe('success');
        expect(out.activityId).toBe('act-1');
        expect(out.progressEvents).toBe(2);
    });

    it('returns safe failure on error event and gives error precedence over done', async () => {
        const body = streamFromChunks([
            '{"type":"activity","activityId":"act-2"}\n',
            '{"done":true,"error":"secret-upstream-detail"}\n',
        ]);
        const out = await readJsonStream(body, { maxLineBytes: 1024, timeoutMs: 5000 });
        expect(out.result).toBe('failed');
        expect(out.activityId).toBe('act-2');
        expect(JSON.stringify(out)).not.toContain('secret-upstream-detail');
    });

    it('returns unknown on EOF without terminal event, oversized line, or timeout', async () => {
        const eofOut = await readJsonStream(
            streamFromChunks(['{"type":"activity","activityId":"act-3"}\n{"message":"working"}\n']),
            { maxLineBytes: 1024, timeoutMs: 5000 },
        );
        expect(eofOut.result).toBe('unknown');
        expect(eofOut.activityId).toBe('act-3');

        const overOut = await readJsonStream(
            streamFromChunks(['x'.repeat(200) + '\n{"done":true}\n']),
            { maxLineBytes: 64, timeoutMs: 5000 },
        );
        expect(overOut.result).toBe('unknown');

        const neverEnds = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(
                    new TextEncoder().encode('{"type":"activity","activityId":"act-t"}\n'),
                );
            },
        });
        const timeoutOut = await readJsonStream(neverEnds, { maxLineBytes: 1024, timeoutMs: 40 });
        expect(timeoutOut.result).toBe('unknown');
        expect(timeoutOut.activityId).toBe('act-t');
    });
});

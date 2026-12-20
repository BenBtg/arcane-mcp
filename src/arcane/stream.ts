/**
 * Reader for Arcane `application/x-json-stream` responses (tasks T034, T035).
 *
 * Implements data-model.md `StreamOutcome.result` and contracts/write-outputs.md:
 * - enforces ARCANE_STREAM_LINE_MAX_BYTES on raw decoded bytes before UTF-8 decoding
 *   (excluding LF, including CR);
 * - captures first activityId from `{"type":"activity", ...}`;
 * - counts nonterminal progress events (arbitrary progress text is never retained);
 * - terminates on first terminal event: `{"done":true}` -> success,
 *   `{"error":...}` -> failed (safe category only, never upstream error text);
 * - ignores lines after first terminal event;
 * - processes final nonempty unterminated line at EOF;
 * - EOF, oversized line, invalid JSON or timeout without a terminal event -> unknown.
 */

export type StreamResultState = 'success' | 'failed' | 'unknown';

export interface StreamOutcome {
    activityId?: string;
    result: StreamResultState;
    error?: string;
    progressEvents: number;
    durationMs: number;
}

export interface ReadStreamOptions {
    maxLineBytes: number;
    timeoutMs: number;
    now?: () => number;
}

function concatBytes(parts: Uint8Array[], totalLength: number): Uint8Array {
    const out = new Uint8Array(totalLength);
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.byteLength;
    }
    return out;
}

function processLine(
    lineBytes: Uint8Array,
    state: {
        activityId?: string;
        progressEvents: number;
        terminal?: { result: 'success' | 'failed'; error?: string };
    },
): void {
    if (state.terminal !== undefined) return;
    // Strip optional trailing CR before checking emptiness
    const trimmedBytes =
        lineBytes.byteLength > 0 && lineBytes[lineBytes.byteLength - 1] === 0x0d
            ? lineBytes.subarray(0, lineBytes.byteLength - 1)
            : lineBytes;
    const text = new TextDecoder('utf-8', { fatal: false }).decode(trimmedBytes).trim();
    if (text.length === 0) return;

    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        // Raw non-JSON progress line counts as a nonterminal progress event.
        state.progressEvents += 1;
        return;
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return;
    const record = parsed as Record<string, unknown>;

    if (record['type'] === 'activity') {
        if (state.activityId === undefined) {
            if (typeof record['activityId'] === 'string' && record['activityId'].length > 0) {
                state.activityId = record['activityId'];
            } else if (typeof record['id'] === 'string' && record['id'].length > 0) {
                state.activityId = record['id'];
            }
        }
        return;
    }

    if (
        'error' in record &&
        record['error'] !== undefined &&
        record['error'] !== null &&
        record['error'] !== false
    ) {
        state.terminal = { result: 'failed', error: 'stream-error' };
        return;
    }
    if (record['done'] === true) {
        state.terminal = { result: 'success' };
        return;
    }
    state.progressEvents += 1;
}

/**
 * Consume an `application/x-json-stream` ReadableStream<Uint8Array> and return
 * a safe `StreamOutcome`. Never throws; all transport/timeout/oversized/EOF
 * anomalies before a terminal event return `result: 'unknown'`.
 */
export async function readJsonStream(
    body: ReadableStream<Uint8Array> | null,
    options: ReadStreamOptions,
): Promise<StreamOutcome> {
    const now = options.now ?? (() => performance.now());
    const startMs = now();
    const state: {
        activityId?: string;
        progressEvents: number;
        terminal?: { result: 'success' | 'failed'; error?: string };
    } = { progressEvents: 0 };

    if (body === null) {
        return {
            result: 'unknown',
            error: 'eof-without-terminal',
            progressEvents: 0,
            durationMs: Math.max(0, Math.round(now() - startMs)),
        };
    }

    const reader = body.getReader();
    const lineChunks: Uint8Array[] = [];
    let lineBytesCount = 0;
    let timedOut = false;
    let oversized = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<{ timeout: true }>((resolve) => {
        timer = setTimeout(() => {
            timedOut = true;
            void reader.cancel().catch(() => undefined);
            resolve({ timeout: true });
        }, options.timeoutMs);
    });

    try {
        while (state.terminal === undefined) {
            const next = await Promise.race([reader.read(), timeoutPromise]);
            if ('timeout' in next) break;
            if (next.done) break;

            const chunk = next.value;
            let start = 0;
            for (let i = 0; i < chunk.byteLength; i += 1) {
                if (chunk[i] === 0x0a) {
                    const slice = chunk.subarray(start, i);
                    lineBytesCount += slice.byteLength;
                    if (lineBytesCount > options.maxLineBytes) {
                        oversized = true;
                        await reader.cancel().catch(() => undefined);
                        break;
                    }
                    lineChunks.push(slice);
                    processLine(concatBytes(lineChunks, lineBytesCount), state);
                    lineChunks.length = 0;
                    lineBytesCount = 0;
                    start = i + 1;
                    if (state.terminal !== undefined) {
                        await reader.cancel().catch(() => undefined);
                        break;
                    }
                }
            }
            if (oversized || state.terminal !== undefined) break;
            if (start < chunk.byteLength) {
                const rem = chunk.subarray(start);
                lineBytesCount += rem.byteLength;
                if (lineBytesCount > options.maxLineBytes) {
                    oversized = true;
                    await reader.cancel().catch(() => undefined);
                    break;
                }
                lineChunks.push(rem);
            }
        }

        // Process final nonempty unterminated line at EOF
        if (!timedOut && !oversized && state.terminal === undefined && lineBytesCount > 0) {
            processLine(concatBytes(lineChunks, lineBytesCount), state);
        }
    } catch {
        // Stream read error before terminal -> unknown
    } finally {
        if (timer !== undefined) clearTimeout(timer);
        reader.releaseLock();
    }

    const durationMs = Math.max(0, Math.round(now() - startMs));
    if (state.terminal !== undefined) {
        return {
            ...(state.activityId !== undefined ? { activityId: state.activityId } : {}),
            result: state.terminal.result,
            ...(state.terminal.error !== undefined ? { error: state.terminal.error } : {}),
            progressEvents: state.progressEvents,
            durationMs,
        };
    }

    return {
        ...(state.activityId !== undefined ? { activityId: state.activityId } : {}),
        result: 'unknown',
        error: timedOut ? 'timeout' : oversized ? 'line-too-long' : 'eof-without-terminal',
        progressEvents: state.progressEvents,
        durationMs,
    };
}

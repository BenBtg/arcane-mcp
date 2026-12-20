// Raw HTTP/1.1 client over a TCP socket. Unlike fetch, it transmits header fields exactly as
// given, including duplicates, which the Origin and Authorization fixtures need.
import net from 'node:net';

/**
 * @param {{ port: number, method: string, path: string, headers: [string, string][], body?: string, timeoutMs?: number }} options
 * @returns {Promise<{ status: number, headers: [string, string][], body: string } | { error: string }>}
 */
export function rawHttpRequest({ port, method, path, headers, body = '', timeoutMs = 5000 }) {
    return new Promise((resolve) => {
        const socket = net.connect(port, '127.0.0.1');
        const chunks = [];
        const timer = setTimeout(() => {
            socket.destroy();
            resolve({ error: 'timeout' });
        }, timeoutMs);
        socket.on('data', (chunk) => chunks.push(chunk));
        socket.on('error', () => {
            clearTimeout(timer);
            resolve({ error: 'connection' });
        });
        socket.on('close', () => {
            clearTimeout(timer);
            resolve(parseResponse(Buffer.concat(chunks)));
        });
        const lines = [
            `${method} ${path} HTTP/1.1`,
            `Host: 127.0.0.1:${port}`,
            'Connection: close',
        ];
        for (const [name, value] of headers) lines.push(`${name}: ${value}`);
        const payload = Buffer.from(body, 'utf8');
        if (payload.length || method === 'POST') lines.push(`Content-Length: ${payload.length}`);
        socket.write(`${lines.join('\r\n')}\r\n\r\n`);
        socket.end(payload);
    });
}

function dechunk(buffer) {
    const out = [];
    let offset = 0;
    while (offset < buffer.length) {
        const lineEnd = buffer.indexOf('\r\n', offset);
        if (lineEnd < 0) break;
        const size = parseInt(buffer.subarray(offset, lineEnd).toString('latin1'), 16);
        if (!Number.isFinite(size) || size === 0) break;
        out.push(buffer.subarray(lineEnd + 2, lineEnd + 2 + size));
        offset = lineEnd + 2 + size + 2;
    }
    return Buffer.concat(out);
}

export function parseResponse(buffer) {
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd < 0) return { error: 'malformed' };
    const [statusLine, ...fieldLines] = buffer
        .subarray(0, headerEnd)
        .toString('latin1')
        .split('\r\n');
    const status = Number(/^HTTP\/1\.[01] (\d{3})/.exec(statusLine)?.[1]);
    if (!status) return { error: 'malformed' };
    const headers = fieldLines.map((line) => {
        const index = line.indexOf(':');
        return [line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim()];
    });
    let body = buffer.subarray(headerEnd + 4);
    if (headers.some(([name, value]) => name === 'transfer-encoding' && /chunked/i.test(value)))
        body = dechunk(body);
    return { status, headers, body: body.toString('utf8') };
}

export const headerValues = (response, name) =>
    response.headers.filter(([key]) => key === name.toLowerCase()).map(([, value]) => value);

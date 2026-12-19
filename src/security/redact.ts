import { parseEnv } from 'node:util';

const sensitiveKey = /(?:password|passwd|secret|token|authorization|api[_-]?key|credential)/i;
const redacted = '[REDACTED]';

export function redactUnstructured(value: string): string {
  let blockIndent: number | undefined;
  const lines = value.split('\n').map((line) => {
    const indent = line.match(/^\s*/)?.[0].length ?? 0;
    if (blockIndent !== undefined) {
      if (!line.trim() || indent > blockIndent) return line.trim() ? `${' '.repeat(indent)}${redacted}` : line;
      blockIndent = undefined;
    }
    const block = line.match(/^(\s*)(?:-\s*)?["']?([\w.-]+)["']?\s*[:=]\s*[>|][-+\d]*\s*(?:#.*)?$/);
    if (block && sensitiveKey.test(block[2])) {
      blockIndent = block[1].length;
      return line.replace(/[>|][-+\d]*\s*(?:#.*)?$/, redacted);
    }
    return line;
  });
  return lines.join('\n')
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g, redacted)
    .replace(/\b(Bearer\s+)[^\s,;]+/gi, `$1${redacted}`)
    .replace(/(https?:\/\/)[^/\s:@]+:[^@/\s]+@/gi, `$1${redacted}@`)
    .replace(
      /(^|[\s{,])(["']?)([A-Za-z_][\w.-]*)(\2)(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,#}]+)/g,
      (match, prefix: string, quote: string, key: string, closing: string, separator: string) =>
        sensitiveKey.test(key) ? `${prefix}${quote}${key}${closing}${separator}${redacted}` : match,
    );
}

function environmentValues(value: unknown): Record<string, string | undefined> {
  if (typeof value === 'string') return parseEnv(value);
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    return parseEnv(value.join('\n'));
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).flatMap(([key, item]) =>
        typeof item === 'string' ? [[key, item]] : [],
      ),
    );
  }
  return {};
}

function environmentNames(value: unknown): string[] {
  if (typeof value === 'string' || (Array.isArray(value) && value.every((item) => typeof item === 'string'))) {
    const text = typeof value === 'string' ? value : value.join('\n');
    return text.split(/\r?\n/).flatMap((line) => {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
      return match ? [match[1]] : [];
    });
  }
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.keys(value)
    : [];
}

export function collectSecrets(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(collectSecrets);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) => {
    if (/^(env|envcontent)$/i.test(key)) {
      return Object.values(environmentValues(item)).filter(
        (value): value is string => typeof value === 'string' && value.length > 0,
      );
    }
    if (sensitiveKey.test(key)) return typeof item === 'string' && item ? [item] : [];
    return collectSecrets(item);
  });
}

export function redact(value: unknown, secrets: readonly string[] = []): unknown {
  if (typeof value === 'string') {
    return secrets.filter(Boolean).reduce((text, secret) => text.replaceAll(secret, redacted), value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redact(item, secrets));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        /^(env|envcontent)$/i.test(key)
          ? environmentNames(item)
          : sensitiveKey.test(key)
            ? redacted
            : redact(item, secrets),
      ]),
    );
  }
  return value;
}

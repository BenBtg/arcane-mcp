import { parseEnv } from 'node:util';

const sensitiveKey = /(?:password|passwd|secret|token|authorization|api[_-]?key|credential)/i;
const redacted = '[REDACTED]';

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

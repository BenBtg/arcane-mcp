import { collectSecrets, redact } from '../security/redact.js';

export function formatSize(bytes: number | undefined): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return 'unknown';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${Number(value.toFixed(1))} ${units[unit]}`;
}

export function formatDate(value: string | undefined): string {
  if (!value) return 'unknown';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'unknown' : date.toISOString();
}

export function listFooter(shown: number, total: number, start: number, limit: number): string {
  return `Showing ${shown} of ${total} (start=${start}, limit=${limit})`;
}

export function formatValue(value: unknown): string {
  const render = (item: unknown, indent: number): string => {
    if (item === undefined || item === null) return 'unknown';
    if (Array.isArray(item)) {
      return item.length ? item.map((entry) => `${' '.repeat(indent)}- ${render(entry, indent + 2)}`).join('\n') : 'none';
    }
    if (typeof item === 'object') {
      const entries = Object.entries(item).filter(([key]) => key !== '$schema');
      return entries.length
        ? entries.map(([key, entry]) => `${' '.repeat(indent)}${key}: ${render(entry, indent + 2)}`).join('\n')
        : 'none';
    }
    return String(item);
  };
  return render(redact(value, collectSecrets(value)), 0);
}

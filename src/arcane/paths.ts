export function pathSegment(value: string): string {
  if (
    value.length === 0 ||
    value.length > 256 ||
    value === '.' ||
    value.includes('..') ||
    /[/\\?#%]/u.test(value) ||
    Array.from(value).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  ) {
    throw new Error('Invalid path segment');
  }
  return encodeURIComponent(value);
}

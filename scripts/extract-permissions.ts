import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function callEnd(source: string, start: number): number {
  let depth = 0;
  let quote = '';
  let lineComment = false;
  let blockComment = false;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (lineComment) {
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === '*' && next === '/') {
        blockComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (char === '\\' && quote !== '`') i++;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '/' && next === '/') {
      lineComment = true;
      i++;
    } else if (char === '/' && next === '*') {
      blockComment = true;
      i++;
    } else if (char === '"' || char === "'" || char === '`') {
      quote = char;
    } else if (char === '(') {
      depth++;
    } else if (char === ')' && --depth === 0) {
      return i + 1;
    }
  }
  throw new Error('Unterminated permission registration');
}

function permissionConstants(source: string): Map<string, string> {
  return new Map(
    [...source.matchAll(/\b(Perm\w+)\s*=\s*"([^"]+)"/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}

export function extractPermissions(sources: readonly string[], constantsSource: string) {
  const constants = permissionConstants(constantsSource);
  const result: Record<string, string[]> = {};
  for (const source of sources) {
    const registrations =
      /(?:middleware\.RegisterWith(?:ActionPermissions|Permission)|handlerutil\.RegisterSecured)\s*\(/g;
    for (const match of source.matchAll(registrations)) {
      const start = match.index + match[0].length - 1;
      const call = source.slice(match.index, callEnd(source, start));
      if (/^middleware\.RegisterWithPermission\(\s*api,\s*op,\s*permission,\s*handler\s*\)$/.test(call)) {
        continue;
      }
      const operation =
        call.match(/\bOperationID:\s*"([^"]+)"/)?.[1] ??
        call.match(/\bhandlerutil\.Operation\(\s*"([^"]+)"/)?.[1];
      let operations = operation ? [operation] : [];
      if (!operation && /\bOperationID:\s*r\.id\b/.test(call)) {
        const tableStart = source.lastIndexOf('pprofRoutes :=', match.index);
        const loopStart = source.lastIndexOf('for _, r := range pprofRoutes', match.index);
        if (tableStart >= 0 && loopStart > tableStart) {
          operations = [...source.slice(tableStart, loopStart).matchAll(/\bid:\s*"([^"]+)"/g)].map(
            (entry) => entry[1],
          );
        }
      }
      if (!operations.length) {
        throw new Error(`Permission registration has no literal operation ID: ${call.slice(0, 160)}`);
      }
      const permissions = [...call.matchAll(/\bauthz\.(Perm\w+)/g)].map((item) => {
        const permission = constants.get(item[1]);
        if (!permission) throw new Error(`Unknown permission constant ${item[1]} for ${operations[0]}`);
        return permission;
      });
      if (!permissions.length) throw new Error(`No literal permission for ${operations[0]}`);
      for (const id of operations) {
        result[id] = [...new Set([...(result[id] ?? []), ...permissions])].sort();
      }
    }
  }
  return result;
}

export function extractActionPermissions(sources: readonly string[], constantsSource: string) {
  const constants = permissionConstants(constantsSource);
  const result: Record<string, { parameter: string; actions: Record<string, string> }> = {};
  for (const source of sources) {
    const registrations = /middleware\.RegisterWithActionPermissions\s*\(/g;
    for (const match of source.matchAll(registrations)) {
      const start = match.index + match[0].length - 1;
      const call = source.slice(match.index, callEnd(source, start));
      const operation = call.match(/\bOperationID:\s*"([^"]+)"/)?.[1];
      const actionMap = call.match(/,\s*"([^"]+)"\s*,\s*map\[string\]string\s*\{([^}]*)\}/s);
      if (!operation || !actionMap) throw new Error('Unsupported action permission registration');
      const actions: Record<string, string> = {};
      const pair = /"([^"]+)"\s*:\s*authz\.(Perm\w+)/g;
      for (const item of actionMap[2].matchAll(pair)) {
        const permission = constants.get(item[2]);
        if (!permission) throw new Error(`Unknown permission constant ${item[2]} for ${operation}`);
        actions[item[1]] = permission;
      }
      if (
        !Object.keys(actions).length ||
        actionMap[2].replace(pair, '').replace(/[\s,]/g, '') !== ''
      ) {
        throw new Error(`Unsupported action map for ${operation}`);
      }
      result[operation] = { parameter: actionMap[1], actions };
    }
  }
  return result;
}

function goFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return goFiles(path);
    return entry.isFile() && entry.name.endsWith('.go') && !entry.name.endsWith('_test.go')
      ? [path]
      : [];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const sourceRoot = process.argv[2];
  if (!sourceRoot) throw new Error('Usage: tsx scripts/extract-permissions.ts <Arcane source root>');
  const backend = join(sourceRoot, 'backend');
  const sources = goFiles(backend).map((path) => readFileSync(path, 'utf8'));
  const constants = readFileSync(join(backend, 'pkg/authz/permissions.go'), 'utf8');
  const permissions = extractPermissions(sources, constants);
  const actions = extractActionPermissions(sources, constants);
  const sort = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const sorted = sort(permissions);
  writeFileSync('spec/arcane-permissions.v3.4.0.json', `${JSON.stringify(sorted, null, 2)}\n`);
  writeFileSync('spec/arcane-action-permissions.v3.4.0.json', `${JSON.stringify(sort(actions), null, 2)}\n`);
}

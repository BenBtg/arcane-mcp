import type { ToolAccess, ToolPreset } from './types.js';

export function resolveEnabledTools(
  tools: readonly ToolAccess[],
  preset: ToolPreset,
  enable: readonly string[],
  disable: readonly string[],
): Set<string> {
  const selectors = new Set(tools.flatMap((tool) => [tool.name, tool.group]));
  for (const selector of [...enable, ...disable]) {
    if (!selectors.has(selector)) throw new Error(`Unknown tool or group: ${selector}`);
  }
  const included = (tool: ToolAccess, list: readonly string[]) =>
    list.includes(tool.name) || list.includes(tool.group);
  return new Set(
    tools
      .filter(
        (tool) =>
          (tool.class === 'read' ||
            (preset === 'operator' && tool.class === 'write') ||
            preset === 'full' ||
            included(tool, enable)) &&
          !included(tool, disable),
      )
      .map((tool) => tool.name),
  );
}

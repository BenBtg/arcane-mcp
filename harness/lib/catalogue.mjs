// Tool classes from contracts/tools.md and input-schema templates from tool-inputs.schema.json.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const CONTRACTS = 'specs/001-arcane-mcp-v1/contracts';

export const ANNOTATIONS = {
    read: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
    },
    write: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
    },
    destructive: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
    },
};

/** Map of tool name → class, parsed from the catalogue tables' section headings. */
export async function loadCatalogue(root) {
    const text = await readFile(path.join(root, CONTRACTS, 'tools.md'), 'utf8');
    const classes = new Map();
    let current;
    for (const line of text.split('\n')) {
        if (line.startsWith('## Read tools')) current = 'read';
        else if (line.startsWith('## Write tools')) current = 'write';
        else if (line.startsWith('## Destructive tools')) current = 'destructive';
        else if (line.startsWith('## ')) current = undefined;
        const match = /^\| `([a-z_]+)` \[/.exec(line);
        if (match && current) classes.set(match[1], current);
    }
    return classes;
}

export const CONFIG_DEFAULTS = {
    ARCANE_LIST_MAX_LIMIT: 1000,
    ARCANE_LIST_MAX_START: 1000000,
    ARCANE_ACTIVITY_MAX_MESSAGES: 1000,
    ARCANE_LOG_DEFAULT_LINES: 200,
    ARCANE_LOG_MAX_LINES: 2000,
};

export async function loadInputTemplates(root) {
    const schema = JSON.parse(
        await readFile(path.join(root, CONTRACTS, 'tool-inputs.schema.json'), 'utf8'),
    );
    return schema.$defs;
}

/** Materialize x-configMaximum / x-configDefault with the effective configuration. */
export function materializeTemplate(template, effective) {
    const value = (key) => {
        const raw = effective[key];
        return raw === undefined ? CONFIG_DEFAULTS[key] : Number(raw);
    };
    const walk = (node) => {
        if (Array.isArray(node)) return node.map(walk);
        if (node === null || typeof node !== 'object') return node;
        const out = {};
        for (const [key, child] of Object.entries(node)) {
            if (key === 'x-configMaximum') out.maximum = value(child);
            else if (key === 'x-configDefault') out.default = value(child);
            else if (!(key in out)) out[key] = walk(child);
        }
        return out;
    };
    return walk(template);
}

/**
 * Structural comparison of a published input schema with its materialized template: ignores
 * object key order, `required` order, fixed `title`/`description` annotations and a top-level
 * `$schema`. Every top-level property must carry a nonempty description.
 */
export function inputSchemaMatches(published, template) {
    if (!published || typeof published !== 'object') return false;
    for (const property of Object.values(published.properties ?? {})) {
        if (typeof property?.description !== 'string' || property.description.trim() === '')
            return false;
    }
    const normalize = (node, top = false) => {
        if (Array.isArray(node)) return node.map((n) => normalize(n));
        if (node === null || typeof node !== 'object') return node;
        const out = {};
        for (const [key, child] of Object.entries(node)) {
            if (key === 'title' || key === 'description') continue;
            if (top && key === '$schema') continue;
            out[key] =
                key === 'required' && Array.isArray(child) ? [...child].sort() : normalize(child);
        }
        return out;
    };
    return (
        JSON.stringify(sortKeys(normalize(published, true))) ===
        JSON.stringify(sortKeys(normalize(template, true)))
    );
}

function sortKeys(node) {
    if (Array.isArray(node)) return node.map(sortKeys);
    if (node === null || typeof node !== 'object') return node;
    return Object.fromEntries(
        Object.keys(node)
            .sort()
            .map((key) => [key, sortKeys(node[key])]),
    );
}

#!/usr/bin/env node
/**
 * Spec-integrity check for arcane-mcp (dependency-free, Node.js 20+).
 *
 * Verifies that:
 *   1. spec/PIN parses and its version matches the vendored OpenAPI document
 *      (filename and info.version) and the permissions fixtures' pin.
 *   2. Every JSON artifact under spec/ and specs/ parses.
 *   3. Required specification and contract files exist.
 *   4. The conformance fixtures are internally consistent (format markers,
 *      unique scenario ids, one baseline scenario per tool).
 *   5. The vendored permissions documents have the expected shapes.
 *
 * Exits 0 when all checks pass, 1 otherwise. Run: node scripts/check-spec.mjs
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let checks = 0;

function check(ok, message) {
    checks++;
    if (!ok) failures.push(message);
}

async function readJson(relativePath) {
    const text = await readFile(path.join(root, relativePath), 'utf8');
    return JSON.parse(text);
}

async function* walkJson(dir) {
    for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
        const relative = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* walkJson(relative);
        else if (entry.isFile() && entry.name.endsWith('.json')) yield relative;
    }
}

// 1. Pin.
const pinText = await readFile(path.join(root, 'spec/PIN'), 'utf8');
const pin = Object.fromEntries(
    pinText
        .split('\n')
        .filter(Boolean)
        .map((line) => {
            const index = line.indexOf('=');
            return [line.slice(0, index), line.slice(index + 1)];
        }),
);
check(/^v\d+\.\d+\.\d+$/.test(pin.version ?? ''), `spec/PIN: malformed version "${pin.version}"`);
check(/^[0-9a-f]{7,40}$/.test(pin.commit ?? ''), `spec/PIN: malformed commit "${pin.commit}"`);
check(
    /^\d{4}-\d{2}-\d{2}$/.test(pin.generated ?? ''),
    `spec/PIN: malformed generated date "${pin.generated}"`,
);

// 2. All JSON artifacts parse.
for await (const relative of walkJson('spec')) {
    try {
        await readJson(relative);
        checks++;
    } catch (error) {
        check(false, `${relative}: invalid JSON (${error.message})`);
    }
}
for await (const relative of walkJson('specs')) {
    try {
        await readJson(relative);
        checks++;
    } catch (error) {
        check(false, `${relative}: invalid JSON (${error.message})`);
    }
}

// 3. Required files.
const required = [
    'spec/PIN',
    `spec/arcane-openapi.${pin.version}.json`,
    `spec/arcane-permissions.${pin.version}.json`,
    `spec/arcane-action-permissions.${pin.version}.json`,
    'specs/001-arcane-mcp-v1/spec.md',
    'specs/001-arcane-mcp-v1/plan.md',
    'specs/001-arcane-mcp-v1/research.md',
    'specs/001-arcane-mcp-v1/data-model.md',
    'specs/001-arcane-mcp-v1/quickstart.md',
    'specs/001-arcane-mcp-v1/tasks.md',
    'specs/001-arcane-mcp-v1/contracts/tools.md',
    'specs/001-arcane-mcp-v1/contracts/behavior.md',
    'specs/001-arcane-mcp-v1/contracts/config.md',
    'specs/001-arcane-mcp-v1/contracts/redaction.md',
    'specs/001-arcane-mcp-v1/contracts/audit.md',
    'specs/001-arcane-mcp-v1/contracts/acceptance.md',
    'specs/001-arcane-mcp-v1/contracts/comparison.md',
    'specs/001-arcane-mcp-v1/contracts/human-rendering.md',
    'specs/001-arcane-mcp-v1/contracts/canonical-result.md',
    'specs/001-arcane-mcp-v1/contracts/canonical-result.schema.json',
    'specs/001-arcane-mcp-v1/contracts/tool-inputs.md',
    'specs/001-arcane-mcp-v1/contracts/tool-inputs.schema.json',
    'specs/001-arcane-mcp-v1/contracts/fixtures/README.md',
    'specs/001-arcane-mcp-v1/contracts/fixtures/fixture.schema.json',
    'specs/001-arcane-mcp-v1/contracts/fixtures/baseline.json',
    'specs/001-arcane-mcp-v1/contracts/fixtures/edges.json',
    'specs/001-arcane-mcp-v1/contracts/fixtures/conformance-report.md',
    'specs/001-arcane-mcp-v1/contracts/fixtures/conformance-report.schema.json',
];
for (const relative of required) {
    check(existsSync(path.join(root, relative)), `missing required file: ${relative}`);
}

// 4. Vendored OpenAPI document agrees with the pin.
const openapi = await readJson(`spec/arcane-openapi.${pin.version}.json`);
check(
    openapi.info?.version === pin.version.replace(/^v/, ''),
    `OpenAPI info.version "${openapi.info?.version}" does not match PIN version "${pin.version}"`,
);
check(Object.keys(openapi.paths ?? {}).length > 0, 'OpenAPI document declares no paths');

// 5. Permissions documents have the expected shapes.
const permissions = await readJson(`spec/arcane-permissions.${pin.version}.json`);
check(
    permissions !== null && typeof permissions === 'object' && !Array.isArray(permissions),
    'permissions document must be a JSON object',
);
for (const [operationId, value] of Object.entries(permissions)) {
    check(
        Array.isArray(value) && value.every((item) => typeof item === 'string'),
        `permissions: "${operationId}" must map to an array of strings`,
    );
}
const actions = await readJson(`spec/arcane-action-permissions.${pin.version}.json`);
for (const [operationId, value] of Object.entries(actions)) {
    check(
        typeof value?.parameter === 'string' &&
            value.actions !== null &&
            typeof value.actions === 'object' &&
            !Array.isArray(value.actions),
        `action-permissions: "${operationId}" must declare a parameter and an actions map`,
    );
    for (const [action, permission] of Object.entries(value.actions ?? {})) {
        check(
            typeof permission === 'string',
            `action-permissions: "${operationId}" action "${action}" must map to a permission string`,
        );
    }
}

// 6. Conformance fixtures are internally consistent.
const baseline = await readJson('specs/001-arcane-mcp-v1/contracts/fixtures/baseline.json');
check(
    baseline.format === 'arcane-mcp-spec-fixtures-v1',
    `baseline fixtures: unexpected format "${baseline.format}"`,
);
check(
    baseline.pinnedArcane === pin.version,
    `baseline fixtures: pinnedArcane "${baseline.pinnedArcane}" does not match PIN "${pin.version}"`,
);
check(
    Array.isArray(baseline.scenarios) && baseline.scenarios.length > 0,
    'baseline fixtures: no scenarios',
);
const baselineIds = new Set();
const baselineTools = new Set();
for (const scenario of baseline.scenarios ?? []) {
    check(
        !baselineIds.has(scenario.id),
        `baseline fixtures: duplicate scenario id "${scenario.id}"`,
    );
    baselineIds.add(scenario.id);
    check(
        !baselineTools.has(scenario.tool),
        `baseline fixtures: multiple scenarios for tool "${scenario.tool}"`,
    );
    baselineTools.add(scenario.tool);
    check(
        typeof scenario.tool === 'string' && scenario.tool.length > 0,
        `baseline fixtures: scenario "${scenario.id}" has no tool name`,
    );
}
const edges = await readJson('specs/001-arcane-mcp-v1/contracts/fixtures/edges.json');
check(
    edges.format === 'arcane-mcp-spec-edges-v1',
    `edges fixtures: unexpected format "${edges.format}"`,
);
check(
    edges.baseline === 'baseline.json',
    `edges fixtures: baseline reference "${edges.baseline}" should be "baseline.json"`,
);
check(Array.isArray(edges.scenarios) && edges.scenarios.length > 0, 'edges fixtures: no scenarios');
const edgeIds = new Set();
for (const scenario of edges.scenarios ?? []) {
    check(!edgeIds.has(scenario.id), `edges fixtures: duplicate scenario id "${scenario.id}"`);
    edgeIds.add(scenario.id);
}

// 7. JSON Schemas look like draft 2020-12 schemas.
for (const relative of [
    'specs/001-arcane-mcp-v1/contracts/canonical-result.schema.json',
    'specs/001-arcane-mcp-v1/contracts/tool-inputs.schema.json',
    'specs/001-arcane-mcp-v1/contracts/fixtures/fixture.schema.json',
    'specs/001-arcane-mcp-v1/contracts/fixtures/conformance-report.schema.json',
]) {
    const schema = await readJson(relative);
    check(
        typeof schema.$schema === 'string' && schema.$schema.includes('2020-12'),
        `${relative}: expected a draft 2020-12 $schema`,
    );
    check(
        schema.type === 'object' || schema.oneOf !== undefined || schema.$defs !== undefined,
        `${relative}: schema has neither type/oneOf nor $defs`,
    );
}

// Report.
if (failures.length > 0) {
    console.error(`spec check FAILED: ${failures.length} of ${checks} checks failed`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
}
console.log(`spec check passed: ${checks} checks OK`);

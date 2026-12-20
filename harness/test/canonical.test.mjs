import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    canonicalJson,
    isSubset,
    renderText,
    resolvePointer,
    updatePointer,
} from '../lib/canonical.mjs';

const dir = new URL('../../specs/001-arcane-mcp-v1/contracts/fixtures/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));

describe('canonical JSON', () => {
    it('sorts keys by code point, escapes controls and keeps / and non-ASCII', () => {
        expect(
            canonicalJson({ b: 1, a: 'x/y\u0001\n"é', ['\u{1F600}']: true, z: [null, false] }),
        ).toBe('{"a":"x/y\\u0001\\n\\"é","b":1,"z":[null,false],"\u{1F600}":true}');
    });

    it('orders astral keys after BMP keys above the surrogate range', () => {
        expect(canonicalJson({ '\uFF5E': 1, '\u{1F600}': 2 })).toBe('{"\uFF5E":1,"\u{1F600}":2}');
    });

    it('rejects fractional and unsafe numbers and normalizes negative zero', () => {
        expect(() => canonicalJson(1.5)).toThrow();
        expect(() => canonicalJson(2 ** 53)).toThrow();
        expect(canonicalJson(-0)).toBe('0');
    });
});

describe('renderer', () => {
    it('reproduces every fixture expectedText from its structuredContent', () => {
        let checked = 0;
        for (const file of ['baseline.json', 'edges.json']) {
            for (const scenario of load(file).scenarios) {
                const { structuredContent, expectedText } = scenario.expected;
                if (!structuredContent || expectedText === undefined) continue;
                expect(renderText(structuredContent), scenario.id).toBe(expectedText);
                checked++;
            }
        }
        expect(checked).toBeGreaterThan(100);
    });

    it('renders omitted log text and unavailable env keys', () => {
        const base = {
            contractVersion: '1',
            outcome: 'success',
            warnings: ['best-effort'],
            truncated: false,
        };
        expect(renderText({ ...base, tool: 'container_logs', data: {} })).toBe(
            'OK container_logs\nWARNING: Unknown or transformed secrets may remain.\nLog:\n[omitted]',
        );
        expect(renderText({ ...base, tool: 'project_compose', data: {} })).toBe(
            'OK project_compose\nWARNING: Unknown or transformed secrets may remain.\nCompose:\n[omitted]\nEnvironment keys: unavailable\n',
        );
    });
});

describe('subset and pointers', () => {
    it('requires arrays to match exactly and objects to contain the expected properties', () => {
        expect(isSubset({ a: { b: 1 } }, { a: { b: 1, c: 2 } })).toBe(true);
        expect(isSubset({ a: [1] }, { a: [1, 2] })).toBe(false);
        expect(isSubset({ a: 1 }, { a: '1' })).toBe(false);
    });

    it('resolves, replaces and removes JSON Pointers', () => {
        const doc = { data: { 'a/b': [1, 2], name: 'x' } };
        expect(resolvePointer(doc, '/data/a~1b/1')).toEqual({ found: true, value: 2 });
        updatePointer(doc, '/data/name', 'y');
        updatePointer(doc, '/data/a~1b/0', undefined, true);
        expect(doc).toEqual({ data: { 'a/b': [2], name: 'y' } });
        expect(() => updatePointer(doc, '/missing/x', 1)).toThrow();
    });
});

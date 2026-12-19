import { describe, expect, it } from 'vitest';
import { validatePathSegment, encodePathSegment } from '../../src/arcane/paths.js';

describe('validatePathSegment', () => {
    it('accepts ordinary identifiers', () => {
        expect(validatePathSegment('abc123')).toBe('abc123');
        expect(validatePathSegment('my-project_1')).toBe('my-project_1');
        expect(validatePathSegment('sha256:deadbeef')).toBe('sha256:deadbeef');
    });

    it('rejects empty and whitespace-only values', () => {
        expect(() => validatePathSegment('')).toThrow('must not be empty');
        expect(() => validatePathSegment('   ')).toThrow('non-whitespace');
    });

    it('rejects traversal attempts', () => {
        expect(() => validatePathSegment('.')).toThrow('traversal');
        expect(() => validatePathSegment('..')).toThrow('traversal');
        expect(() => validatePathSegment('a/../b')).toThrow('forbidden character');
        expect(() => validatePathSegment('..%2F')).toThrow('forbidden character');
    });

    it('rejects characters that could alter the URL structure', () => {
        for (const value of ['a/b', 'a\\b', 'a?b', 'a#b', 'a%2Fb']) {
            expect(() => validatePathSegment(value)).toThrow('forbidden character');
        }
    });

    it('rejects control characters', () => {
        expect(() => validatePathSegment('a\u0000b')).toThrow('control character');
        expect(() => validatePathSegment('a\nb')).toThrow('control character');
        expect(() => validatePathSegment('a\u007fb')).toThrow('control character');
    });

    it('rejects unpaired surrogates', () => {
        expect(() => validatePathSegment('\uD800')).toThrow('unpaired surrogate');
        expect(() => validatePathSegment('\uDC00x')).toThrow('unpaired surrogate');
        expect(() => validatePathSegment('a\uD83D\uDE00b')).not.toThrow();
    });

    it('rejects non-string values', () => {
        expect(() => validatePathSegment(42)).toThrow('expected a string');
        expect(() => validatePathSegment(undefined)).toThrow('expected a string');
    });
});

describe('encodePathSegment', () => {
    it('percent-encodes valid values', () => {
        expect(encodePathSegment('sha256:deadbeef')).toBe('sha256%3Adeadbeef');
        expect(encodePathSegment('my project')).toBe('my%20project');
    });

    it('still rejects invalid values', () => {
        expect(() => encodePathSegment('..')).toThrow('traversal');
    });
});

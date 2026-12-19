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

describe('percent handling (fixture path-valid-literal-percent)', () => {
    it('treats malformed escapes as literal text and encodes them once', () => {
        expect(validatePathSegment('container%2g')).toBe('container%2g');
        expect(encodePathSegment('container%2g')).toBe('container%252g');
        expect(encodePathSegment('trailing%')).toBe('trailing%25');
    });

    it('accepts valid escapes that decode to safe values', () => {
        expect(validatePathSegment('%41bc')).toBe('%41bc');
        expect(encodePathSegment('%41bc')).toBe('%2541bc');
        expect(validatePathSegment('caf\u00e9%21')).toBe('caf\u00e9%21');
    });

    it('validates decoded escapes against traversal and forbidden forms', () => {
        expect(() => validatePathSegment('%2e%2e')).toThrow('traversal');
        expect(() => validatePathSegment('%2E%2E')).toThrow('traversal');
        expect(() => validatePathSegment('%2F')).toThrow('forbidden character');
        expect(() => validatePathSegment('a%5Cb')).toThrow('forbidden character');
        expect(() => validatePathSegment('a%00b')).toThrow('forbidden character');
    });

    it('rejects escapes that do not decode to valid UTF-8', () => {
        expect(() => validatePathSegment('%FF')).toThrow('not valid UTF-8');
        expect(() => validatePathSegment('x%80y')).toThrow('not valid UTF-8');
    });

    it('rejects double-encoded separators (fixture path-double-encoded-separator)', () => {
        // one%252Ftwo decodes to one%2Ftwo and then to one/two; the repeated
        // decoding must reject it before any request, while the original
        // input would otherwise be forwarded encoded once.
        expect(() => validatePathSegment('one%252Ftwo')).toThrow('forbidden character');
        expect(() => validatePathSegment('one%252ftwo')).toThrow('forbidden character');
        expect(() => validatePathSegment('%252e%252e')).toThrow('traversal');
    });

    it('accepts repeated encodings of ordinary names', () => {
        // Dots inside a name are not traversal; only exact "." and ".." are.
        expect(validatePathSegment('a%252e%252eb')).toBe('a%252e%252eb');
    });

    it('accepts repeated encodings that decode to safe values', () => {
        expect(validatePathSegment('one%2541two')).toBe('one%2541two');
        expect(encodePathSegment('one%2541two')).toBe('one%252541two');
    });
});

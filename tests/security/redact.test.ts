import { describe, expect, it } from 'vitest';
import {
    REDACTED,
    collectKnownSecrets,
    envFieldNames,
    maskKnownSecrets,
    parseDotenv,
    redactStructured,
    redactUnstructured,
} from '../../src/security/redact.js';

describe('parseDotenv (conservative subset)', () => {
    it('parses simple assignments, preserving order and duplicates', () => {
        const parsed = parseDotenv('A=1\nB=two\nA=3\n');
        expect(parsed).toEqual({
            ok: true,
            entries: [
                { name: 'A', value: '1' },
                { name: 'B', value: 'two' },
                { name: 'A', value: '3' },
            ],
        });
    });

    it('skips blank lines and comment lines', () => {
        const parsed = parseDotenv('\n   \n# comment\n  # indented comment\nA=1\n');
        expect(parsed.ok && parsed.entries).toEqual([{ name: 'A', value: '1' }]);
    });

    it('supports export and horizontal whitespace around =', () => {
        const parsed = parseDotenv('export A=1\n  export  B = 2  \n');
        expect(parsed.ok && parsed.entries).toEqual([
            { name: 'A', value: '1' },
            { name: 'B', value: '2' },
        ]);
    });

    it('ends unquoted values at a whitespace-preceded # and strips trailing space', () => {
        const parsed = parseDotenv('A=value # comment\nB=a#b\n');
        expect(parsed.ok && parsed.entries).toEqual([
            { name: 'A', value: 'value' },
            { name: 'B', value: 'a#b' },
        ]);
    });

    it("parses single-quoted values with only \\ and ' escapes", () => {
        const parsed = parseDotenv("A='it\\'s ok'\nB='back\\\\slash'\n");
        expect(parsed.ok && parsed.entries).toEqual([
            { name: 'A', value: "it's ok" },
            { name: 'B', value: 'back\\slash' },
        ]);
    });

    it('parses double-quoted values with the supported escape set', () => {
        const parsed = parseDotenv('A="line\\nbreak"\nB="tab\\there"\nC="quote\\"inside"\n');
        expect(parsed.ok && parsed.entries).toEqual([
            { name: 'A', value: 'line\nbreak' },
            { name: 'B', value: 'tab\there' },
            { name: 'C', value: 'quote"inside' },
        ]);
    });

    it('supports multiline quoted values and normalises CRLF to LF', () => {
        const parsed = parseDotenv('A="first\r\nsecond"\n');
        expect(parsed.ok && parsed.entries).toEqual([{ name: 'A', value: 'first\nsecond' }]);
    });

    it('allows only horizontal whitespace and a comment after a closing quote', () => {
        expect(parseDotenv('A="v" # ok\n').ok).toBe(true);
        expect(parseDotenv('A="v" trailing\n').ok).toBe(false);
    });

    it('rejects unsupported escapes, unterminated quotes and unknown syntax', () => {
        expect(parseDotenv("A='\\q'\n").ok).toBe(false);
        expect(parseDotenv('A="\\q"\n').ok).toBe(false);
        expect(parseDotenv('A="unterminated\n').ok).toBe(false);
        expect(parseDotenv('not an assignment\n').ok).toBe(false);
        expect(parseDotenv('9LIVES=ok\n').ok).toBe(false);
    });

    it('accepts empty values', () => {
        const parsed = parseDotenv('A=\nB=""\n');
        expect(parsed.ok && parsed.entries).toEqual([
            { name: 'A', value: '' },
            { name: 'B', value: '' },
        ]);
    });
});

describe('maskKnownSecrets', () => {
    it('masks every exact occurrence, including across line boundaries', () => {
        expect(maskKnownSecrets('key=abc123 abc123\nline2 abc123', ['abc123'])).toBe(
            `key=${REDACTED} ${REDACTED}\nline2 ${REDACTED}`,
        );
    });

    it('ignores empty secrets and merges overlapping spans', () => {
        expect(maskKnownSecrets('abc', [''])).toBe('abc');
        // Overlapping known secrets are replaced once, not twice.
        expect(maskKnownSecrets('xabx', ['xab', 'abx'])).toBe(`${REDACTED}`);
    });

    it('handles single-character and repeated secrets', () => {
        expect(maskKnownSecrets('a-b-a', ['a'])).toBe(`${REDACTED}-b-${REDACTED}`);
        expect(maskKnownSecrets('aa aa', ['aa'])).toBe(`${REDACTED} ${REDACTED}`);
    });
});

describe('redactUnstructured recognizers', () => {
    it('masks Authorization credentials, case-insensitively', () => {
        expect(redactUnstructured('authorization:   Bearer  secret-token-1 x', [])).toBe(
            `authorization:   Bearer  ${REDACTED} x`,
        );
        expect(redactUnstructured('AUTHORIZATION: basic dXNlcjpwYXNz', [])).toBe(
            `AUTHORIZATION: basic ${REDACTED}`,
        );
    });

    it('masks URL user information but keeps scheme and host', () => {
        expect(redactUnstructured('see http://user:pass@host:8080/path now', [])).toBe(
            `see http://${REDACTED}@host:8080/path now`,
        );
        expect(redactUnstructured('https://plain.example/x', [])).toBe('https://plain.example/x');
    });

    it('masks sensitive assignments with = and : separators', () => {
        expect(redactUnstructured('password=hunter2, next', [])).toBe(`password=${REDACTED}, next`);
        expect(redactUnstructured('API_KEY: abc123; done', [])).toBe(`API_KEY: ${REDACTED}; done`);
        expect(redactUnstructured('token = "quoted value" rest', [])).toBe(
            `token = "${REDACTED}" rest`,
        );
    });

    it('masks a quoted value with a missing closing quote to the line end', () => {
        expect(redactUnstructured('token="unterminated\nnext line', [])).toBe(
            `token="${REDACTED}\nnext line`,
        );
    });

    it('does not match keys preceded by letters, digits, underscore or hyphen', () => {
        expect(redactUnstructured('xpassword=ok my_token=ok apikeyX=ok', [])).toBe(
            'xpassword=ok my_token=ok apikeyX=ok',
        );
    });

    it('stops unquoted values at whitespace, comma, semicolon, } or ]', () => {
        expect(redactUnstructured('token=a}b', [])).toBe(`token=${REDACTED}}b`);
        expect(redactUnstructured('secret=a;b', [])).toBe(`secret=${REDACTED};b`);
    });

    it('combines recognizers and known secrets with span merging', () => {
        // The known secret overlaps the assignment value; one replacement.
        expect(redactUnstructured('token=abc123', ['abc123'])).toBe(`token=${REDACTED}`);
        expect(redactUnstructured('password=topsecret http://u:p@h', ['topsecret'])).toBe(
            `password=${REDACTED} http://${REDACTED}@h`,
        );
    });
});

describe('collectKnownSecrets', () => {
    it('collects env values from strings, arrays and objects', () => {
        expect(collectKnownSecrets({ envContent: 'A=1\nB=two' })).toEqual(['1', 'two']);
        expect(collectKnownSecrets({ env: ['A=1', 'B=two'] })).toEqual(['1', 'two']);
        expect(collectKnownSecrets({ env: { A: '1', B: 'two' } })).toEqual(['1', 'two']);
    });

    it('collects sensitive key values and skips empty ones', () => {
        expect(collectKnownSecrets({ apiKey: 'k1', password: '', token: 't2' })).toEqual([
            'k1',
            't2',
        ]);
    });

    it('contributes nothing from unparsable env content', () => {
        expect(collectKnownSecrets({ envContent: 'garbage not dotenv' })).toEqual([]);
    });
});

describe('envFieldNames', () => {
    it('returns names in source order including duplicates', () => {
        expect(envFieldNames('A=1\nB=2\nA=3')).toEqual(['A', 'B', 'A']);
        expect(envFieldNames({ A: '1', B: '2' })).toEqual(['A', 'B']);
    });

    it('returns undefined for unparsable content', () => {
        expect(envFieldNames('not dotenv')).toBeUndefined();
    });
});

describe('redactStructured', () => {
    it('replaces env fields with names and masks known secrets in strings', () => {
        const result = redactStructured({ envContent: 'A=1\nB=secret', note: 'value is secret' }, [
            'secret',
        ]);
        expect(result).toEqual({ envContent: ['A', 'B'], note: `value is ${REDACTED}` });
    });

    it('fully suppresses unparsable env fields and sensitive keys', () => {
        const result = redactStructured(
            { envContent: 'garbage', password: 'hunter2', nested: { token: 't' } },
            [],
        );
        expect(result).toEqual({
            envContent: REDACTED,
            password: REDACTED,
            nested: { token: REDACTED },
        });
    });

    it('passes through numbers, booleans and null', () => {
        expect(redactStructured({ count: 3, ok: true, missing: null }, [])).toEqual({
            count: 3,
            ok: true,
            missing: null,
        });
    });
});

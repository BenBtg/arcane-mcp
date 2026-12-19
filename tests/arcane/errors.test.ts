import { describe, expect, it } from 'vitest';
import {
    ArcaneError,
    ERROR_KINDS,
    httpError,
    identifyPermission,
} from '../../src/arcane/errors.js';

const ALLOWLIST = new Set(['containers:list', 'projects:deploy', 'volumes:read']);

describe('ArcaneError', () => {
    it('carries a fixed safe summary per kind', () => {
        expect(new ArcaneError('transport').message).toBe('Arcane request could not be completed.');
        expect(new ArcaneError('invalid-response').message).toBe(
            'Arcane returned an unusable response.',
        );
        expect(new ArcaneError('audit').message).toBe('Audit logging failed.');
    });

    it('includes the actual status in the http summary', () => {
        const error = new ArcaneError('http', { status: 403 });
        expect(error.message).toBe('Arcane request failed. HTTP 403.');
        expect(error.status).toBe(403);
        expect(error.kind).toBe('http');
    });

    it('covers exactly the contract error kinds', () => {
        expect([...ERROR_KINDS].sort()).toEqual(
            [
                'audit',
                'disabled',
                'environment',
                'http',
                'invalid-response',
                'stream',
                'transport',
                'validation',
            ].sort(),
        );
    });
});

describe('identifyPermission', () => {
    it('returns only exact allowlisted names', () => {
        expect(identifyPermission('permission denied: containers:list', ALLOWLIST)).toBe(
            'containers:list',
        );
        expect(identifyPermission('missing projects:deploy grant', ALLOWLIST)).toBe(
            'projects:deploy',
        );
    });

    it('never returns non-allowlisted permission-shaped tokens', () => {
        expect(identifyPermission('denied containers:write', ALLOWLIST)).toBeUndefined();
        expect(identifyPermission('denied secrets:everything', ALLOWLIST)).toBeUndefined();
    });

    it('handles absent text', () => {
        expect(identifyPermission(undefined, ALLOWLIST)).toBeUndefined();
        expect(identifyPermission('', ALLOWLIST)).toBeUndefined();
    });
});

describe('httpError', () => {
    it('scans the body for an allowlisted permission without retaining text', () => {
        const error = httpError(
            403,
            { title: 'Forbidden', detail: 'permission denied: volumes:read', requestId: 'xyz' },
            ALLOWLIST,
            'list-volumes',
        );
        expect(error.kind).toBe('http');
        expect(error.status).toBe(403);
        expect(error.permission).toBe('volumes:read');
        expect(error.operationId).toBe('list-volumes');
        // The fixed summary must not echo any upstream text.
        expect(error.message).not.toContain('Forbidden');
        expect(error.message).not.toContain('xyz');
        expect(JSON.stringify(error)).not.toContain('Forbidden');
    });

    it('scans nested field errors too', () => {
        const error = httpError(
            403,
            { errors: [{ message: 'requires projects:deploy' }] },
            ALLOWLIST,
        );
        expect(error.permission).toBe('projects:deploy');
    });

    it('omits the permission when nothing matches the allowlist', () => {
        const error = httpError(403, { detail: 'permission denied: containers:write' }, ALLOWLIST);
        expect(error.permission).toBeUndefined();
        expect(error.message).toBe('Arcane request failed. HTTP 403.');
    });

    it('handles non-JSON and empty bodies', () => {
        expect(httpError(502, undefined, ALLOWLIST).permission).toBeUndefined();
        expect(httpError(502, 'not json', ALLOWLIST).permission).toBeUndefined();
    });
});

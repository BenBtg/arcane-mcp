import { afterEach, describe, expect, it } from 'vitest';
import { MockArcane, compareRequest, parseMultipart } from '../lib/mock-arcane.mjs';

const scenario = {
    exchanges: [
        {
            request: {
                operationId: 'get-container',
                method: 'GET',
                path: '/agents/env-1/containers/c1',
            },
            responses: [
                { status: 503, json: {} },
                { status: 200, json: { ok: 1 } },
            ],
        },
        {
            request: {
                operationId: 'container-action',
                method: 'POST',
                path: '/agents/env-1/containers/c1',
                query: { action: 'start' },
            },
            responses: [{ status: 200, json: { success: true } }],
        },
        {
            request: {
                operationId: 'get-container',
                method: 'GET',
                path: '/agents/env-1/containers/c1',
            },
            responses: [{ status: 200, json: { ok: 2 } }],
        },
    ],
    auxiliary: [
        {
            request: { operationId: 'listEnvironments', method: 'GET', path: '/agents' },
            responses: [{ status: 200, json: { data: [] } }],
        },
    ],
};

let mock;
afterEach(async () => mock?.stop());

const get = (url, init) => fetch(url, { headers: { 'X-API-Key': 'k' }, ...init });

describe('mock Arcane', () => {
    it('serves only auxiliary mocks before the call begins', async () => {
        mock = new MockArcane(scenario, { apiKey: 'k' });
        const url = await mock.start();
        expect((await get(`${url}/agents`)).status).toBe(200);
        expect((await get(`${url}/agents/env-1/containers/c1`)).status).toBe(404);
        expect(mock.summary().unexpected).toHaveLength(1);
    });

    it('serves retries, mutations and read-backs in order and classifies them', async () => {
        mock = new MockArcane(scenario, { apiKey: 'k' });
        const url = await mock.start();
        mock.beginCall();
        expect((await get(`${url}/agents/env-1/containers/c1`)).status).toBe(503);
        expect(await (await get(`${url}/agents/env-1/containers/c1`)).json()).toEqual({ ok: 1 });
        expect(
            (await get(`${url}/agents/env-1/containers/c1?action=start`, { method: 'POST' }))
                .status,
        ).toBe(200);
        expect(await (await get(`${url}/agents/env-1/containers/c1`)).json()).toEqual({ ok: 2 });
        const summary = mock.summary();
        expect(summary.target).toHaveLength(4);
        expect(summary.mutating).toHaveLength(1);
        expect(summary.readBack).toHaveLength(1);
        expect(summary.mismatched).toHaveLength(0);
    });

    it('records a query mismatch and a missing API key', async () => {
        mock = new MockArcane(
            { ...scenario, exchanges: scenario.exchanges.slice(1) },
            { apiKey: 'k' },
        );
        const url = await mock.start();
        mock.beginCall();
        await fetch(`${url}/agents/env-1/containers/c1?action=stop`, { method: 'POST' });
        expect(mock.summary().mismatched[0].problems.sort()).toEqual(['authentication', 'query']);
    });

    it('requires the configured base path', async () => {
        mock = new MockArcane(scenario, { apiKey: 'k', basePath: '/gateway' });
        const url = await mock.start();
        expect((await get(`${url}/agents`)).status).toBe(404);
        expect((await get(`${url}/gateway/agents`)).status).toBe(200);
    });
});

describe('request comparison', () => {
    const actual = (overrides) => ({
        method: 'GET',
        query: {},
        headers: {},
        body: Buffer.alloc(0),
        ...overrides,
    });

    it('compares query values semantically and in order for repeated keys', () => {
        expect(
            compareRequest(
                { query: { force: false, tag: ['a', 'b'] } },
                actual({ query: { force: ['false'], tag: ['a', 'b'] } }),
            ),
        ).toEqual([]);
        expect(
            compareRequest({ query: { tag: ['a', 'b'] } }, actual({ query: { tag: ['b', 'a'] } })),
        ).toEqual(['query']);
        expect(compareRequest({}, actual({ query: { limit: ['20'] } }))).toEqual(['query']);
    });

    it('parses multipart JSON parts before comparing', () => {
        const body = Buffer.from(
            '--XYZ\r\nContent-Disposition: form-data; name="project"\r\n\r\n{"name":"n"}\r\n--XYZ\r\nContent-Disposition: form-data; name="manifest"\r\n\r\n{ "fileChanges": [] }\r\n--XYZ--\r\n',
        );
        const headers = { 'content-type': 'multipart/form-data; boundary=XYZ' };
        expect(parseMultipart(body, headers['content-type'])).toEqual({
            project: '{"name":"n"}',
            manifest: '{ "fileChanges": [] }',
        });
        expect(
            compareRequest(
                { multipart: { project: { name: 'n' }, manifest: { fileChanges: [] } } },
                actual({ method: 'POST', headers, body }),
            ),
        ).toEqual([]);
    });
});

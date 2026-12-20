// Execute one materialized scenario against a variant over one transport and return
// everything observed. Assertions live in assertions.mjs.
import { MockArcane } from './mock-arcane.mjs';
import { rawHttpRequest } from './http-probe.mjs';
import {
    HTTP_TOKEN,
    HttpSession,
    StdioSession,
    VariantProcess,
    auditRecords,
    buildEnvironment,
    releasePort,
    reservePort,
    makeSandbox,
    readAuditFile,
    waitForHealth,
} from './variant.mjs';

const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Effective configuration (config file values overridden by scenario settings). */
export function effectiveSettings(scenario) {
    const fromFile = {};
    if (scenario.configFile && typeof scenario.configFile === 'object') {
        for (const [key, value] of Object.entries(scenario.configFile))
            if (typeof value === 'string') fromFile[key] = value;
    }
    const merged = { ...fromFile, ...scenario.settings };
    for (const key of scenario.unset) delete merged[key];
    return merged;
}

export function publishedName(scenario) {
    return `${effectiveSettings(scenario).MCP_TOOL_PREFIX ?? ''}${scenario.tool}`;
}

/**
 * @param {object} scenario materialized scenario
 * @param {{ command: string[], cwd: string, transport: 'stdio'|'http', timeouts: { startup: number, call: number } }} options
 */
export async function runScenario(scenario, options) {
    const { transport, timeouts } = options;
    const settings = effectiveSettings(scenario);
    const sandbox = await makeSandbox();
    const basePath = scenario.settings.ARCANE_URL === '@fixture/base-path' ? '/gateway' : '';
    const mock = new MockArcane(scenario, { basePath, apiKey: settings.ARCANE_API_KEY });
    const obs = {
        transport,
        startup: undefined,
        initialize: undefined,
        listed: undefined,
        call: undefined,
        probes: [],
        cli: undefined,
        processStopped: undefined,
        harnessError: undefined,
    };
    let proc;
    let session;
    let httpPort;
    try {
        const mockUrl = await mock.start();
        httpPort = transport === 'http' ? await reservePort() : undefined;
        const env = await buildEnvironment(scenario, { transport, mockUrl, sandbox, httpPort });
        const port = env.MCP_HTTP_PORT ? Number(env.MCP_HTTP_PORT) : httpPort;
        const baseUrl = `http://127.0.0.1:${port}`;
        const authDisabled = env.MCP_AUTH_DISABLED === 'true';
        const token = authDisabled ? undefined : env.MCP_AUTH_TOKEN;

        if (scenario.action === 'cli-check') {
            mock.beginCall();
            proc = new VariantProcess({
                command: options.command,
                cwd: options.cwd,
                env,
                args: ['check'],
            });
            const exit = await Promise.race([
                proc.exited,
                settle(timeouts.call).then(() => undefined),
            ]);
            obs.cli = { exit, timedOut: exit === undefined };
        } else {
            proc = new VariantProcess({
                command: options.command,
                cwd: options.cwd,
                env,
                args: ['serve'],
            });
            if (transport === 'stdio') {
                session = new StdioSession(proc);
                const init = await session.initialize(timeouts.startup);
                obs.initialize = init;
                obs.startup = init.message?.result ? 'succeeded' : 'failed';
            } else {
                const healthy = await waitForHealth(baseUrl, proc, timeouts.startup);
                obs.startup = healthy ? 'succeeded' : 'failed';
                if (
                    healthy &&
                    ['call', 'discover', 'discover-and-call'].includes(scenario.action)
                ) {
                    session = new HttpSession(baseUrl, token);
                    obs.initialize = await session.initialize(timeouts.startup);
                    if (!obs.initialize.message?.result) obs.startup = 'failed';
                }
            }
            obs.stderrAtReady = proc.stderr.text;

            if (obs.startup === 'succeeded') {
                if (scenario.action === 'discover' || scenario.action === 'discover-and-call') {
                    obs.listed = await session.listTools(timeouts.call);
                }
                if (scenario.action === 'call' || scenario.action === 'discover-and-call') {
                    mock.beginCall();
                    obs.callStarted = performance.now();
                    obs.call = await session.callTool(
                        publishedName(scenario),
                        scenario.input,
                        scenario.rawArguments,
                        timeouts.call,
                    );
                    obs.callEnded = performance.now();
                }
                if (scenario.action === 'http-authentication') {
                    mock.beginCall();
                    const payload = JSON.stringify({
                        jsonrpc: '2.0',
                        id: 1,
                        method: 'tools/call',
                        params: { name: publishedName(scenario), arguments: scenario.input },
                    });
                    const base = [
                        ['Accept', 'application/json, text/event-stream'],
                        ['Content-Type', 'application/json'],
                    ];
                    obs.probes.push({
                        kind: 'missing',
                        response: await rawHttpRequest({
                            port,
                            method: 'POST',
                            path: '/mcp',
                            headers: base,
                            body: payload,
                        }),
                    });
                    obs.probes.push({
                        kind: 'invalid',
                        response: await rawHttpRequest({
                            port,
                            method: 'POST',
                            path: '/mcp',
                            headers: [...base, ['Authorization', 'Bearer synthetic-invalid-token']],
                            body: payload,
                        }),
                    });
                }
                if (scenario.action === 'http-origin') {
                    mock.beginCall();
                    obs.probes.push({
                        kind: 'origin',
                        response: await originProbe(
                            scenario.httpProbe,
                            port,
                            token ?? HTTP_TOKEN,
                            authDisabled,
                        ),
                    });
                }
                // Let trailing audit lines and diagnostics flush.
                await settle(150);
            }
        }
        if (scenario.expected.processStopped !== undefined && proc) {
            const exit = await Promise.race([proc.exited, settle(5000).then(() => undefined)]);
            obs.processStopped = exit !== undefined;
        }
        obs.auditFile = settings.AUDIT_LOG_FILE
            ? await readAuditFile(
                  sandbox.aliases[settings.AUDIT_LOG_FILE] ?? settings.AUDIT_LOG_FILE,
              )
            : undefined;
    } catch (error) {
        obs.harnessError = error?.message ?? String(error);
    } finally {
        if (proc) obs.exit = await proc.stop();
        obs.httpResponses = session instanceof HttpSession ? session.responses : [];
        obs.stdout = proc?.stdout.text ?? '';
        obs.stderr = proc?.stderr.text ?? '';
        obs.protocolErrors = transport === 'stdio' ? (proc?.protocolErrors ?? 0) : 0;
        obs.requests = mock.summary();
        await mock.stop();
        await sandbox.cleanup();
        if (httpPort !== undefined) releasePort(httpPort);
    }
    const primary = transport === 'stdio' ? obs.stderr : obs.stdout;
    obs.audit = auditRecords(primary);
    obs.auditOther = auditRecords(transport === 'stdio' ? obs.stdout : obs.stderr);
    obs.auditFileRecords = obs.auditFile === undefined ? undefined : auditRecords(obs.auditFile);
    return obs;
}

async function originProbe(probe, port, token, authDisabled) {
    const headers = [];
    if (probe.method === 'POST') {
        headers.push(
            ['Accept', 'application/json, text/event-stream'],
            ['Content-Type', 'application/json'],
        );
    }
    const origins =
        probe.origin === null ? [] : Array.isArray(probe.origin) ? probe.origin : [probe.origin];
    for (const origin of origins) headers.push(['Origin', origin]);
    switch (authDisabled ? 'missing' : probe.authorization) {
        case 'valid':
            headers.push(['Authorization', `Bearer ${token}`]);
            break;
        case 'valid-mixedcase-scheme':
            headers.push(['Authorization', `bEaReR  ${token}`]);
            break;
        case 'invalid':
            headers.push(['Authorization', 'Bearer synthetic-invalid-token']);
            break;
        case 'malformed':
            headers.push(['Authorization', `Bearer${token}`]);
            break;
        case 'duplicate':
            headers.push(
                ['Authorization', `Bearer ${token}`],
                ['Authorization', 'Bearer synthetic-invalid-token'],
            );
            break;
        default:
            break;
    }
    if (probe.requestMethod !== undefined)
        headers.push(['Access-Control-Request-Method', probe.requestMethod]);
    if (probe.requestHeaders !== undefined)
        headers.push(['Access-Control-Request-Headers', probe.requestHeaders]);
    const body =
        probe.method === 'POST'
            ? JSON.stringify({
                  jsonrpc: '2.0',
                  id: 1,
                  method: 'initialize',
                  params: {
                      protocolVersion: '2025-03-26',
                      capabilities: {},
                      clientInfo: { name: 'fixture', version: '1' },
                  },
              })
            : '';
    return rawHttpRequest({ port, method: probe.method, path: '/mcp', headers, body });
}

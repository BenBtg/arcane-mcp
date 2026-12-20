# Shared conformance harness

The harness runs the shared fixtures in
[`specs/001-arcane-mcp-v1/contracts/fixtures`](../specs/001-arcane-mcp-v1/contracts/fixtures/README.md)
against any implementation of the specification, in any language, and writes a
[conformance report](../specs/001-arcane-mcp-v1/contracts/fixtures/conformance-report.md). It is
task T072 in [`tasks.md`](../specs/001-arcane-mcp-v1/tasks.md).

It is dependency-free apart from `ajv` (already a dev dependency) and needs Node.js 22.

## Running it

```bash
node harness/run.mjs --variant typescript --label ts-dist --transport stdio \
    --out report-stdio.json -- node dist/index.js
```

- The command after `--` launches the variant. The harness appends `serve`, or `check` for the
  CLI scenarios.
- `--transport stdio|http` selects one transport. Run once per transport; each produces its own
  report.
- `--cwd <dir>` is the variant checkout. Its git revision and dirty state go into the report.
- `--select a,b,prefix*` runs a subset. Every other scenario is reported as `not-run` with reason
  `not-selected`.
- `--concurrency`, `--startup-timeout` and `--call-timeout` tune the run (defaults 4, 10 s and
  30 s).

The exit code is 0 when nothing failed, 1 when any scenario failed and 2 for a harness or usage
error. A full run of all 692 scenarios takes under a minute per transport.

## What each scenario does

For every scenario the harness starts a fresh loopback mock of Arcane, a private temporary
directory and a fresh variant process with a clean environment: only `PATH` (and its Windows
equivalents) and `LANG` are inherited, so no host `ARCANE_`/`MCP_` setting or secret reaches the
variant. It then follows the scenario's `action`:

| Action                                | What the harness does                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| call (default)                        | Initializes MCP, calls the tool, waits for the result.                                               |
| `startup`                             | Waits for readiness (MCP `initialize` on stdio, `GET /healthz` on HTTP), or for the process to fail. |
| `discover` / `discover-and-call`      | Lists tools, then optionally calls the named one directly.                                           |
| `cli-check`                           | Runs `check` and captures its exit code and output.                                                  |
| `http-authentication` / `http-origin` | Sends raw HTTP requests, including duplicate header fields.                                          |

It checks every expectation key in the fixture against the MCP result, the requests the mock
received, the audit records and the diagnostics, plus the global forbidden markers on every
channel. Every result's text must equal the exact rendering of its `structuredContent`, and every
`structuredContent` must validate against `canonical-result.schema.json`.

## Conventions the harness relies on

These come from the contracts; where a contract leaves the mechanism open, this is what the
harness does.

- **Audit records** are the JSON lines whose `event` is `tool_call` on the primary channel
  (stderr for stdio, stdout for HTTP). Other lines are diagnostics.
- **CLI `check` output**: each enabled read tool is named on its own line, and lines for tools
  that were not checked contain `not-checked`.
- **MCP dispatch** for a raw HTTP probe is inferred from the response: a JSON-RPC result or error
  in the body means the request reached MCP.
- **Retry delays** are measured at the mock and accepted from 25 ms early to 400 ms late.
- **Input schema comparison** ignores `title`, `description`, a top-level `$schema`, key order and
  `required` order, as the contracts allow.

## Not yet supported

These scenarios are always reported as `not-run` with reason `unsupported`, never as a pass:

- the self-signed TLS mock (`mockTls`, 2 scenarios)
- audit-sink fault injection (`faults`, 6 scenarios)
- the byte-split subcases of `splitAtEveryByteBoundary` (18 scenarios; their unsplit case runs),
  because the harness cannot yet prove each split reaches the variant as a real chunk boundary

## Checking the harness itself

`harness/stub/stub-server.mjs` is a deliberately incomplete stub variant. It implements two tools
and the HTTP authentication and Origin rules, and rejects everything else. The tests in
`harness/test/` run the harness against it and require it to pass what the stub does right and
fail what it does wrong. They run with `npm test`.

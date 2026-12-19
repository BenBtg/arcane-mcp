# Shared fixture drafts

These are synthetic, implementation-neutral test data, not a server or a test harness. The fixture
set is incomplete: T067 and T068 remain open, and the scenarios below do not replace the full
edge-case and secret-leak matrices in the contracts and tasks.

`fixture.schema.json` is the JSON Schema Draft 2020-12 structural schema for both fixture files.
Validation against it is necessary but not sufficient: scenario IDs must be unique across both
files; each edge base and every exchange reference must exist; JSON Pointers must resolve before
replacement or removal; and a scenario must not specify conflicting replacements for the same
request or response. Requests and successful responses must also be checked against the pinned
OpenAPI and applicable source-backed exceptions. Do not treat successful schema validation as
evidence that the contract, scenario coverage or implementation is complete.

## Baseline

`baseline.json` supplies one success scenario for each tool, default settings, auxiliary discovery
mocks, target exchanges and expected outcomes. Start a fresh server and mock for each scenario.
Remove inherited `ARCANE_`, `MCP_`, `AUDIT_LOG_FILE` and `LOG_LEVEL` settings before applying
fixture settings to defaults. Set `ARCANE_URL` to the fresh mock's loopback base URL; a scenario
can unset it or replace it with `@fixture/base-path`, which means that URL with `/gateway/`
appended. In the latter case the mock expects `/gateway` before every auxiliary and target
operation path, including startup version diagnostics. Never contact an external URL.
For `mockTls: self-signed`, run the mock over loopback HTTPS using a fresh, private self-signed
certificate valid for `localhost`, and set the mock URL to that host. Do not install its
certificate as trusted; remove inherited runtime overrides that disable certificate verification
or add trust anchors. `startupTlsWarning` checks for the exact fixed warning in
[config.md](../config.md); verify no certificate contents are recorded. HTTP requests count only
when received by the mock, not rejected TLS handshakes.
Point `ARCANE_CONFIG` at a private temporary file containing `{}`
or the scenario's `configFile` object; for `configFileRaw`, write that string as the file's exact
UTF-8 bytes instead. The `@fixture/nonexistent-config` alias is a path that does not exist in the
private directory. Do not read a host's default configuration or expose unrelated host secrets to
the variant process. Do not supply a prefix unless a scenario specifies one.
Run every scenario separately for each applicable transport. The report's transport supplies
`MCP_TRANSPORT` unless a scenario explicitly specifies it; an explicit different transport makes
that scenario not applicable to the report. For HTTP, supply the synthetic bearer token
`synthetic-http-token`, `MCP_HTTP_HOST=127.0.0.1`, and an available nonzero
`MCP_HTTP_PORT` unless the scenario overrides them. Scenario settings otherwise take precedence
over baseline settings. The maximum-port validation case uses stdio so an occupied port does not
turn a valid configuration into a spurious failure.
`input` is the MCP tool argument object. Follow `exchanges` in order; an exchange contains an
expected request and a mock response. `auxiliaryMocks` may serve the listed non-mutating
discovery operations separately from target exchanges. Once the tool call begins, a request
matching the next target exchange takes precedence over an identical auxiliary mock; this matters
for `environment_list` and `version_get`. Compare query parameters semantically,
including repeated values in order, and ignore query parameter ordering. Parse the two multipart
JSON-string parts as JSON before comparing their values.

`semanticValues` identifies data that the result must communicate: `source` is the zero-based
exchange index followed by a colon and dot-separated path inside the mock JSON, and `value` is the
expected semantic value. A compliant result must not substitute a different value. `minimumResult`
is the applicable output-contract excerpt, not an additional exact text assertion. Compare `shown`, `total`, flags
and outcome fields semantically. `structuredContent` is the exact canonical expected object;
compare JSON objects without regard to key order, but preserve array order and exact values.
`expectedText` is the exact UTF-8 human-text rendering, including all newlines.
Normalize a missing MCP `isError` to false. Unknown or absent totals must not be invented. Do not equate
MCP protocol stdout with diagnostics in stdio mode. Apply the global forbidden-marker and
mutating-request expectations to every scenario; never include synthetic secrets in test reports.

## Edge scenarios

`edges.json` identifies a baseline by `base`. Each scenario runs independently with a fresh mock
and server. Merge `config` and `input` into the baseline settings and input respectively; values
replace existing properties. A null configuration override unsets that key; a null input remains
an explicit JSON null. `replaceInput`, when present instead of `input`, replaces the entire
argument object. `rawToolArgumentsJson`, when present instead of either input override, is
inserted verbatim as the JSON value of the MCP call's `arguments`, without decoding or
reserializing it. Unless explicitly replaced, the
baseline exchange's request and response apply. `replaceExchange` is the zero-based target
exchange to modify; `responses` provides successive attempt responses for that request in order,
with `fromBaselineExchange` referencing an original response by index.

`expectedRequestPath`, `expectedRequestQuery`, `expectedRequestBody` and `expectedRequestMultipart` replace the
corresponding request expectation of `replaceExchange`, or exchange zero when it is omitted; an
empty query means no query parameters. `responseFromBaseline` keeps the original response.
`removeFromExchangeResponse` deletes the JSON Pointer from that exchange's mock JSON.
`replaceResponseFields` overwrites the specified JSON Pointers in that exchange's mock JSON.
`repeatResponseText` replaces one JSON Pointer with `text` repeated `count` times.
`auxiliaryEnvironmentList` replaces the discovery response's data array. Set its `totalItems` to
the array length, `itemsPerPage` to 20, `currentPage` to 1, `totalPages` to the ceiling of length
divided by 20, and `hasNextPage` to false. `text`, `textSegments`, `rawBytesHex`, and `streamLines` replace the selected response
body; text segments are concatenated, hexadecimal represents raw bytes, and each stream line ends
with a newline. `responseHeaders` supplies the specified HTTP headers without transforming those
bytes. A `repeatText`
segment repeats its text exactly `count` times. `keepStreamOpen` withholds EOF until the
configured stream timeout; a response with `timeout: true` sends no response until the configured
request timeout. `omitContentLength` serves the response without a Content-Length header so the
consumer must enforce the limit while reading. A run with `splitAtEveryByteBoundary` repeats the case once for each split of the
encoded body into two chunks, including inside UTF-8 characters.
The report counts the unsplit case and all interior splits separately as described in
[conformance-report.md](conformance-report.md).
`auxiliaryVersion` replaces the startup `getVersion` auxiliary mock, including each retry.
For `startupVersionDiagnostic`, inspect startup diagnostics before readiness: `mismatch` and
`unavailable` require the corresponding exact fixed diagnostic in [config.md](../config.md),
while `none` requires neither. Do not copy upstream version strings or errors into diagnostics.

The harness maps `@fixture/audit.jsonl` to a new writable file path in a private temporary
directory, `@fixture/existing-directory` to an existing directory path, and
`@fixture/secret-directory` to an existing directory whose final component is
`synthetic-api-key-fixture-private-path`. Both directory aliases must name directories, not files;
the last fixture ensures that operating-system errors containing a sensitive path are suppressed.
`faults.auditFile: fail-before-mutation` causes the post-startup preflight to fail before the
target mutation. `fail-record-append` allows startup, preflight and target exchanges, then fails the
single audit-file append. The harness must use deterministic platform or test-runtime fault
injection and record the technique; it must not inject a failure into the primary sink for these
file-failure cases. `faults.primaryAudit: fail-record-append` instead fails the primary record
write after target exchanges while leaving the HTTP response channel usable; verify the process
subsequently stops. No successful primary audit record is asserted in that case.

Each edge `expected` replaces the baseline `expected` object; global expectations still apply.
When an error, refusal or
unknown stream prevents later target exchanges, do not serve those exchanges. Counts distinguish
target attempts, mutation attempts and read-back attempts from auxiliary discovery; retries are
attempts of the same exchange. `mustNotContain` applies independently to tool responses,
diagnostics and audit. `sanitizedText` is the expected returned content before notices;
`containsText` checks retained content rather than layout. Check configured byte limits on the
complete MCP text including notices and the canonical structured representation separately, not
on raw mock data. `structuredSubset` recursively compares the specified object properties and
array values against canonical `structuredContent`. Arrays must match exactly in length, order
and elements; unspecified object properties are checked against the
canonical contract, not ignored as permitted extensions. `structuredAbsentPaths` contains JSON
Pointers that must not exist in `structuredContent`. The other expectation fields remain mandatory.
When no fixed `expectedText` is supplied, independently render the actual structured result using
[human-rendering.md](../human-rendering.md) and require exact text equality.
Retry-delay assertions use a
controllable or measured clock and allow scheduling tolerance without changing the configured
delay. For `action: startup`, no tool call is made. For `startup: succeeded`, establish readiness
using MCP initialization in stdio mode or `/healthz` in HTTP mode, then terminate the fresh server.
For `discover-and-call`, first inspect tool
discovery, then directly call the disabled name. In HTTP mode, authenticate with the configured
synthetic token, except `http-authentication`, which sends two raw JSON-RPC `tools/call` POSTs
using the baseline tool and input, one without a token and one with `synthetic-invalid-token`.
Do not initialize MCP first. Both must return 401 before tool dispatch; assert no target request
or tool-call audit record, require `WWW-Authenticate: Bearer`, and check response headers and body
as well as diagnostics and audit for every forbidden marker.
For `action: discover`, initialize MCP and list tools without invoking any. Compare `listedTools`
as an unordered exact set of published names. When `discoveryAnnotations` is true, compare all four
explicit annotation booleans against the catalogue's class rules for every listed tool. When
`inputSchemasMatch` is true, compare each input schema structurally with its materialized template,
ignoring object-key and set-like `required` array order. Ignore fixed `title` and `description`
annotations when comparing, but require a nonempty description for every top-level input property.
When a fixture explicitly disables HTTP authentication, send no Authorization header.
For `action: http-origin`, do not initialize MCP beforehand: send one request to `/mcp`, with the
specified `Origin` omitted when null, the indicated valid, invalid or missing bearer credential,
and optional preflight headers exactly as supplied. `valid-mixedcase-scheme` sends
`bEaReR  <configured-token>`; `malformed` sends `Bearer<configured-token>` with no separator.
`duplicate` sends two Authorization fields, one with the valid bearer and one with
`synthetic-invalid-token`; an array-valued Origin sends each element as a separate Origin field.
Use a raw HTTP adapter that actually transmits duplicate fields; if unavailable, mark the
corresponding subcase not-run rather than silently combining or dropping them.
For POST, send an MCP JSON-RPC `initialize`
request with ID 1, protocol version `2025-03-26`, empty capabilities and client name/version
`fixture`/`1`; accept a valid negotiated initialize result for HTTP 200. For POST, send
`Accept: application/json, text/event-stream` and `Content-Type: application/json`. For OPTIONS,
send no body and add the specified request-method and request-headers fields. Count MCP
dispatch separately from target Arcane requests, using an instrumented adapter or equivalent
observable mechanism; report the subcase not-run if dispatch cannot be observed. For rejected requests and all preflights, assert
no tool call or tool-call audit; for successful initialization, assert no tool call. Check
`httpStatus`, exact `Access-Control-Allow-Origin` or its absence, empty body where specified, and
the contract's `Vary` requirements. If `httpPreflightAllowed` is true, require the exact permitted
method/header fields in [config.md](../config.md); otherwise require that neither CORS allow field
is present. For HTTP 401, require `WWW-Authenticate: Bearer`. Apply `mustNotContain` to response
headers and body as well as diagnostics and audit.
For `action: cli-check`, run `arcane-mcp check` as a fresh process against the mock instead of
starting MCP. Supply the scenario configuration and capture exit code, stdout, stderr and audit.
The baseline exchanges are the version diagnostic requests; the serve-only startup check is not
run. Compare `checkedTools` (attempted, whether successful or failed) and `notCheckedTools`
as unordered exact sets reported by the command,
and compare `targetRequests` and `auditRecords` as for tool calls. Do not require a fixed CLI
layout. When `versionCheck` is `matched` or `mismatch`, require the report to identify both
connected version values and the pin, and whether either differs; `failed` requires a safe
failure instead. Apply `mustNotContain` to all captured channels.
`auditOutcome` denotes the semantic outcome, not a mandatory literal spelling.
`auditFailureFlag` checks the `auditFailure` boolean in the primary audit record.
`inputUnicodeRejected` accepts either a canonical tool validation error or a JSON-RPC error code
`-32700` or `-32602` before dispatch; in all cases no target request is allowed. A pre-dispatch
protocol error is not an invoked tool call and does not require a tool-call audit record.

Before T068 closes, reconcile these drafts with every required acceptance and secret-leak case.
The future shared harness must implement the result mapping and conformance report under T072.

# Shared behavioral edges

These rules complement the per-tool contracts. They are implementation-neutral and apply to
every variant. Operator-configurable limits and their defaults are in [config.md](config.md).

## Input validation

- Reject unknown tool input properties, wrong types, malformed path segments and out-of-range
  numbers as MCP errors before the target operation. Do not silently coerce strings, booleans or
  numbers. Preserve valid input values and array order. An omitted optional argument is distinct
  from an explicit empty string, false, zero or empty array. Reject unpaired UTF-16 surrogates
  anywhere in input strings or object keys before the target operation. A JSON parser may reject
  such a request before dispatch with JSON-RPC parse error `-32700` or invalid-params error `-32602`;
  otherwise return the canonical tool validation error. Do not silently replace invalid input.
- Reject null for every input except `event_list.type`, where null is equivalent to omission.
  Resource IDs and project/container names must be nonempty and contain non-whitespace content.
  Empty `envContent` and `composeContent` are permitted for an update, so they can clear content.
- List `start` is an integer from zero through `ARCANE_LIST_MAX_START`; list `limit` is an integer
  from one through `ARCANE_LIST_MAX_LIMIT`. If a list limit is omitted and Arcane's documented
  default exceeds the configured maximum, explicitly send the configured maximum; otherwise omit
  it and use Arcane's default. `event_list.limit` is per event-type filter, matching Arcane.
- `activity_get.limit` is an integer from one through `ARCANE_ACTIVITY_MAX_MESSAGES`. If omitted,
  use Arcane's default of 500 unless the configured maximum is smaller, in which case send that
  maximum. All numeric inputs and configured integers must be exactly representable JSON
  safe integers.
- `container_logs.lines` is an integer from one through `ARCANE_LOG_MAX_LINES`; omission uses
  `ARCANE_LOG_DEFAULT_LINES`. Reject an invalid value rather than silently clamping it. After
  redacting the complete decoded stream, select the last requested number of lines. A line ends
  with LF or, for the last line, EOF; retain the LF and any preceding CR verbatim. A final LF
  does not create an additional empty line, but consecutive LFs do represent blank lines. Empty
  input has no lines. Requested line selection alone does not set the byte-truncation warning.
- Count both the encoded log-body bytes after HTTP transfer framing and the decoded body bytes
  after any HTTP content decoding but before UTF-8 decoding. If either count exceeds
  `ARCANE_LOG_DOWNLOAD_MAX_BYTES`, stop consuming it and return a safe `invalid-response` error;
  never return a partial download as though it were the newest lines. Exactly the configured
  number of bytes is allowed. A Content-Length header may cause earlier rejection, but does not
  replace counting actual bytes. This input limit is independent of the output byte limit.
- `project_create` requires nonempty `name` and `composeContent`; `project_update` requires at
  least one of `composeContent` and `envContent`. `project_restart.services` accepts an empty
  array to target all services, but an entry must be nonempty. Preserve array order and serialize
  `services` as repeated query parameters.
- `container_create.env` entries use `KEY=VALUE` with a nonempty key; preserve the value,
  including additional equals signs, and the order and duplicates. `restartPolicy` is one of
  `no`, `always`, `unless-stopped` or `on-failure`. Forward supplied `ports`, `labels` and
  other exposed native values without inventing undocumented Arcane restrictions; surface
  Arcane's validation errors.
- For `event_list.type`, preserve filter order and serialize a nonempty array as repeated `type`
  query parameters. An empty array and null both omit `type`. Other query parameters use the
  pinned OpenAPI serialization; query-string ordering is not significant.

## Errors and retries

Client validation and disabled-tool calls return `isError: true` and do not send the target
operation. Arcane HTTP errors include their actual status and a fixed safe summary; never return
or log upstream freeform title, detail, field errors or exception text. If upstream details
identify a permission that exactly matches the pinned permission allowlist, include the fixed
allowlisted name. Non-JSON errors and transport failures use fixed safe summaries without
fabricated status or detail. For a read, HTTP 200 with `success: false`, an invalid response
body, or an unexpected schema is an error, not success. For a sent mutation, an unusable or
schema-invalid non-stream 2xx acknowledgement, including `success: false`, does not establish whether the
write occurred: report `write-outcome-unknown` with `errorKind: invalid-response` and never retry
or perform a speculative read-back. Streamed write outcomes and read-back exceptions follow
[write-outputs.md](write-outputs.md).

Never return or log process command lines, activity message bodies, event titles or descriptions,
or project update error messages. Process output may include a count and numeric PID/PPID values;
activity output may include a message count. These restrictions do not grant best-effort exposure
for those channels: only container logs and Compose content have that accepted exception.

For GET requests only, retry connection failures, request timeouts and HTTP 429, 502, 503 and 504.
The default two retries mean at most three attempts. Wait `ARCANE_RETRY_BASE_MS` before the first
retry, doubling for each subsequent retry and capping at `ARCANE_RETRY_MAX_MS`; no random jitter
is used. If a valid `Retry-After` requests a longer delay, honor it up to that configured cap.
After trimming HTTP optional whitespace, interpret `Retry-After` as nonnegative ASCII decimal
integer seconds or an RFC 9110 HTTP-date; for a date, use the wall clock when the response is
received and treat past dates as zero delay. Ignore invalid values. Avoid numeric overflow by
comparing large delays to the cap before converting or multiplying. Measure waits with a monotonic clock.
Other HTTP statuses are not retried. Every non-stream request attempt uses
`ARCANE_REQUEST_TIMEOUT_S`; deploy streams use `ARCANE_DEPLOY_TIMEOUT_S`. Never automatically
retry a non-GET request. An internal GET retry does not create an additional tool-call audit record.
A non-GET request that was sent but loses its response or times out has an unknown write outcome,
not a confirmed failure. Return `isError: true` and a `write-outcome-unknown` warning; do not
repeat the request or claim that retrying is safe.

## Redaction and truncation

Redact before applying byte limits. Treat streamed log chunks as a continuous decoded text stream
for supported recognizable patterns, so chunk boundaries alone do not expose them. Replace invalid
UTF-8 input sequences with the Unicode replacement character before measuring returned UTF-8 bytes.
Best-effort unstructured redaction and its limitations are documented in
[redaction.md](redaction.md); `.env` field values are always redacted.

Reserve the first-line result and required warnings and truncation notice inside the applicable
configured byte limit. Retain the newest or oldest remaining content as configured, without
splitting a UTF-8 character. [human-rendering.md](human-rendering.md) specifies the common text
renderer and exact bounded selection algorithm. For lists, report the count of items actually
visible after truncation; do not claim a partial item was fully shown. If there is insufficient
space to show any item, report zero shown. An unavailable Arcane total stays unknown. No limit
changes stored Arcane data.

## Planned boundary checks

For each configured numeric limit, exercise the default, a valid override, zero, a negative value,
a non-integer, its maximum and a value above it. Check absent versus false, zero, empty and null
where applicable. Exercise retryable and non-retryable errors, configured retry count zero,
timeouts, retry delay capping and one audit record per call. Exercise Unicode, invalid UTF-8,
long first lines, oversized list items, redaction across chunks and both truncation directions.

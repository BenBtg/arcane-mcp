# Audit sink behavior

The primary audit sink is stderr in stdio mode and stdout in HTTP mode. Every tool call, including
a disabled-tool refusal, attempts one redacted JSON-line record there; internal retries do not
create extra records. Authentication refusals are also recorded without copying a token. The
optional `AUDIT_LOG_FILE` receives a copy of each record. Audit records are separate from MCP
protocol responses and use the fields in [data-model.md](../data-model.md).

If a configured audit file cannot be opened for appending at startup, fail startup without
accepting tool calls. Before any Arcane mutation, verify the configured file is writable without
appending an audit record. This check is a best-effort preflight, not a guarantee against a
subsequent disk or I/O failure. If a failure is detected before sending a mutation, do not send
the mutation: return `isError: true`, outcome `error`, `errorKind: audit`, and the `audit-failure`
warning. A primary audit record and safe diagnostic are still attempted.

After a call, append its audit record to the optional file before emitting the primary record.
If the file append fails, do not retry an uncertain or partial append. Attempt one primary
record with `auditFailure: true` and emit a fixed safe diagnostic, without copying
filesystem exception text, paths, credentials or tool arguments. A successful read with a failed
audit append returns the same safe audit error instead of its data. For an already-confirmed
write, preserve its confirmed result, observed or unknown state, and `isError` semantics; add the
`audit-failure` warning. Never say that the confirmed write failed or imply that it should be
repeated. Preserve an unknown write outcome and `isError: true` when the action outcome was
already unknown, also adding `audit-failure`. For an already-failed call, preserve its safe
error outcome and add `audit-failure`; do not replace a known failure with a success or repeat
the operation.

The primary sink itself can fail, so durable emission cannot be guaranteed in that circumstance.
Do not silently continue after detecting its failure: attempt a fixed safe diagnostic and an
`audit-failure` result if the response channel is still usable, refuse subsequent mutations, and
stop the process. When that channel is usable, deliver the result before stopping and apply the same
outcome rule as for a file failure: return a safe audit error for a successful read, retain an
already-confirmed write, and retain an unknown or failed outcome. A failure to write a diagnostic
cannot be treated as proof that one was emitted.
No sink failure is permission to retry a non-GET Arcane request.

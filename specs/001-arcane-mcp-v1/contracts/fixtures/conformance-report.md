# Conformance reporting

Each variant and transport produces a separate JSON document conforming to
[conformance-report.schema.json](conformance-report.schema.json). `variant.revision` is the full
committed source SHA; `variant.dirty` records whether the tested checkout had uncommitted changes.
`fixtureRevision` is the full specification commit SHA used for the run. `executableLabel` is an
operator-supplied nonsecret identifier for the launch command; do not record raw command arguments,
environment values, paths, credentials, fixture payloads, response bodies, diagnostic text or
exception messages in the report. Record the platform and runtime/compiler versions when known.
A dirty checkout is not reproducible from its revision alone and must be identified as such.

The optional `configuration` object may contain only these nonsecret keys: `ARCANE_TOOL_PRESET`,
`ARCANE_GET_RETRIES`, `ARCANE_REQUEST_TIMEOUT_S`, `ARCANE_DEPLOY_TIMEOUT_S`,
`ARCANE_RETRY_BASE_MS`, `ARCANE_RETRY_MAX_MS`, `ARCANE_LIST_MAX_LIMIT`,
`ARCANE_LIST_MAX_START`, `ARCANE_ACTIVITY_MAX_MESSAGES`, `ARCANE_LOG_DEFAULT_LINES`,
`ARCANE_LOG_MAX_LINES`, `ARCANE_LOG_DOWNLOAD_MAX_BYTES`, `ARCANE_STREAM_LINE_MAX_BYTES`, `ARCANE_DEPLOY_PROGRESS_ENABLED`,
`MCP_OUTPUT_MAX_BYTES`, `MCP_LOG_OUTPUT_BYTES`, `MCP_TOOL_OUTPUT_BYTES`,
`MCP_LOG_TRUNCATION`, and `MCP_TOOL_TRUNCATION`. Do not record `ARCANE_URL`,
`ARCANE_API_KEY`, `MCP_AUTH_TOKEN`, `AUDIT_LOG_FILE` or arbitrary argument values.

`results` contains exactly one entry for every baseline and edge scenario ID in the selected
fixture revision, with no duplicates. An unselected scenario is `not-run` with reason
`not-selected`; a scenario explicitly requiring a different transport is `not-run` with reason
`not-applicable`. Neither is a pass, and a missing scenario is not a pass. Full conformance for
one transport requires every applicable scenario to pass; a `not-applicable` scenario is not a
coverage failure for that transport. A scenario without expanded subcases has one
subcase. For `splitAtEveryByteBoundary`, test one unsplit body and one split after each byte
position from 1 through length minus 1. The split must reach the consumer as an actual chunk
boundary; separate network writes alone do not prove this. Use an instrumented test adapter or
equivalent observable fault-free mechanism, and mark the subcases `not-run` if the boundary
cannot be guaranteed.

`subcases` is the total planned count; `failedSubcases` and `notRunSubcases` count the respective
subcases. A scenario is `fail` when any subcase fails; otherwise it is `not-run` when any subcase
was not run, and `pass` only when every subcase passes. The two counts cannot exceed `subcases`
in sum. `reasonCodes` uses only the schema's fixed safe categories, never raw values. Passes have
an empty `reasonCodes` list; a failure or not-run result has at least one reason. `summary`
contains the exact counts of scenario statuses in `results`. Schema validation alone does not
establish these cross-field invariants or conformance.

For explicitly unsupported transformed-secret cases, `residualExposure` records the categorical
observation `masked`, `visible`, `partial`, or `not-observed`, never the tested bytes. This is
descriptive rather than a requirement that every transformed value be detected. Omitting these
cases or the mandatory best-effort warning cannot be reported as a pass. Apply the same report
rules to stdio and HTTP; compare the two transport-specific reports without treating a missing
transport as passing.

For a fixture with `residualProbe`, inspect only the returned canonical log text. Classify as
`visible` if it contains the full probe, otherwise `partial` if it contains any listed fragment,
otherwise `masked` if it contains `[REDACTED]`, otherwise `not-observed`. These classifications do
not alter pass/fail: only the fixture's mandatory redaction, warning and other assertions do.

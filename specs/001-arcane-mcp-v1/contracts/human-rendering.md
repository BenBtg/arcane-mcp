# Deterministic human-readable rendering (draft)

Each tool result contains exactly one MCP `content` item with `type: "text"`, plus the canonical
`structuredContent` object. Render the text from that same already-redacted, already-bounded
object; never render directly from Arcane's response or the caller's arguments. The harness
regenerates this text from `structuredContent` and compares it byte for byte. All line endings
below are LF, even on Windows.

The first line is the following outcome label, one ASCII space, the unprefixed `tool`, and LF:

| `outcome` | Label |
|---|---|
| `success` | `OK` |
| `error` | `ERROR` |
| `confirmed-state-unknown` | `CONFIRMED (state unknown)` |
| `still-visible` | `CONFIRMED (still visible)` |
| `write-outcome-unknown` | `UNKNOWN` |

For each warning code in canonical order, append `WARNING: `, its exact sentence below, and LF:

| Warning code | Sentence |
|---|---|
| `best-effort` | `Unknown or transformed secrets may remain.` |
| `env-unparsed` | `Environment content could not be parsed and was suppressed.` |
| `version-mismatch` | `A connected Arcane version differs from the pin.` |
| `project-managed` | `The container is managed by a project.` |
| `ownership-unknown` | `Container ownership could not be determined.` |
| `state-unknown` | `The write was confirmed but resulting state is unknown.` |
| `still-visible` | `Arcane still finds the resource after the confirmed deletion.` |
| `write-outcome-unknown` | `The write outcome is unknown; do not assume a retry is safe.` |
| `audit-failure` | `An audit sink failed; a confirmed write remains confirmed.` |
| `truncated` | `The result was truncated.` |

For a successful `container_logs` result append `Log:\n` followed by `data.text` verbatim, or
`[omitted]` if that property is absent. Append nothing after it. For a successful `project_compose`
result append `Compose:\n`, the verbatim `data.composeContent` or `[omitted]` if absent, then
`\nEnvironment keys: `, the canonical JSON serialization of `data.envKeys` or `unavailable` if
absent, and LF. The extra LF after Compose is present even when Compose already ends in LF.
For every other outcome or tool append `Data: `, the canonical JSON serialization of `data`,
and LF. Do not add Markdown fences, timestamps, decoration, resource identifiers outside `data`,
or any other text. Labels and warning sentences are fixed server-owned strings, not upstream
content. Canonical serialization is defined in [canonical-result.md](canonical-result.md).

## Deterministic bounded selection

Start with the complete redacted logical result and render both representations. If both fit
their configured byte limits, return it unchanged with `truncated: false`. Otherwise set
`truncated: true`, include the `truncated` warning in its specified position, and construct a
fitting retained result as follows. Byte sizes are measured using the exact renderer
above and canonical JSON for the complete structured object.

1. Retain the envelope, all non-truncation warnings, and the truncation warning. Retain `errorKind`,
   any received HTTP `status` and identified allowlisted `permission` for both `error` and
   `write-outcome-unknown` outcomes; `action` and
   `confirmed` for confirmed writes; any `effectiveFlags` and `deletionReadBack`; and
   `streamOutcome` when known. For a list retain its original `total`, an empty `items` array and
   `shown: 0`. Keep `data.text` as an empty string for logs and `data.composeContent` as an empty
   string for Compose when originally present. These are the mandatory skeleton.
2. Visit remaining redacted data in depth-first canonical object-key order and array order for
   `oldest`, or the reverse order for `newest`. A primitive field is one candidate; an empty object
   or array is one candidate; an array element is one indivisible candidate, including all of an
   object element's fields. Create missing parent containers when adding a candidate and remove
   parents with no retained children. Preserve original array order in the result. Existing skeleton
   fields are not visited again, except that list `items` and log and Compose strings are eligible
   to grow from empty.
3. Add each candidate while the resulting text and structured representations both fit. When
   considering a list item, update `shown` to the hypothetical retained-item count before
   measuring. At the first candidate that does not fit, if it is a string field rather than an array element,
   retain its longest fitting Unicode-scalar prefix for `oldest` or suffix for `newest`. Stop
   after this candidate even if space remains. Do not split array elements, numbers or booleans.
   Omit an unfit candidate when no nonempty substring fits. An empty log or Compose skeleton
   string remains empty in that case.
4. For a list set `shown` to the number of retained complete `items`. Keep `total` unchanged.
   Preserve the original ordering of all retained array elements and the configured direction
   for retained text. Redaction precedes this selection, so recognized values cannot be exposed
   by a truncation boundary.

If even the mandatory skeleton cannot fit, the configuration is invalid and startup must fail.
Implementations must calculate the bound for all enabled tool names and mandatory warning
combinations before accepting calls. Treat invalid UTF-8 or unpaired surrogate data as U+FFFD
before redaction and byte measurement. The schema and ordering rules must be verified with
boundary fixtures before the specification gates are closed.

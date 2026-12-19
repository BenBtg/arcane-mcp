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
Before accepting calls, check each enabled tool and each applicable outcome against every
applicable combination of these warnings, always including `truncated`. Read tools admit
`success` and `error`; non-destructive write tools also admit `confirmed-state-unknown` and
`write-outcome-unknown`; destructive tools additionally admit `still-visible`:

- `best-effort` is required for successful logs and Compose; `env-unparsed` is optional only for
  successful Compose; `version-mismatch` is optional only for successful `version_get`.
- `project-managed` and `ownership-unknown` are mutually exclusive optional warnings only for
  `container_delete`. `state-unknown`, `still-visible`, and `write-outcome-unknown` are each
  required exactly for their corresponding outcome and otherwise absent.
- `audit-failure` is optional for error outcomes and write outcomes; a successful read instead
  becomes an audit error when a sink fails. No other warning combination is applicable.

Check all possible mandatory skeleton fields that can be present in each such outcome, retaining
only combinations permitted by the result contract and schema. `status` can be represented by any three-digit HTTP status;
for a list, check `total` as null and the maximum nonnegative safe integer. Check both flag values
and all permitted fixed enum values. Check every allowlisted permission, or equivalently the one
whose canonical JSON encoding is longest. Tool and action names are fixed catalogue names.
Measure using the actual renderer for that tool and outcome and canonical structured JSON; the
maximum must fit the applicable configured representation limit. An implementation may compute
the same maximum analytically instead of enumerating these finite possibilities.
For example, with only `container_logs` enabled and the pinned permission maps, the maximum is
219 bytes in each representation: an `invalid-response` error with a three-digit status, the
longest allowlisted permission, and `audit-failure` plus `truncated`. Thus 218 fails startup and
219 passes for `MCP_LOG_OUTPUT_BYTES` in that configuration; fixtures cover both.
With only `project_deploy`, `project_destroy` or `container_delete` enabled, the corresponding
maximum for `MCP_TOOL_OUTPUT_BYTES` is 307, 364 or 408 bytes respectively; paired fixtures
exercise each exact boundary. These examples include the applicable outcome and warning
combinations rather than assuming a read-tool skeleton covers writes.

Treat invalid UTF-8 or unpaired surrogate data as U+FFFD before redaction and byte measurement.
The schema and ordering rules must be verified with boundary fixtures before the specification
gates are closed.

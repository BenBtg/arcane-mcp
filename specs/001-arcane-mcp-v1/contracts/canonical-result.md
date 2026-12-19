# Canonical tool results (draft)

Each tool call returns human-readable MCP text and a machine-readable MCP `structuredContent`
object. Both represent the same redacted, bounded logical result. This shared representation is
required so variants can be compared without guessing field/value associations from prose.
The MCP response's `isError` remains the protocol-level error indicator.

## Envelope

The `structuredContent` object has exactly these required keys:

```json
{
  "contractVersion": "1",
  "tool": "container_get",
  "outcome": "success",
  "data": {"id": "container-1", "name": "web", "image": "example", "state": {"status": "running", "running": true}},
  "warnings": [],
  "truncated": false
}
```

The structural schema and per-tool data allowlists are in
[canonical-result.schema.json](canonical-result.schema.json); semantic checks still follow this
contract.

`tool` is the unprefixed catalogue name. `outcome` is one of `success`, `error`,
`confirmed-state-unknown`, `still-visible`, or `write-outcome-unknown`. `data` is an object using
the tool-specific fields below. `warnings` is an array of unique codes, ordered as they appear
below; `truncated` is a boolean. Unknown properties are not added to this envelope. Optional data
fields that Arcane did not provide are omitted, not fabricated; explicit null is used only where
this contract permits it. Human text uses the exact renderer in
[human-rendering.md](human-rendering.md) and communicates the same retained outcome, data and warnings.

| Warning code | Meaning |
|---|---|
| `best-effort` | Unstructured logs or Compose are best-effort redacted; unknown or transformed secrets may remain. |
| `env-unparsed` | An `.env` field could not be parsed; its entire content was suppressed. |
| `version-mismatch` | A connected version differs from the pin. |
| `project-managed` | The container preflight established project ownership. |
| `ownership-unknown` | The container preflight did not establish ownership. |
| `state-unknown` | A confirmed write's read-back failed. |
| `still-visible` | A confirmed delete's verification still found the resource. |
| `write-outcome-unknown` | A sent mutation lost its response or had an unusable non-stream 2xx acknowledgement, or a deploy stream ended, timed out or exceeded the line cap before a terminal result. |
| `audit-failure` | An audit sink could not be written; any confirmed write remains confirmed. |
| `truncated` | Data was shortened or omitted to fit the configured limit. |

`warnings` contains `truncated` exactly when `truncated` is true. A successful result containing
log or Compose data always includes `best-effort`, even if that content is empty or truncated.
No untrusted error, progress, process command, activity message, event title or update error text
becomes a warning or other field.

## Shared shape and bounds

List `data` has `items`, `shown`, and `total`. `items` is an array in upstream order; `shown` is
the number of fully visible items and equals its length. `total` is an integer when available and
otherwise null, including Arcane's unavailable `-1` sentinel. List item fields are those named in
the read mapping below; each item is an object. Never synthesize a total from the page length.

Redact all data before selecting lines, truncating, or rendering either representation. Apply the
same sanitized logical data to both outputs. If a string is shortened, both outputs contain the
same retained substring; if an item or field is omitted, neither presents it as available. List
truncation removes whole items from the configured end and updates `shown`; it does not count
partial items. Truncated scalar string values must remain valid Unicode and disclosure is
mandatory. Retain the newest or oldest log text as configured; for other data use the configured
tool truncation direction. Never expose a partial recognized secret at a boundary.

The configured byte limit applies separately to the concatenated MCP text content and to the
UTF-8 encoding of the compact canonical JSON serialization of `structuredContent`. Canonical
serialization sorts object keys lexicographically by Unicode code point, uses no insignificant
whitespace, preserves non-ASCII scalar values, and does not escape `/`. Escape `"` and `\` with
backslashes, use `\b`, `\f`, `\n`, `\r`, and `\t` for those controls, and encode other U+0000
through U+001F controls as lowercase `\u00xx`. Integers use ordinary base-10 notation without
leading zeros, exponent notation, or a negative zero; only JSON safe integers are allowed.
If an upstream value needed for a canonical numeric field is fractional or outside that range,
do not round, saturate or silently omit it. Handle it as an `invalid-response`; for a read-back
after a confirmed write, preserve the confirmed write under the state-unknown rule.
Select or shorten the shared data until **both** representations fit; do not
give the structured representation extra untruncated data. Warnings and the nonempty first-line
result marker survive in text; `contractVersion`, `tool`, `outcome`, `warnings` and `truncated`
survive in structured content. For a list, retain its empty `items`, `shown` and `total` metadata
even when no item fits. Reject configuration too small for the applicable mandatory envelope and
warnings instead of returning an invalid or success-shaped fallback.

## Read data

Fields have the same JSON types and spellings as the pinned API unless this table specifies
otherwise. Treat an absent or null optional upstream field as unavailable and omit it; only list
`total` explicitly uses null for an unavailable value. For a list, the listed fields are per item.
Nested data is restricted to the listed fields; it must not include arbitrary upstream object
properties.

For `container_processes`, `processCount` is the number of returned process rows, not an inferred
system-wide total. Read PID and PPID only from columns whose title is exactly `PID` or `PPID`;
if a title is absent or duplicated, omit that field for all rows. Parse a cell only when it is a
nonempty ASCII decimal string representing a JSON safe integer, permitting leading zeros; otherwise
omit that field for that row. Preserve row order, but omit a row from `processes` if neither
numeric field is available. Never expose the cell text or other columns. For `activity_get`,
`messageCount` is the number of messages in the returned response, not an inferred total.

| Tool | Canonical `data` fields |
|---|---|
| `environment_list` | List items: `id`, `name`, `status`. |
| `environment_get` | `id`, `name`, `status`, `apiUrl`. Sanitize URL userinfo, query and fragment as in [redaction.md](redaction.md). |
| `version_get` | `serverVersion`, `environmentVersion`, `pinnedVersion`; include `version-mismatch` when applicable. |
| `container_list` | List items: `id`, `names`, `image`, `state`, `status`. |
| `container_get` | `id`, `name`, `image`, `state` containing `status` and `running`. |
| `container_counts` | `totalContainers`, `runningContainers`, `stoppedContainers`, `unhealthyContainers`, `updatesAvailable`. |
| `container_processes` | `processCount` and `processes`, each process containing available numeric `pid` and `ppid`; no other process text. |
| `container_logs` | `text`: selected and sanitized log text. |
| `project_list` | List items: `id`, `name`, `status`, `runningCount`, `serviceCount`. |
| `project_get` | `id`, `name`, `status`, `runningCount`, `serviceCount`. |
| `project_compose` | `composeContent` and, when `.env` parsing succeeds, `envKeys`: an array of variable names in source order, subject to known-secret masking. No `.env` values or comments are returned; on parsing failure omit `envKeys` and include `env-unparsed`. |
| `project_runtime` | `id`, `name`, `status`, `runningCount`, `serviceCount`, `runtimeServices`; each service contains `name`, `image`, `status`. |
| `project_counts` | `totalProjects`, `runningProjects`, `stoppedProjects`, `archivedProjects`, `updatesAvailable`. |
| `project_updates` | `id`, `name`, `updateInfo`; when present, `updateInfo` contains available `status`, `imageCount`, `checkedImageCount`, `imagesWithUpdates`, `imagesNotPulled`, `errorCount`, `hasUpdate`. Omit `updateInfo` when unavailable. |
| `image_list` | List items: `id`, `repo`, `tag`, `size`, `inUse`. |
| `image_get` | `id`, `repoTags`, `size`, `os`, `architecture`. |
| `image_update_summary` | `totalImages`, `imagesWithUpdates`, `digestUpdates`, `errorsCount`. |
| `volume_list` | List items: `id`, `name`, `driver`, `size`, `inUse`. |
| `volume_get` | `id`, `name`, `driver`, `mountpoint`, `size`, `inUse`. |
| `volume_usage` | `inUse`, `containers`. |
| `network_list` | List items: `id`, `name`, `driver`, `scope`, `inUse`. |
| `network_get` | `id`, `name`, `driver`, `scope`, `containersList`; attached container items contain available `id`, `name`, `endpointId`, `ipv4Address`, `ipv6Address`, `macAddress`. |
| `system_docker_info` | `ServerVersion`, `OperatingSystem`, `Architecture`, `NCPU`, `MemTotal`. |
| `system_disk_usage` | `unusedImagesBytes`, `buildCacheBytes`, `unusedVolumesBytes`, `stoppedContainersBytes`. |
| `activity_list` | List items: `id`, `type`, `status`, `startedAt`. |
| `activity_get` | `id`, `type`, `status`, `startedAt`, `messageCount`. |
| `event_list` | List items: `id`, `type`, `severity`, `timestamp`. |
| `vulnerability_summary` | `totalImages`, `scannedImages`, `actionableCount`, `summary` containing the available severity counts. |

## Write and error data

For each confirmed write, the full redacted `data` contains `resourceId`, `action` (the unprefixed
tool name), `confirmed: true`, and `activityId` when supplied. Creation also contains `name`;
resource ID, name and activity ID may be shortened or omitted only with truncation disclosure.
Deletion contains `effectiveFlags` with both
documented booleans and `deletionReadBack` (`not-found`, `still-visible` or `unknown`). Available
post-write state is `observedState`: container state contains `status` and `running`; project
state contains `status`, `runningCount`, and `serviceCount` when available. A confirmed write with
failed read-back has outcome `confirmed-state-unknown` and warning `state-unknown`; a confirmed
delete still visible has outcome `still-visible` and warning `still-visible`. Both use
`isError: false`. A post-delete 404 uses `success`, not an error.

For deploy, redeploy and pull, `data` also contains `streamOutcome` (`success`, `failed`, or
`unknown`), `activityId` when available, and `progressEvents` when enabled. An incomplete stream
has outcome `write-outcome-unknown`, warning `write-outcome-unknown`, and `isError: true`; it is not
a confirmed write. A terminal stream error uses `error` and `isError: true`. No raw progress or
error strings are included. Both terminal stream errors and incomplete streams use
`errorKind: stream`; a non-GET transport failure before a stream response is received instead
uses `errorKind: transport`.

For validation, refusal, transport, invalid-response and HTTP errors, use outcome `error` and
`isError: true`. `data` contains `errorKind`, one of `validation`, `disabled`, `transport`,
`invalid-response`, `http`, `stream`, `audit`, or `environment`. Add integer `status` only when an HTTP status was
received, and add `permission` only when the pinned allowlist identifies it. Do not copy upstream
text, input values or exceptions into error data. The human text uses a fixed safe summary.
Use `environment` when successful discovery cannot produce one unambiguous ID; a failed discovery
request uses its underlying HTTP, transport or invalid-response error kind.
Exceptions are a sent non-GET request whose response was lost or timed out, or whose 2xx
non-stream acknowledgement was unusable or schema-invalid. Use outcome `write-outcome-unknown`, the
corresponding warning and `isError: true`; use `errorKind: transport` for a lost response and
`invalid-response` for an unusable acknowledgement.
Never present that uncertain outcome as a confirmed failure or suggest a retry.

## Open work

The envelope and mapping above must be reconciled with exact per-tool field availability,
validation schemas, deterministic fixture assertions and bounded-serialization cases before
T067 or T068 can be closed. This draft does not claim that existing variants implement it.

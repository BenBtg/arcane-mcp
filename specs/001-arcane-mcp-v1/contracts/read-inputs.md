# Read tool inputs (draft)

This contract covers non-list read-tool inputs. List inputs are in
[list-inputs.md](list-inputs.md). Response shapes, complete validation and error details remain
open under T067.

## Environment selection

Environment-scoped tools accept an optional `environment` string. Select an explicitly supplied
value first, otherwise `ARCANE_DEFAULT_ENVIRONMENT` if set, otherwise the only accessible
environment. An explicit or configured value matches an environment ID first, then an exact
case-sensitive name. A duplicate name is ambiguous and requires an ID. If there are no
environments, multiple environments without a selection, or no match, report an error rather
than choosing arbitrarily. `environment_list` is global and has no environment selector.

Resolve a name to its ID before using it as a path segment. Validate and encode every resulting
path segment; reject traversal, separators, encoded separators and malformed IDs before sending
the operation request. A selector, resource ID or project/container name must contain at least
one character outside Unicode 15.1's `White_Space` set. A path segment must not contain `/`, `\`,
C0/C1 control characters, or be exactly `.` or `..`. Also reject any segment that acquires one of
those forbidden forms after repeatedly decoding valid `%HH` byte escapes until no further escape
changes it. Interpret decoded bytes as UTF-8 and reject invalid UTF-8. Do not decode the accepted
input when forwarding: percent-encode it once as a path segment. Bare or malformed percent
sequences are treated as literal characters and encoded.

## Non-list inputs

Every tool below accepts the common `environment` selector. Required resource identifiers are
nonempty strings and are mapped to the same-named Arcane path parameter. Optional query inputs
are omitted from the Arcane request when omitted by the caller.

| Tool | Required input | Optional inputs besides `environment` |
|---|---|---|
| `environment_get` | none | none |
| `version_get` | none | none; omit the optional `getVersion.current` query and compare the returned version with the pin |
| `container_get` | `containerId` | none |
| `container_counts` | none | `includeInternal`, `includeHidden` (booleans; Arcane defaults each to false) |
| `container_processes` | `containerId` | none |
| `container_logs` | `containerId` | `lines` (integer, default `ARCANE_LOG_DEFAULT_LINES`, maximum `ARCANE_LOG_MAX_LINES`) |
| `project_get` | `projectId` | none |
| `project_compose` | `projectId` | none |
| `project_runtime` | `projectId` | none |
| `project_counts` | none | none |
| `project_updates` | `projectId` | none |
| `image_get` | `imageId` | none |
| `image_update_summary` | none | none |
| `volume_get` | `volumeName` | none |
| `volume_usage` | `volumeName` | none |
| `network_get` | `networkId` | `sort`, `order` (strings; Arcane defaults `name`, `asc`) |
| `system_docker_info` | none | none |
| `system_disk_usage` | none | none |
| `activity_get` | `activityId` | `limit` (integer; Arcane defaults to 500) |
| `vulnerability_summary` | none | none |

`container_logs` rejects a `lines` value below one or above the configured maximum, without
requesting logs. The download operation has no `lines` query parameter; selection is performed
by the server. Other numeric bounds are in [behavior.md](behavior.md); exact error text is not
prescribed. For `version_get`, request the server version first and, if it succeeds, the selected
environment version; fail without the second request if the first fails.

## Planned contract checks

- Check explicit selector precedence, configured selector, single-environment fallback, duplicate
  names, ID/name collisions, case mismatch and an empty environment list.
- For each row, check missing, valid and unsafe required IDs; assert the selected environment ID
  and resource ID map to the correct pinned operation and encoded path.
- Check supplied optional query values, omitted values and Arcane defaults independently. For logs,
  exercise one line, the configured maximum, zero, a value above the maximum and a non-integer.
- Verify no unsafe input reaches the target operation. Environment discovery requests used for
  selection are distinct from the target operation.

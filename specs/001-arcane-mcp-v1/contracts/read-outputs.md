# Read tool outputs (draft)

The following is the minimum useful information for each read-tool response. Field names refer
to Arcane v3.4.0 response models, not to an internal data structure. Text wording and layout may
differ between variants; the information must agree. Common formatting, secret redaction, warnings
and configurable output limits are specified in [tools.md](tools.md) and [config.md](config.md).
An absent optional field is omitted or shown as `unknown` in human text; the canonical structured
result omits it as specified in [canonical-result.md](canonical-result.md). An available field may
be omitted only when the result discloses truncation. Never invent absent counts or state.

Lists report the number of items shown and the total when available, subject to the same
truncation disclosure. For each item actually shown, report the fields below when available.
`activity_list` treats Arcane's unavailable total sentinel as unknown, not a count.

| Tool | Minimum result information |
|---|---|
| `environment_list` | Each environment's `id`, `name` and `status`. |
| `environment_get` | Environment `id`, `name`, `status` and `apiUrl`, with credentials redacted from URLs. |
| `version_get` | Arcane server and selected environment versions, the pinned version and a warning when a connected version differs. |
| `container_list` | Each container's `id`, `names`, `image`, `state` and `status`. |
| `container_get` | Container `id`, `name`, `image` and `state`; redact secret-bearing configuration. |
| `container_counts` | `totalContainers`, `runningContainers`, `stoppedContainers`, `unhealthyContainers` and `updatesAvailable`. |
| `container_processes` | Process count and available numeric PID and PPID values. Never return process command lines or other arbitrary process text. |
| `container_logs` | Selected log text with the mandatory best-effort warning and truncation disclosure when applicable. |
| `project_list` | Each project's `id`, `name`, `status`, `runningCount` and `serviceCount`. |
| `project_get` | Project `id`, `name`, `status`, `runningCount` and `serviceCount`; do not expose `.env` field values. |
| `project_compose` | `composeContent` after best-effort redaction, `.env` variable names when safely parsed, and the mandatory warning; never return `.env` values or comments. |
| `project_runtime` | Project `id`, `name`, `status`, running and service counts, and each runtime service's `name`, `image` and `status`. |
| `project_counts` | `totalProjects`, `runningProjects`, `stoppedProjects`, `archivedProjects` and `updatesAvailable`. |
| `project_updates` | Project identity and available `updateInfo` status, image counts, error count and `hasUpdate`; distinguish no update information from a confirmed absence of updates. Do not return `errorMessage`. |
| `image_list` | Each image's `id`, `repo`, `tag`, `size` and `inUse`. |
| `image_get` | Image `id`, `repoTags`, `size`, `os` and `architecture`. |
| `image_update_summary` | `totalImages`, `imagesWithUpdates`, `digestUpdates` and `errorsCount`. |
| `volume_list` | Each volume's `id`, `name`, `driver`, `size` and `inUse`. |
| `volume_get` | Volume `id`, `name`, `driver`, `mountpoint`, `size` and `inUse`. |
| `volume_usage` | `inUse` and the associated `containers`. |
| `network_list` | Each network's `id`, `name`, `driver`, `scope` and `inUse`. |
| `network_get` | Network `id`, `name`, `driver`, `scope` and attached `containersList`. |
| `system_docker_info` | Docker `ServerVersion`, `OperatingSystem`, `Architecture`, `NCPU` and `MemTotal`. |
| `system_disk_usage` | `unusedImagesBytes`, `buildCacheBytes`, `unusedVolumesBytes` and `stoppedContainersBytes`. |
| `activity_list` | Each activity's `id`, `type`, `status` and `startedAt`. |
| `activity_get` | Activity `id`, `type`, `status`, `startedAt` and message count; never return arbitrary message text. |
| `event_list` | Each event's `id`, `type`, `severity` and `timestamp`; never return arbitrary event titles or descriptions. |
| `vulnerability_summary` | `totalImages`, `scannedImages`, `actionableCount` and available severity `summary`. |

## Remaining contract work

Complete value formatting, stream and multiline representation, truncation details, and exact
behavior for malformed or partially failed Arcane responses. Define deterministic fixtures and
expected results for each tool before marking T067 or T068 complete. These minimum fields do not
permit secret-bearing values to bypass the redaction requirements.

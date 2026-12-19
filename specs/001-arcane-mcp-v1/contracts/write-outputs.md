# Write tool outputs (draft)

The following is the minimum useful information for each write-tool response. Human-readable
wording may differ between variants, but the result must accurately distinguish what Arcane
confirmed from what a subsequent read observed. Common redaction, audit and configurable output
limits apply. Never echo secret-bearing request content into a result or diagnostic record.

| Tool | Minimum result information after a confirmed write |
|---|---|
| `project_create` | Created project ID and name; report the read-back status when available. |
| `project_update` | Project ID and update confirmation; report the read-back status when available. |
| `project_deploy`, `project_redeploy`, `project_pull` | Action, project ID, stream outcome, available activity ID and bounded redacted progress; after stream success report available running and service counts from read-back. |
| `project_down`, `project_restart` | Action and project ID; report available runtime state from read-back. |
| `project_destroy` | Project ID, the effective `removeFiles` and `removeVolumes` flags, confirmation and deletion verification result. |
| `container_start`, `container_stop`, `container_restart`, `container_redeploy` | Action and container ID; report the observed read-back state when available. |
| `container_create` | Created container ID and name; report the observed read-back state when available. |
| `container_delete` | Container ID, effective `force` and `volumes` flags, ownership warning when applicable, confirmation and deletion verification result. |

Streamed deploy actions succeed only on a terminal `done` event. A terminal `error` is a failure.
EOF or timeout without either is an unknown outcome, not a confirmed write; include an activity
ID if one was received. A successful write followed by a failed read-back reports the confirmed
write and warns that the resulting state is unknown. A post-delete 404 reports that Arcane no longer
finds the ID in the selected environment; a successful post-delete read reports that the resource
is still visible. Do not equate any of these cases.

Write outputs reflect observed state rather than assuming a requested state was achieved.
Progress and Arcane error details are redacted before being returned or logged. A truncated result
must preserve mandatory warnings and disclose truncation within the configured byte limit.

## Remaining contract work

Specify the exact MCP error/result shape for unknown outcomes and confirmed writes whose read-back
is unavailable or still visible; define deterministic fixtures and expected results for every
write. Confirm progress summarization and stream parsing edge cases against the pinned source.

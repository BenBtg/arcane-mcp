# Write tool outputs (draft)

The following is the minimum useful information for each write-tool response. Text wording and
layout follow [human-rendering.md](human-rendering.md); the result must distinguish what Arcane
confirmed from what a subsequent read observed. Common redaction, audit and configurable output
limits apply. Never echo secret-bearing request content into a result or diagnostic record.

| Tool | Minimum result information after a confirmed write |
|---|---|
| `project_create` | Created project ID and name; report the read-back status when available. |
| `project_update` | Project ID and update confirmation; report the read-back status when available. |
| `project_deploy`, `project_redeploy`, `project_pull` | Action, project ID, stream outcome, available activity ID and, when enabled, a progress-event count; after stream success report available running and service counts from read-back. |
| `project_down`, `project_restart` | Action and project ID; report available runtime state from read-back. |
| `project_destroy` | Project ID, the effective `removeFiles` and `removeVolumes` flags, confirmation and deletion verification result. |
| `container_start`, `container_stop`, `container_restart`, `container_redeploy` | Action and container ID; report the observed read-back state when available. |
| `container_create` | Created container ID and name; report the observed read-back state when available. |
| `container_delete` | Container ID, effective `force` and `volumes` flags, ownership warning when applicable, confirmation and deletion verification result. |

Read each newline-delimited stream until the first terminal event. A JSON `done: true` event
confirms success; a nonempty string `error` confirms failure. If both appear in one event, error
takes precedence. Nonterminal lines can be plain text or JSON: count them but never return or log
their arbitrary content. Exclude activity-start and terminal events from the count. If a line
exceeds `ARCANE_STREAM_LINE_MAX_BYTES`, stop reading and report unknown outcome. Count bytes after
HTTP content decoding and before UTF-8 decoding, excluding the LF delimiter but including a
preceding CR. Process a final nonempty unterminated line at EOF. Never report
success solely from HTTP 200. EOF or timeout without a terminal event is an unknown outcome, not
a confirmed write; include the first received activity ID if available. Ignore lines after the
first terminal event.

When `ARCANE_DEPLOY_PROGRESS_ENABLED` is true, report the count of nonterminal progress events;
otherwise omit the count. A successful write followed by a failed read-back reports the confirmed
write and warns that the resulting state is unknown. A post-delete 404 reports that Arcane no longer
finds the ID in the selected environment; a successful post-delete read reports that the resource
is still visible. Do not equate any of these cases.

Write outputs reflect observed state rather than assuming a requested state was achieved.
Arbitrary progress and Arcane error text are never returned or logged. A truncated result must
preserve mandatory warnings and disclose truncation within the configured byte limit.

For an unknown stream outcome, set MCP `isError: true` and state that the write outcome is unknown;
do not suggest that the write is safe to repeat. For a confirmed write followed by a failed read-back
or a post-delete read showing the resource still visible, set `isError: false` and include the
appropriate warning. The response must not claim that the resulting state is confirmed. This
distinguishes a confirmed action from a failed action while preventing a missing read from being
mistaken for a reason to repeat the write.
An unusable or schema-invalid non-stream 2xx acknowledgement of a sent write also yields an unknown write
outcome, not a confirmed failure. Do not retry the write or make a speculative read-back.

Define deterministic fixtures and expected results for every write under T068.

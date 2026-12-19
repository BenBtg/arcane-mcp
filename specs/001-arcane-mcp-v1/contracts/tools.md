# Contract: Tool Catalogue (v1)

**Draft:** this catalogue does not yet specify complete per-tool input, output and error contracts.
Specification gate T067 in [tasks.md](../tasks.md) remains open; do not use this catalogue alone
as an implementation-ready contract. Inputs are specified separately in
[list-inputs.md](list-inputs.md), [read-inputs.md](read-inputs.md) and
[write-inputs.md](write-inputs.md); [tool-inputs.md](tool-inputs.md) defines their shared input
schema templates. Minimum result information is in
[read-outputs.md](read-outputs.md) and [write-outputs.md](write-outputs.md). The machine-readable
result is defined in [canonical-result.md](canonical-result.md); redaction rules are in
[redaction.md](redaction.md).

The shared catalogue for every tool. `operationId`s are from the vendored Arcane v3.4.0 spec;
permissions are from Arcane's route registrations at tag v3.4.0 (`spec/arcane-permissions.v3.4.0.json`).
All environment-scoped tools take `environment` (ID or name; optional when only one exists).
Each implementation's automated checks fail if any row disagrees with the spec.
Write-tool operation and permission entries include the read-back and preflight operations described
in [write-inputs.md](write-inputs.md). Environment selection may require `listEnvironments`;
verify the full grant list against the pinned source before declaring T067 complete.

Names carry **no `arcane_` prefix**. Behind the Cloudflare portal (server ID `arcane`) they appear as
`arcane_project_deploy`; in Claude the full name is e.g. `mcp__Arcane_MCP__arcane_project_deploy`
(38 chars). See research R10 for the limits and the length test.

Classes: **R** read-only · **W** write (reversible) · **D** destructive (separate enable).
Presets: `read-only` = R · `operator` = R + W · `full` = R + W + D.
For discovery, every R tool publishes `readOnlyHint: true`, `destructiveHint: false`,
`idempotentHint: true` and `openWorldHint: false`. W tools publish all four as false. D tools
publish `readOnlyHint: false`, `destructiveHint: true`, `idempotentHint: false` and
`openWorldHint: false`. An idempotent hint of false is conservative; it does not assert that every
repetition has a different effect.

## Read tools (28) — group in brackets

| Tool | operationId(s) | Arcane permission(s) |
|---|---|---|
| `environment_list` [environments] | `listEnvironments` | (authenticated; lists environments the key can see) |
| `environment_get` [environments] | `getEnvironment` | `environments:read` |
| `version_get` [system] | `getVersion`, `getEnvironmentVersion` | `environments:read` |
| `container_list` [containers] | `list-containers` | `containers:list` |
| `container_get` [containers] | `get-container` | `containers:read` |
| `container_counts` [containers] | `container-status-counts` | `containers:list` |
| `container_processes` [containers] | `get-container-processes` | `containers:read` |
| `container_logs` [containers] | `download-container-logs` (last N lines kept client-side) | `containers:logs` |
| `project_list` [projects] | `list-projects` | `projects:list` |
| `project_get` [projects] | `get-project` | `projects:read` |
| `project_compose` [projects] | `get-project-compose` (`.env` values always redacted) | `projects:read` |
| `project_runtime` [projects] | `get-project-runtime` | `projects:read` |
| `project_counts` [projects] | `get-project-status-counts` | `projects:list` |
| `project_updates` [projects] | `get-project-updates` | `projects:read` |
| `image_list` [images] | `list-images` | `images:list` |
| `image_get` [images] | `get-image` | `images:read` |
| `image_update_summary` [images] | `get-update-summary` | `image-updates:list` |
| `volume_list` [volumes] | `list-volumes` | `volumes:list` |
| `volume_get` [volumes] | `get-volume` | `volumes:read` |
| `volume_usage` [volumes] | `get-volume-usage` | `volumes:read` |
| `network_list` [networks] | `list-networks` | `networks:list` |
| `network_get` [networks] | `get-network` | `networks:read` |
| `system_docker_info` [system] | `get-docker-info` | `system:read` |
| `system_disk_usage` [system] | `df` | `system:read` |
| `activity_list` [activities] | `list-activities` | `activities:list` |
| `activity_get` [activities] | `get-activity` | `activities:read` |
| `event_list` [activities] | `listRecentEnvironmentEvents` | `events:list` |
| `vulnerability_summary` [vulnerabilities] | `get-environment-vulnerability-summary` | `vulnerabilities:list` |

## Write tools (12, class W)

| Tool | operationId(s) | Arcane permission(s) | Notes |
|---|---|---|---|
| `project_create` [projects-write] | `create-project`, `get-project` | `projects:create`, `projects:read` | multipart: `project` + `manifest` (`{"fileChanges":[]}`) JSON parts; reads back with `get-project` |
| `project_update` [projects-write] | `get-project-compose`, `update-project`, `get-project` | `projects:read`, `projects:update` | sends `expectedComposeHash` |
| `project_deploy` [projects-write] | `deploy-project` (`action=up`), `get-project-runtime` | `projects:deploy`, `projects:read` | stream read to `done`/`error`; options: `forceRecreate`, `removeOrphans`, `pullPolicy` |
| `project_redeploy` [projects-write] | `deploy-project` (`action=redeploy`), `get-project-runtime` | `projects:deploy`, `projects:read` | pull + down + up |
| `project_pull` [projects-write] | `deploy-project` (`action=pull`), `get-project-runtime` | `projects:deploy`, `projects:read` | |
| `project_down` [projects-write] | `project-action` (`action=down`), `get-project-runtime` | `projects:down`, `projects:read` | containers removed, project kept |
| `project_restart` [projects-write] | `project-action` (`action=restart`, `services[]`), `get-project-runtime` | `projects:restart`, `projects:read` | |
| `container_start` [containers-write] | `container-action` (`action=start`), `get-container` | `containers:start`, `containers:read` | reads back state |
| `container_stop` [containers-write] | `container-action` (`action=stop`), `get-container` | `containers:stop`, `containers:read` | reads back state |
| `container_restart` [containers-write] | `container-action` (`action=restart`), `get-container` | `containers:restart`, `containers:read` | reads back state |
| `container_redeploy` [containers-write] | `redeploy-container`, `get-container` | `containers:redeploy`, `containers:read` | |
| `container_create` [containers-write] | `create-container`, `get-container` | `containers:create`, `containers:read` | name, image, ports, env, restart policy, labels |

## Destructive tools (2, class D)

| Tool | operationId(s) | Arcane permission(s) | Notes |
|---|---|---|---|
| `project_destroy` [projects-destroy] | `destroy-project`, `get-project` | `projects:delete`, `projects:read` | always sends `removeFiles` and `removeVolumes` explicitly (default both `false`; Arcane's own default for `removeFiles` is `true`) |
| `container_delete` [containers-destroy] | `get-container`, `delete-container` | `containers:read`, `containers:delete` | `force`, `volumes` default `false`; checks ownership before deleting and warns if the container belongs to a project |

## Output contract (all tools)

- Plain text uses the deterministic first-line outcome and layout in
  [human-rendering.md](human-rendering.md), alongside the canonical structured result.
- Container logs and Compose content use best-effort redaction and warn that unknown secrets may
  remain; Arcane's own logs are not modified.
- Lists report the number shown and the total when Arcane provides it; do not invent unavailable
  totals or pagination parameters.
- Absent optional fields render as `unknown` or are omitted.
- Arcane HTTP failures return `isError: true` with the HTTP status and a safe fixed summary;
  upstream freeform title, detail and field-error text are not returned or logged. A matched
  permission is shown only if it is in the pinned allowlist. Client-side, transport and non-JSON
  failures use safe summaries; report an HTTP status when one was received, and never invent one.
- Write tools report the available activity ID in the canonical result.
- A confirmed write followed by failed read-back reports the confirmed write and warns that the
  resulting state is unknown; the write is not retried solely because read-back failed.

## Configurable output limits

The tool returns recent lines from Arcane's log download. The default line count is 200 and the
default maximum is 2,000, both configurable. Each tool result's MCP text and canonical structured
representation is limited separately after redaction to a configurable number of UTF-8 bytes;
the default is 262,144 bytes for log results and 262,144 bytes for other results. Protocol framing
is excluded. The configurable upper bound for both limits defaults to 1,048,576 bytes. See
[canonical-result.md](canonical-result.md) and [config.md](config.md) for measurement and validation.

A truncated response states that it was truncated. Log responses warn that unknown secrets may
remain; the default is to retain the newest selected log text when the byte limit is exceeded, but
the operator may instead select the oldest. Other results default to retaining the beginning,
but may be configured to retain the end. Reserve space for the first-line result and mandatory
notices before truncating content. Do not split UTF-8 characters. The underlying log
download has no tail or offset parameter, so truncation does not imply a way to fetch an earlier
portion. A separate configurable download cap rejects oversized encoded or decoded log bodies
instead of returning an incomplete tail. Exact input schema and remaining truncation edge cases remain part of T067.

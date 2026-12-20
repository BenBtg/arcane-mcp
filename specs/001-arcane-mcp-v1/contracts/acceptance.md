# Shared acceptance scenarios

These scenarios define the intended black-box coverage for each independent variant. The
machine-readable fixtures are specification artifacts. The shared harness that executes them is
implemented (T072, remaining gaps in T073); fixture results are not evidence that any
implementation conforms until that variant is run.

## Common test arrangement

- Run each variant at a recorded revision, with the same configuration, pinned Arcane v3.4.0
  contract, permissions, synthetic credentials, mock responses and call sequence.
- Capture MCP discovery, tool calls and responses, Arcane HTTP requests, and server diagnostics
  and audit records separately. Stdio stdout is a protocol stream, not a diagnostic channel.
- For each catalogue entry, verify its published input schema, annotations, enabled/disabled
  behavior, request method, path, query and body against its completed tool contract and the
  pinned API. Check authentication without exposing synthetic credential values in test reports.
- For read tools, check the minimum result information in [read-outputs.md](read-outputs.md),
  subject to redaction and disclosed truncation.
- For write tools, check the minimum result information in [write-outputs.md](write-outputs.md),
  distinguishing confirmed writes from state read-back.
- Assert the canonical machine-readable result in [canonical-result.md](canonical-result.md),
  including exact agreement with [human-rendering.md](human-rendering.md), redaction and
  configured limits.
- Compare all specified outcome fields and required information. Normalize only nondeterministic
  run-generated timestamps, durations and identifiers in audit or harness metadata; preserve their
  relationships across related requests and records. Fixture-supplied values, including timestamps
  and IDs, are compared exactly. Exact strings and formats required by a contract are compared
  exactly.
- Record pass, fail or not run for every scenario, with the variant revision, configuration,
  fixture version, transport and reason for any omission. A missing scenario is not a pass.
  Live tests are separate, opt-in and limited to disposable resources.

## Cross-cutting scenarios

| Case | Setup and stimulus | Expected observation |
|---|---|---|
| Discovery | Start each preset and apply allow/deny overrides. | Read-only exposes the 28 read tools; operator excludes destructive tools; full exposes all 42; deny wins. Verify names, groups and annotations against the catalogue. |
| Naming and startup | Check connector, portal and prefixed-name limits at and above their boundaries; return matching, mismatched and unavailable startup versions. | Invalid name configuration fails safely. Version mismatch or unavailability emits only its fixed safe warning without preventing service. |
| Refusal | Call a disabled tool directly. | Call is refused and audited; no Arcane request is sent. |
| Environment | Use a single environment, an explicit or configured ID, an unambiguous name, multiple environments and duplicate names. | Resolution follows [read-inputs.md](read-inputs.md); ambiguity is reported instead of selecting arbitrarily. |
| Path safety | Submit traversal, separators, encoded separators and malformed IDs. | Invalid path inputs are rejected before the target Arcane operation; valid path segments are encoded. Environment discovery requests are distinct. |
| Pagination | Exercise list results with zero, one and multiple pages, nonzero offset where supported, configured bounds and absent optional fields. | Expose and forward native parameters as in [list-inputs.md](list-inputs.md); return shown/total information when available without inventing totals. |
| Output limits | Use default and non-default byte limits, upper bounds and truncation directions; test exact boundaries, UTF-8 text, required notices and invalid configurations. | Each text and canonical structured representation stays within its configured limit after redaction, reflects the same retained data and warnings, retains content from the selected direction and discloses truncation; invalid configurations fail startup. |
| Permissions | Return Arcane 401 and 403 problem responses, including a named missing permission. | Surface status and any exactly matched allowlisted permission, but no arbitrary upstream detail; no success is reported. |
| Other failures | Return a non-JSON error, malformed response, connection failure and timeout; use a self-signed Arcane TLS certificate with and without the insecure opt-in. | A failure is surfaced without exposing credentials. The opt-in emits a fixed warning. Non-GET requests are never retried automatically. |
| Write read-back | Confirm a write, then fail its state read-back. | Report the confirmed write with `isError: false` and a warning that resulting state is unknown; do not repeat the write. |
| Invalid write acknowledgement | Send a non-stream mutation and return malformed 2xx content or a `success: false` envelope. | Report an unknown write outcome; do not issue a speculative read-back, repeat the mutation or disclose upstream text. |
| Audit | Exercise success, failure, unknown outcome, refusal and configured-file open/append failures before and after writes. | Each tool call attempts one redacted primary record and optional file copy; failures follow [audit.md](audit.md), and confirmed writes are never misreported. Check the required fields without requiring a second record for retries. |
| Redaction | Run the recognized-form checks in [redaction.md](redaction.md) and every applicable case in the secret-leak matrix in [tasks.md](../tasks.md), using synthetic values. | Structured `.env` field values are suppressed; unstructured content has documented best-effort masking and a warning. Arcane's stored logs are unchanged. |
| Freeform suppression | Seed distinct synthetic markers in error details, progress lines, process command lines, activity messages, event titles and project update error messages. | No raw marker appears in tool responses, diagnostics or audit; safe status, counts and numeric process IDs remain available. |
| Protocol | Run discovery and calls over stdio and authenticated HTTP; try missing and invalid HTTP credentials. | MCP remains parseable; unauthorized HTTP requests are refused; diagnostics do not corrupt stdio stdout. |
| Origin and preflight | Exercise an empty and populated allow-list, exact and differing origins, null and combined values, absent Origin, valid and missing bearer credentials, and valid and invalid preflights. | Apply [config.md](config.md) before MCP dispatch. A valid preflight is unauthenticated and carries no protected data; a matching Origin does not authenticate a POST. Verify CORS headers and `Vary`, no reflection on rejection, and no target call or tool audit for preflight/rejection. |

## Tool-specific coverage

Each row covers every named tool separately, with at least one valid response and the applicable
cross-cutting cases. Operation identifiers, fixed actions and permissions come from
[tools.md](tools.md); assert the actual HTTP request against the pinned OpenAPI and source findings.

| Tools | Additional required scenarios |
|---|---|
| `environment_list`, `environment_get`, `version_get` | List and resolve environments; report the connected version and warn on a mismatch with the pin. |
| `container_list`, `container_get`, `container_counts`, `container_processes` | Return representative state, counts and process data, including empty and missing optional fields. |
| `container_logs` | Exercise default and non-default line counts, raw download and output byte limits, and newest/oldest truncation, including chunk and UTF-8 boundaries. Reject oversized downloads safely rather than returning a partial tail. Verify MCP text including notices stays within the configured limit after redaction; disclose truncation when it occurs and include the best-effort warning on successful log results. |
| `project_list`, `project_get`, `project_runtime`, `project_counts`, `project_updates` | Return representative project state, service counts and update information; exercise empty results. |
| `project_compose` | Return Compose content with its warning and redact every `.env` field value, including on error and diagnostic paths. |
| `image_list`, `image_get`, `image_update_summary` | Return representative image data and update counts, including empty results. |
| `volume_list`, `volume_get`, `volume_usage` | Return representative volume information and usage, including absent optional volume details. |
| `network_list`, `network_get` | Return representative network information and an empty result. |
| `system_docker_info`, `system_disk_usage` | Return representative Docker information and disk usage; reject malformed responses missing required values. |
| `activity_list`, `activity_get`, `event_list`, `vulnerability_summary` | Return representative activities, events and vulnerability counts, including empty results. |
| `project_create` | Assert the multipart `project` and `manifest` parts described in [write-inputs.md](write-inputs.md), optional `.env` handling and the specified read-back. |
| `project_update` | Read the current compose hash, submit it with the update, and surface a concurrent-update conflict without silently overwriting. |
| `project_deploy`, `project_redeploy`, `project_pull` | Assert each fixed action; test stream success, stream error, raw non-JSON progress, oversized line, premature EOF and timeout. Raw progress and error text never reach results or diagnostics. An incomplete stream without a terminal result is unknown with `isError: true`, not success. |
| `project_down`, `project_restart` | Assert the correct action; exercise restart with and without selected services and the specified read-back. |
| `project_destroy` | Assert both removal flags are explicitly sent and default to false. Exercise opt-in access and the post-delete 404, still-visible and unknown-state outcomes. |
| `container_start`, `container_stop`, `container_restart` | Assert each fixed action and the specified state read-back. |
| `container_redeploy`, `container_create` | Assert the operation and valid request body; exercise the specified state read-back and invalid input. |
| `container_delete` | Assert destructive opt-in and false defaults for force and volume removal; test ownership preflight, project-managed warning and post-delete 404, still-visible and unknown-state outcomes. |

## Example deterministic scenarios

These examples specify mock observations, not live system state. The machine-readable
[fixtures](fixtures/README.md) cover each tool and the shared edge and secret-leak matrix.
Every credential below is synthetic.

### Project runtime

With the selected environment resolved to ID `env-1`, call `project_runtime` with
`projectId=project-1`. The target request is
`GET /agents/env-1/projects/project-1/runtime`. Return HTTP 200 with:

```json
{
  "success": true,
  "data": {
    "id": "project-1",
    "name": "demo",
    "path": "/fixture/demo",
    "status": "running",
    "createdAt": "2026-01-01T00:00:00Z",
    "updatedAt": "2026-01-01T00:00:00Z",
    "tags": [],
    "composeHistoryLimit": 0,
    "runningCount": 1,
    "serviceCount": 1,
    "isArchived": false,
    "runtimeServices": [
      {"name": "web", "image": "nginx:alpine", "status": "running"}
    ]
  }
}
```

The MCP response is not an error and identifies `project-1`, `demo`, `running`, one running
service of one, and service `web` with its image and status. Its text follows the deterministic renderer.
Any environment-discovery requests are accounted for separately from the target request.

### Confirmed container start with failed read-back

With the operator preset and environment ID `env-1`, call `container_start` with
`containerId=container-1`. Return HTTP 200 to
`POST /agents/env-1/containers/container-1?action=start` with:

```json
{"success": true, "data": {"message": "started", "activityId": "activity-1"}}
```

Return HTTP 503 to each of the three default GET attempts to
`/agents/env-1/containers/container-1` with:

```json
{"title": "Service unavailable", "status": 503, "detail": "Synthetic read-back failure"}
```

The response has `isError: false`, identifies the confirmed start and `activity-1`, and warns
that resulting state is unknown. The mock sees exactly one start POST and three read-back GETs.
One redacted audit record is produced for the tool call; no credential value appears in the response
or audit.

## Fixture traceability

| Coverage | Fixture references |
|---|---|
| Every tool and security boundary | Each of the 42 `<tool>-success` baselines has `<tool>-disabled`, `<tool>-unknown-input` and `<tool>-first-request-unauthorized` edges. Each required input has a `<tool>-missing-required-<field>` edge. |
| Selection, schemas and paging | `environment-*`, `discovery-*`, `*-input-*`, the eight `*-empty-result` cases and `container-list-middle-page`. |
| Writes, streams and uncertainty | Each write has `*-readback-unavailable` and `*-write-timeout`; `stream-*`, `redeploy-stream-*` and `pull-stream-*` cover each stream action, and deletion cases cover not-found, still-visible and unknown. Malformed acknowledgements use `write-*-unknown` cases. |
| Recognized secrets and residual risk | `logs-mask-*`, `logs-recognizers-across-every-byte-boundary`, `logs-masking-before-truncation`, `dotenv-*`, `env-*`, `overlapping-env-secrets`, `single-character-env-secret` and `logs-residual-*`. |
| Safe channels and access | `audit-*`, `http-primary-audit-*`, `http-unauthorized-cannot-read-logs`, `http-auth-*`, `origin-*`, `environment-url-*`, and the benign suppressed markers in baseline fixtures and `stream-*`. |
| Limits and representation | `logs-*-limit`, `logs-*-truncation`, `list-whole-item-over-limit`, `compose-oldest-exact-truncation`, `canonical-string-escaping-and-unicode`, and the log/deploy/destruction `*-startup-skeleton-*` boundary pairs. |
| Configuration and CLI | `config-*`, `name-budget-*`, `startup-version-*`, `tls-*`, and `cli-check-*`. |

Static gate review checked fixture and result schemas, unique IDs and references, per-tool input
coverage, rendered examples, pinned request/response shapes and operation/action permission maps.
It also checked maximum-warning skeleton candidates across enabled tools and outcomes, including
the documented exact boundary pairs. Static checks do not execute the fixture scenarios.
The shared harness invocation and report shape are defined separately; implementing and executing
that harness has been implemented under T072; remaining gaps are tracked in T073. No variant has been shown to conform.

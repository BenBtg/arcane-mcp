# Research: Arcane MCP Server v1

Findings below were checked against Arcane's official OpenAPI document for v3.4.0 and, where the
document is silent, against Arcane's source at tag `v3.4.0` (release commit `576a007`, which matches
the operator's running build).

## R1. Pinned spec and how to obtain it

- **Decision**: vendor the spec produced by the official v3.4.0 release binary's `arcane openapi`
  command (`backend/cli/openapi.go`). The release binary was checked against the published release
  checksum. CI must regenerate the same document and fail if it differs from the vendored copy.
- **Facts**: the release document contains 378 paths and 524 operations (241 GET), and its
  `info.version` is `3.4.0`. Auth schemes: `ApiKeyAuth` (`X-API-Key` header) and `BearerAuth`
  (JWT). The source commit and release remain pinned in `spec/PIN`; a locally built binary may
  report a different version unless built with the release's version metadata.
- **Alternatives**: fetching `/api/openapi.json` from the live instance (works, but ties CI to the
  operator's server); unchecked hand-maintained mappings (inconsistent with principle I).

## R2. Paths and envelope

- Environment-scoped routes are `/agents/{id}/...` (the UI calls them environments).
- Responses use `{ success, data, pagination? }`. Pagination fields: `totalItems`, `currentPage`,
  `itemsPerPage`, `hasNextPage`, `grandTotalItems`. List params: `search`, `sort`, `order`, `start`,
  `limit` (plus per-resource filters).
- Errors are `application/problem+json` (RFC 9457 `ErrorModel`: `title`, `detail`, `status`,
  `errors[]`). Permission refusals carry e.g. `permission denied: containers:create` in `detail`.
- Docker passthrough objects keep Docker's capitalised keys in places (e.g. `UsageData`); each
  implementation must test the actual response shapes. Compile-time bindings are optional.

## R3. Project creation (multipart)

- `POST /agents/{id}/projects` (`create-project`) takes `multipart/form-data` with two **JSON-encoded
  string parts**, both required, plus optional `files[]`:
  - `project`: `{ "name": string, "composeContent": string, "envContent"?: string,
    "directory"?: string, "tags"?: string[], "tagColors"?: {...} }` (`types.CreateProject`)
  - `manifest`: `{ "fileChanges": [] }` (`types.CreateProjectWorkspaceManifest`; `fileChanges` is
    required but may be empty; max 500)
- The spec only says "JSON encoded project configuration", so the part schemas come from source and
  are pinned by a contract test that builds the form and validates each part against these shapes.
- Response: `CreateProjectResponse` (`id`, `name`, `status`, `serviceCount`, `runningCount`, ...).
- **Decision**: v1 sends no extra files; additional workspace files are out of scope.

## R4. Project actions and deploy streaming

- `POST /agents/{id}/projects/{projectId}/deploy?action=up|redeploy|pull` (`deploy-project`), optional
  JSON body `ProjectDeployOptions` (`build`, `forceRecreate`, `pullPolicy`, `recreateVolumes`,
  `removeOrphans`; ignored for `pull`).
- Response is `Content-Type: application/x-json-stream`, newline-delimited JSON, HTTP 200 even when
  the operation fails. Lines seen in source:
  - `{"type":"activity","activityId":"..."}` first
  - progress lines from the activity writer
  - `{"error":"<message>"}` on failure, then the stream ends
  - `{"done":true}` on success
- **Decision**: read the stream to the first terminal event or timeout. Outcome = success only on
  `done`; failure on `error`; "unknown" (with activity ID when available) if the stream ends or
  times out without either. Report a configurable safe progress-event count, not arbitrary progress
  text. The pinned activity writer forwards raw nonterminal bytes, which may not be JSON.
- `POST /agents/{id}/projects/{projectId}?action=down|restart|archive|unarchive|updateservices`
  (`project-action`), `services[]` query for restart/updateservices. Returns JSON (not a stream).
- `DELETE /agents/{id}/projects/{projectId}` (`destroy-project`) body `ProjectDestroy`
  (`removeFiles`, `removeVolumes`). **Arcane defaults `removeFiles` to true** when omitted, so the
  tool always sends both fields explicitly, defaulting to `removeFiles=false, removeVolumes=false`.
- `PATCH /agents/{id}/projects/{projectId}` (`update-project`) body `ProjectEdit` (`composeContent`,
  `envContent`, `name`, `expectedComposeHash`, ...). The tool reads the current compose hash first
  and sends `expectedComposeHash` to avoid overwriting concurrent edits.

## R5. Container actions

- `POST /agents/{id}/containers/{containerId}?action=start|stop|restart|kill|pause|unpause`
  (`container-action`); v1 exposes start/stop/restart.
- `POST .../redeploy` (`redeploy-container`), `POST /agents/{id}/containers` (`create-container`,
  body `Container`), `DELETE .../{containerId}?force&volumes` (`delete-container`).
- Logs: only `GET .../logs/download` (`download-container-logs`) exists, no tail parameter. The tool
  streams the body and keeps recent lines. Line counts and returned MCP text limits are configurable;
  their defaults are specified in [contracts/config.md](contracts/config.md).

## R6. Permissions per operation

- The spec does not list permissions. Arcane registers routes with
  `middleware.RegisterWithPermission(..., authz.Perm*)`, `RegisterWithActionPermissions` (per
  action value), or the `handlerutil.RegisterSecured` wrapper. The existing TypeScript extraction
  script parses these at the pinned tag into `spec/arcane-permissions.v3.4.0.json` (431 operations
  mapped) and a separate action-specific map; another language need not use that script. Live check:
  `GET /roles/permissions` returns the manifest, used by the live test to confirm strings exist.
- API keys: `kind` is `scoped` (own grants) or `personal` (inherits user role). Grants are
  `{ permission, environmentId? }` and the server adds transitive `requires`. Built-in **Viewer** role
  is read-only server-side.
- **Decision**: recommend a scoped key whose grants = `arcane-mcp permissions` output for the
  configured preset, scoped to the target environment.

## R7. Implementation choices

- **Shared requirements**: MCP tool annotations, stdio and stateless Streamable HTTP transports,
  pinned-API conformance, GET-only retries and explicit `ARCANE_TLS_INSECURE` opt-in.
- **Historical TypeScript prototype**: Node.js 22, `@modelcontextprotocol/sdk`, zod,
  `openapi-typescript`, undici and vitest. These choices and generated TypeScript bindings are
  not requirements for Rust or Python; each variant may use suitable SDKs and tools.
- **Comparison**: use the same black-box fixtures and outcomes across variants; local tests and
  their tooling may differ. The common harness is specified in [contracts/comparison.md](contracts/comparison.md) and
  implemented under T072; remaining gaps are tracked in T073.

## R8. Lessons carried over from earlier attempts (as requirements, not code)

- Path IDs must be validated: an unvalidated ID let a read tool reach any GET endpoint.
- v3 renamed routes (`/environments` → `/agents`, registries, API keys); never hard-code from older
  docs.
- Response fields were wrong when formatters were hand-typed; automated response-schema conformance
  is mandatory, whether or not a language uses generated types.
- Streamable HTTP: the JSON body must reach the transport unparsed-or-parsed consistently (a mismatch
  made every POST fail with -32700); covered by an HTTP transport test.
- Docker multi-arch build: an earlier TypeScript `npm ci` under arm64 QEMU hung for over an hour.
  Treat native build stages, architecture-specific dependencies and timeouts as implementation
  concerns; do not assume the same build procedure for every language.
- Tool names were doubled (`arcane_arcane_container_create`) because the portal adds the server ID
  in front of names that already started with `arcane_`. Fixed by dropping the server-side prefix (R10).

## R9. Drift detection

- **Decision**: weekly workflow resolves the latest Arcane release tag, builds its spec with the same
  generator, runs a drift report (added/removed/changed operations, parameters and response
  schemas used by the catalogue) and opens or updates one issue labelled `arcane-drift`. If the
  release changes nothing the catalogue uses, the issue notes "no impact".

## R10. Tool name limits and prefixes

Limits found (2026-12-19):

| Layer | What it does to names | Limit |
|---|---|---|
| MCP spec (SEP-986) | none | names SHOULD be 1–64 chars, `[A-Za-z0-9_.\-/]` |
| Cloudflare MCP portal | prefixes every tool with the server ID + `_` (`list_issues` on server `github` → `github_list_issues`); splits on the first `_`, so server IDs use hyphens, not underscores | portal aliases: 1–40 chars, letters/digits/`-`/`_`; no documented limit on the full prefixed name |
| Claude (claude.ai connectors, Claude Code) | exposes tools as `mcp__<connector name>__<tool>` (here `mcp__Arcane_MCP__`, 17 chars) | Claude's API rejects tool names over 64 chars; reported Claude Code issues show over-long MCP names break sessions |

Today's names show the doubling: `mcp__Arcane_MCP__arcane_arcane_vulnerability_get_environment_summary`
is 68 characters, over the 64 limit.

- **Decision**: bare names `<resource>_<action>`, ≤ 30 chars (longest v1 name:
  `vulnerability_summary`, 21). Behind the portal: `arcane_vulnerability_summary`; in Claude:
  `mcp__Arcane_MCP__arcane_vulnerability_summary` (45 chars).
- Budget used by the test: `mcp__` (5) + connector name ≤ 16 + `__` (2) + portal server ID ≤ 8 +
  `_` (1) + tool ≤ 30 = 62 ≤ 64. The test reads the connector name and portal ID from config
  (defaults `Arcane_MCP`, `arcane`) and also checks `MCP_TOOL_PREFIX` when set.
- Every tool stays addressable: names are unique, and the portal's per-tool toggles and aliases work
  on the bare names.
- **Alternatives**: keep `arcane_` and rename the portal server ID to something short (still a
  double namespace and fragile); one generic `arcane` tool taking an operation argument (loses
  per-tool toggles and annotations).

Sources: developers.cloudflare.com/cloudflare-one/access-controls/ai-controls/mcp-portals/ ;
developers.cloudflare.com/changelog/post/2026-05-28-mcp-portal-tool-prompt-aliases/ ;
modelcontextprotocol.io/seps/986-specify-format-for-tool-names

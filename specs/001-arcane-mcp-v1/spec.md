# Feature Specification: Arcane MCP Server v1

**Feature Branch**: `001-arcane-mcp-v1`

**Created**: 2026-12-19

**Status**: Draft (awaiting review)

**Input**: User description: "Arcane MCP server v1 (repo BenBtg/arcane-mcp): an MCP server that lets
AI clients (Claude Code, claude.ai connectors via Cloudflare MCP portal) inspect and manage Docker
resources on a self-hosted Arcane v3.4.2 instance. Operator Ben runs Arcane on a Mac mini and wants:
read-only by default with a scoped Arcane API key; tool access controllable in one place;
operator-enabled write tools for container lifecycle and Compose projects; project create, up
(deploy), down, restart, redeploy and pull working properly end-to-end and reporting real outcomes;
contract tests generated from the official OpenAPI spec; CI that fails on drift and a scheduled check
for new Arcane releases; container image deployable as an Arcane project; audit trail of what the AI
did."

## Actors

- **Operator**: the person who runs Arcane and this server (Ben). Creates the Arcane API key,
  chooses which tools are enabled, deploys the server, reads the audit log.
- **AI client**: Claude Code or a claude.ai connector (possibly via a Cloudflare MCP portal) that
  calls the server's tools on the operator's behalf.
- **Arcane**: the self-hosted Docker management platform, pinned to release v3.4.2. Its role-based
  access control decides what the server's API key may do.
- **Maintainer**: whoever keeps the server current with new Arcane releases (Ben, helped by CI).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inspect Docker state read-only (Priority: P1)

The operator connects an AI client and asks questions such as "what's running?", "which containers
are unhealthy?", "what's in the sparkyfitness project?", "which images have updates?". The AI
answers from live Arcane data. Nothing on the host can change, because the server ships read-only
and the Arcane API key only holds read permissions.

**Why this priority**: this is the everyday value and the safe first deployment. It is also the
baseline every other story builds on (connection, auth, environment selection, output formatting).

**Independent Test**: install with defaults and a scoped read-only Arcane key; ask for environments,
containers, projects, images, volumes and networks; every answer matches the Arcane UI; every write
tool is absent from the tool list.

**Acceptance Scenarios**:

1. **Given** a default install and a key holding only read permissions, **When** the AI client lists
   tools, **Then** only read tools are offered.
2. **Given** a running project, **When** the AI asks for its status, **Then** it reports the project
   name, status, and each service with its container state, matching the Arcane UI.
3. **Given** a paginated Arcane list with more items than one page, **When** the AI lists them,
   **Then** the reply reports the shown count and the total when available, and the AI can fetch
   the next page where Arcane supports an offset.
4. **Given** a single environment, **When** a tool is called without an environment, **Then** that
   environment is used; **Given** several, **Then** the tool asks for one by name or ID.

---

### User Story 2 - Manage Compose projects end to end (Priority: P1)

With project write tools enabled by the operator, the AI creates a Compose project from a compose
file and optional `.env`, deploys it (up), checks it is running, updates its compose file, pulls new
images, redeploys, restarts, and takes it down. Each step reports what actually happened in Arcane,
including failures that happen partway through a deploy.

**Why this priority**: project create/up/down never worked properly before and is the main reason
for a rewrite. It is how the operator deploys everything (projects are Arcane's unit of deployment).

**Independent Test**: on a test environment, create a throwaway project (single `alpine`/`nginx`
service), deploy it, confirm it is running, take it down, confirm containers are gone, destroy it.
Then deploy a project with a deliberately broken image tag and confirm the tool reports failure
without exposing arbitrary Arcane error text.

**Acceptance Scenarios**:

1. **Given** project write tools are enabled and the key holds the project permissions, **When** the
   AI creates a project named `demo` with a compose file, **Then** the project appears in Arcane with
   that compose content and `.env`, and the tool returns its ID and status.
2. **Given** a created project, **When** the AI deploys it, **Then** the tool waits for Arcane to
   finish and returns success only if Arcane reported completion, along with a safe progress-event
   count and the Arcane activity ID when available.
3. **Given** a compose file referencing an image that does not exist, **When** the AI deploys,
   **Then** the tool returns a safe failure summary, even though the request itself was accepted.
4. **Given** a running project, **When** the AI takes it down, **Then** its containers are stopped
   and removed and the project still exists; **When** it restarts specific services, **Then** only
   those services restart.
5. **Given** a project, **When** the AI destroys it, **Then** the tool only proceeds if the destroy
   tool is enabled, states whether volumes and files are removed, and reports the outcome.
6. **Given** the key lacks a needed permission (for example `projects:deploy`), **When** the AI
   tries the action, **Then** the tool reports that Arcane refused it and names the missing
   permission.
7. **Given** Arcane confirms a write, **When** the subsequent state read fails, **Then** the tool
   reports that the write was confirmed and warns that the resulting state is unknown.

---

### User Story 3 - Control access in one place, safely (Priority: P1)

The operator decides which tools exist for the AI without editing code: by preset (read-only,
operator, full) plus per-tool allow/deny lists. Write tools are off until the operator enables them;
the AI cannot turn them on. The server documents exactly which Arcane permissions each tool needs,
so the operator can create a scoped Arcane API key that grants nothing more.

**Why this priority**: safety is the core requirement ("read-only by default", "don't do anything
that cannot be undone").

**Independent Test**: switch presets and lists; confirm the tool list changes accordingly; confirm a
disabled tool cannot be called; generate the permission list for the enabled tools and create a
scoped key from it; confirm enabled tools work and an over-reaching call is refused by Arcane.

**Acceptance Scenarios**:

1. **Given** no configuration, **When** the server starts, **Then** the read-only preset is active
   and the startup log states the preset and enabled tool count.
2. **Given** the operator enables the `projects` write group, **When** the AI lists tools, **Then**
   project write tools appear; destructive ones (destroy) still require their own explicit enable.
3. **Given** a set of enabled tools, **When** the operator asks for the required permissions,
   **Then** the server prints the exact Arcane permission strings (per environment where relevant).
4. **Given** the operator controls tools in a Cloudflare MCP portal instead, **When** the server runs
   with the full preset, **Then** all tools have short, stable names that appear exactly once-prefixed
   (e.g. `arcane_project_deploy`, never `arcane_arcane_project_deploy`) and accurate
   read-only/destructive hints so the portal can toggle them individually.

---

### User Story 4 - Container lifecycle (Priority: P2)

With container write tools enabled, the AI starts, stops, restarts and redeploys a container, creates
a simple container (name, image, ports, env, restart policy) and deletes one.

**Why this priority**: useful day to day, but most of the operator's containers live in projects,
which Story 2 covers.

**Independent Test**: create a throwaway container, start/stop/restart it, check its state after each
step, delete it.

**Acceptance Scenarios**:

1. **Given** a stopped container, **When** the AI starts it, **Then** the tool reports the new state
   as read back from Arcane, not assumed.
2. **Given** a container that belongs to a project, **When** the AI deletes it, **Then** the tool
   warns that it is project-managed and requires the destructive tool to be enabled.

---

### User Story 5 - Know what the AI did (Priority: P2)

The operator reviews every tool call the AI made: when, which tool, which arguments (secrets
redacted), result, and the Arcane activity ID for actions. Arcane's own activity history is linked
so the two can be matched.

**Why this priority**: visibility was an explicit requirement from the start.

**Independent Test**: run a mixed session of reads and writes; read the audit log; every call is
present with outcome; no secret values appear.

**Acceptance Scenarios**:

1. **Given** any tool call, **When** it finishes, **Then** one audit record is written with time,
   client identity (where known), tool, redacted arguments, outcome and duration.
2. **Given** an `.env` with secrets is passed to project create, **When** the audit record is
   written, **Then** values are redacted and only variable names appear.

---

### User Story 6 - Stay correct as Arcane changes (Priority: P2)

The maintainer relies on CI to prove every tool matches the pinned Arcane API, and on a scheduled job
to say when a new Arcane release changes any operation a tool uses.

**Why this priority**: response-shape drift caused most past bugs ("Found undefined", missing names).

**Independent Test**: change one field name in the vendored spec; CI fails naming the affected tools.
Run the drift job against a newer Arcane release; it opens one issue listing changed operations.

**Acceptance Scenarios**:

1. **Given** a tool that sends a parameter the spec does not define, **When** CI runs, **Then** the
   build fails naming the tool and the parameter.
2. **Given** Arcane publishes a new release, **When** the scheduled job runs, **Then** an issue (or
   pull request with the new spec) lists added, removed and changed operations used by tools; if
   nothing relevant changed, the job stays silent or updates the existing issue.

---

### User Story 7 - Run as an Arcane project (Priority: P2)

The operator deploys the server itself as an Arcane project from a published multi-arch image
(arm64 for the Mac mini), with no ports published, reachable through a Cloudflare tunnel and MCP
portal, and configured entirely through the project's `.env`.

**Why this priority**: it is how the operator runs it; nothing gets installed on the Mac mini.

**Independent Test**: create an Arcane project from the example compose file, set `.env`, deploy;
health check passes; the portal lists the tools.

**Acceptance Scenarios**:

1. **Given** the example compose file and `.env`, **When** the operator deploys it in Arcane,
   **Then** the server starts, connects to Arcane, and reports healthy.
2. **Given** authenticated HTTP mode, **When** an MCP POST arrives without the configured client
   credential, **Then** it is rejected with a safe diagnostic. `/healthz` and validated CORS
   preflights are unauthenticated exceptions and do not invoke a tool.

### Edge Cases

- Arcane unreachable, or TLS certificate self-signed: clear error, no retries on non-idempotent
  writes, optional operator-level TLS override.
- API key expired, revoked or lacking a permission: report the actual 401/403 status and an
  allowlisted permission name when it can be identified, without echoing Arcane's freeform detail.
- Deploy stream cut off before a final line: reported as "outcome unknown" with the activity ID
  when available, not success.
- Project name already exists, invalid compose YAML, or project managed by GitOps: report a safe
  failure summary without echoing Arcane's freeform validation message.
- IDs or names used as path segments containing `/`, `..`, `?` or encoded separators: rejected
  before the target operation request.
- Very large outputs (long container lists, big compose files, logs): truncated with a note. A way
  to fetch more is provided only where the underlying operation supports it.
- Arcane returns a field the spec marks optional as absent: rendered as "unknown", never "undefined".
- Multiple environments with the same name: the tool asks for the ID.
- Operator changes tool configuration while running: the tool list updates for new sessions without
  a restart (or the documentation says a restart is needed).

## Requirements *(mandatory)*

### Functional Requirements

**Source of truth & coverage**

- **FR-001**: The server MUST target Arcane v3.4.2 and state the pinned version in its version output
  and documentation. It MUST warn at startup if the connected Arcane reports a different version.
- **FR-002**: Every tool MUST be defined against named operations in Arcane's official API
  description for the pinned version; requests and responses MUST conform to it.
- **FR-003**: Where Arcane's behaviour is not fully described by its API description (multipart
  project creation, streamed deploy output), the behaviour MUST be confirmed against Arcane's source
  at the pinned release and the finding documented with the tool.

**Read tools (default)**

- **FR-010**: Provide read tools for: environments; Arcane version and health; containers (list,
  details, counts, processes, recent logs); projects (list, details, compose and `.env`, runtime
  service state, counts, available image updates); images (list, details, update summary); volumes
  (list, details, usage); networks (list, details); Docker info and disk usage; activities (list,
  details) and recent events; vulnerability summary per environment.
- **FR-011**: List tools MUST expose search, sort, page size and offset where their pinned Arcane
  operation supports the corresponding parameters. They MUST report how many items are shown and
  the total where Arcane provides it; an unavailable total MUST NOT be invented.
- **FR-012**: Environment-scoped tools MUST accept an environment by ID or name and default to the
  only environment when there is exactly one.

**Write tools (opt-in)**

- **FR-020**: Provide project write tools: create (name, compose content, optional `.env`, optional
  tags), update compose/`.env`, deploy (up), redeploy, pull images, down, restart (optionally
  specific services), and destroy (destructive, separately enabled).
- **FR-021**: Deploy, redeploy and pull MUST read Arcane's streamed progress to completion and
  return success only when Arcane signals completion; an error signalled in the stream MUST be
  returned as a safe failure summary; an incomplete stream MUST be reported as unknown outcome
  with the activity ID when available. Do not expose arbitrary progress or error text.
- **FR-022**: Provide container write tools: start, stop, restart, redeploy, create (common options
  only), delete (destructive).
- **FR-023**: After any confirmed write, the tool MUST read back the resulting state from Arcane and report it.
  If Arcane confirmed the write but read-back fails, the tool MUST report the confirmed write and
  warn that the resulting state is unknown; it MUST NOT retry the write merely because read-back
  failed.
- **FR-024**: Write requests MUST NOT be retried automatically unless Arcane documents them as
  idempotent.

**Access control**

- **FR-030**: With no configuration the server MUST expose read tools only.
- **FR-031**: The operator MUST be able to choose a preset (`read-only`, `operator` = read + project
  and container lifecycle without destructive tools, `full`) and add allow/deny lists of tool names
  or groups. Deny wins. Configuration comes from environment variables or a config file only.
- **FR-032**: Disabled tools MUST NOT be listed and MUST be refused if called.
- **FR-033**: Every tool MUST declare the Arcane permissions it needs. The server MUST be able to
  print the combined permission list for the current configuration, suitable for creating a scoped
  Arcane API key.
- **FR-034**: Tool metadata MUST mark read-only, destructive, idempotent and external-access hints
  accurately. Tool names MUST be `<resource>_<action>` without an `arcane` prefix (clients and
  portals add their own namespace), unique, and at most 30 characters. An optional operator setting
  MAY add a prefix for clients that do not namespace tools.
- **FR-035**: An automated test MUST compose the longest tool name with the expected prefixes
  (Claude `mcp__<connector>__`, Cloudflare portal `<serverId>_`, optional server prefix) and fail if
  any result exceeds 64 characters, or if any bare name exceeds the portal's 40-character alias
  limit.

**Errors & honesty**

- **FR-040**: Arcane errors MUST report the actual HTTP status and a safe fixed summary without
  echoing arbitrary upstream title, detail or field-error text. Permission refusals MUST name an
  identified permission only when it exactly matches a pinned, allowlisted permission. Client-side
  and transport errors MUST NOT invent an Arcane status.
- **FR-041**: Tools MUST NOT report success unless Arcane confirmed it.
- **FR-042**: Missing optional fields MUST render as "unknown" or be omitted, never as "undefined".

**Security**

- **FR-050**: Secrets (Arcane API key, client credentials, `.env` values, registry passwords) MUST
  not appear in server logs, audit records or structured metadata; `.env` field values MUST always
  be redacted. Container-log and Compose text, including when represented in structured MCP
  results, is shared with best-effort redaction and a warning; unknown secrets may remain. This
  does not alter Arcane's own logs.
- **FR-051**: Every caller-supplied ID or name used in a request path MUST be validated and encoded.
- **FR-052**: HTTP mode MUST require a client credential (bearer token) by default; the operator may
  explicitly disable it only for a loopback-only bind, and the server MUST log a warning when it does.
  `/healthz` and validated CORS preflights are unauthenticated exceptions. An Origin-bearing request
  MUST be rejected unless its Origin exactly matches the configured allow-list; Origin is not
  authentication. Follow [config.md](contracts/config.md) for matching and preflight behavior.
- **FR-053**: Every tool call MUST attempt one structured audit record (time, client, tool,
  redacted arguments, outcome, duration, Arcane activity ID when present) on the primary sink:
  stderr in stdio mode or stdout in HTTP mode, and optionally a file. Sink failures MUST be
  surfaced and MUST NOT misreport an already-confirmed write, as specified in
  [audit.md](contracts/audit.md). Stdio stdout is reserved for MCP.
- **FR-054**: Every tool result MUST respect its configured finite limit separately for UTF-8 MCP
  text and the canonical UTF-8 JSON representation of `structuredContent`, including mandatory
  warnings and truncation notices, after redaction. Both representations reflect the same bounded
  and redacted data. The default limit is
  262,144 bytes for log results and for other tool results. The operator can configure each limit
  and their upper bound; the upper bound defaults to 1,048,576 bytes. Truncation MUST be disclosed
  and MUST NOT modify Arcane's stored logs.
- **FR-055**: Container-log line defaults and maximum, and whether byte truncation retains the
  newest or oldest selected text, MUST be configurable. Defaults are 200 lines, a maximum of
  2,000 lines and the newest text. Limits are finite and positive; invalid configuration fails
  startup. Redaction and its warnings cannot be disabled by these settings.
- **FR-056**: The truncation direction for other tool results MUST be configurable, defaulting to
  retaining the beginning of the result. Mandatory notices and the first-line result remain visible.
- **FR-057**: Each tool result MUST include both human-readable text and a canonical machine-readable
  `structuredContent` object with the same outcome, data and warnings, as defined in
  [canonical-result.md](contracts/canonical-result.md).

**Quality & distribution**

- **FR-060**: Automated tests MUST verify, for every tool, that its requests match the pinned API
  description and that example responses built from it render completely.
- **FR-065**: Every tool and every requirement above MUST have at least one automated test, and
  every tool MUST have at least one security test (refused when disabled, permission error
  surfaced, bad input rejected, or secret redacted).
- **FR-061**: Each variant's CI MUST fail on mismatches between tools and the pinned API
  description, and MUST build its container image for amd64 and arm64. Typed bindings are an
  implementation choice; schema conformance is required regardless of language.
- **FR-062**: A scheduled job MUST compare the latest Arcane release's API description with the
  pinned one and open or update a single issue when operations used by tools change.
- **FR-063**: The project MUST publish a multi-arch container image and an example Arcane project
  (compose file + `.env` example) with no published ports, plus stdio support for local clients.
- **FR-064**: Documentation MUST include setup of a scoped Arcane API key, the permission table,
  presets, the Cloudflare MCP portal setup, and the audit log format.
- **FR-066**: Each independently built variant MUST be evaluated against the same behavioral
  contracts, deterministic mock Arcane fixtures and acceptance scenarios, including the
  secret-leak matrix in `tasks.md`. Differences in implementation language, library choice,
  internal structure or non-normative output wording are not failures of parity.

### Key Entities

- **Environment**: an Arcane-managed Docker host (ID, name, status). Most tools act within one.
- **Project**: a Compose deployment in Arcane (ID, name, status, compose content, `.env`, services,
  running count, tags).
- **Container, Image, Volume, Network**: Docker resources within an environment.
- **Activity**: Arcane's record of a long-running action (ID, type, status, messages); returned by
  write tools so outcomes can be checked later.
- **Tool definition**: name, group, read/write/destructive class, Arcane operations used, Arcane
  permissions required.
- **Preset / tool configuration**: the operator's chosen preset plus allow/deny lists.
- **Audit record**: one per tool call.
- **Pinned API description**: Arcane's official API description for the pinned release, vendored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of tools map to operations in the pinned Arcane API description, verified on every
  CI run.
- **SC-002**: On the operator's live Arcane, read tools return the specified authorized data
  projections without undefined or missing required names, and explicitly report truncation or
  unavailable fields as required by the contracts.
- **SC-003**: The project lifecycle (create, deploy, verify running, down, destroy) succeeds end to
  end on the live instance in under 2 minutes for a single-service project, and a deliberately broken
  deploy with a recognized Arcane failure signal is reported as a failure 100% of the time.
- **SC-004**: A default install exposes zero tools that can change state; enabling writes takes one
  configuration change.
- **SC-005**: An operator can create a correctly scoped Arcane API key from the generated permission
  list in under 5 minutes, and with it no enabled tool fails for lack of permission.
- **SC-006**: With a functioning primary sink, 100% of tool calls appear in its audit log; zero secret
  values appear in the guaranteed-redaction seeded-secret cases. Best-effort unstructured exposure
  retains its stated residual risk. Sink failures are surfaced as specified in the audit contract.
- **SC-007**: A change in a newer Arcane release to any operation a tool uses is reported within 7
  days of the release.
- **SC-008**: The server image deploys as an Arcane project on the arm64 Mac mini with no local
  build or install.
- **SC-009**: Each variant passes the same applicable black-box acceptance scenarios independently;
  results identify failures and disclose any scenarios not run. Existing prototype test results
  are not evidence of another variant's conformance.

## Assumptions

- Arcane v3.4.2 (release commit 07b511e) is the only supported version for v1; other versions may
  work but are unsupported.
- One operator, single-tenant. Multi-user OAuth inside the server is out of scope; the Cloudflare MCP
  portal (or a bearer token) handles client access.
- Out of scope for v1: Swarm, Podman, GitOps syncs, templates, registries, users/roles/API-key
  management, backups, settings changes, system prune/upgrade, image build, volume file browsing,
  webhooks, notifications. They can be added later with their own spec.
- Container logs come from Arcane's log download operation (last N lines); live log streaming is
  out of scope.
- The operator creates the Arcane API key manually in the Arcane UI; the server never creates keys.
- Repository will be `BenBtg/arcane-mcp`; visibility to be confirmed before creation.

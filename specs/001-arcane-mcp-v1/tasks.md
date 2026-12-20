---
description: "Task list for Arcane MCP Server v1"
---

# Tasks: Arcane MCP Server v1

**Input**: Design documents from `specs/001-arcane-mcp-v1/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Required by the constitution (III, V): every task that adds behaviour has a test task
before it, and every story includes at least one security test. Write the test, see it fail, then
implement.

Tasks apply independently to each implementation; completion in one variant does not complete
another's work. The previous TypeScript prototype is preserved on `typescript-prototype`; its
completed setup/foundation work is historical, not evidence that the shared specification or any
other variant is complete. Do not start implementation until the specification gates below are
resolved.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US7 from spec.md

## Specification gates (before any new implementation)

- [x] T067 Complete a shared, per-tool input/output and error contract: names, types, required and
  optional fields, defaults, bounds, pagination, environment selection, truncation and security
  behavior; choose sensible configurable defaults without treating prototype behavior as fact.
- [x] T068 Define deterministic common acceptance scenarios, mock Arcane fixtures, expected wire
  requests and outcomes, failure/timeout cases, normalization rules and conformance reporting for
  all 42 tools, including the secret-leak matrix below. The coverage matrix is in
  [contracts/acceptance.md](contracts/acceptance.md); baseline and edge fixtures are in
  [contracts/fixtures](contracts/fixtures/README.md). Executable conformance reporting remains
  defined in T068. The shared harness that executes them is implemented (T072); remaining gaps
  are tracked in T073. Harness results are not evidence that a variant passes.
- [x] T069 Define comparison defaults, variant isolation and artifact naming, shared harness
  invocation, and an optional reproducible benchmark method without choosing a winner in advance.
  See [contracts/comparison.md](contracts/comparison.md). The harness was implemented
  under T072; remaining gaps are tracked in T073.

---

## Phase 1: Setup (after specification gates)

- [x] T072 Implement the shared conformance harness to execute the fixtures defined in T068;
  verify its invocation with a stub, then run each variant independently under T020.
  (`harness/`, verified against `harness/stub/`; usable for the TypeScript variant alone.
  Remaining gaps are tracked in T073.)
- [ ] T073 Extend the harness to the scenarios it reports as `not-run` (`unsupported`): the
  self-signed TLS mock, audit-sink fault injection and guaranteed chunk-boundary delivery for
  `splitAtEveryByteBoundary` subcases.
- [x] T001 Establish a variant-specific project layout, runtime and build configuration, MIT license and independent-project notice.
  (TypeScript variant on `main`: `package.json`, `tsconfig*.json`, `src/` layout; license and notice already present.)
- [x] T002 [P] Configure the variant's static checks, formatting and test runner.
  (ESLint, Prettier and Vitest; `npm run lint`, `format`, `test`.)
- [x] T003 [P] Consume the shared pinned `spec/arcane-openapi.v3.4.2.json` and `spec/PIN` (`version=v3.4.2`, `commit=07b511e`).
  (`src/spec/pin.ts` loads and validates the pin and all vendored artefacts; `check-spec` covers CI.)
- [x] T004 [P] Configure CI for static checks, tests, production dependency and secret scans, and timeouts.
  (`.github/workflows/ci.yml`: typecheck, lint, format, tests, spec check, `npm audit`, gitleaks, job timeout.)

---

## Phase 2: Foundational (per variant; blocks all stories)

- [x] T005 Test the pin and vendored specification agree. (`tests/spec/pin.test.ts`.)
- [x] T006 Check requests and responses against the pinned API; generated bindings are optional.
- [x] T007 [P] Verify the shared operation and action-specific permission maps against pinned Arcane source, with extraction fixtures.
- [x] T008 [P] Test and implement validation and encoding of path segments, including traversal and malformed inputs.
  (`src/arcane/paths.ts` + `tests/arcane/paths.test.ts`.)
- [x] T009 [P] Test and implement RFC 9457 and non-JSON error handling with fixed safe summaries and allowlisted permissions; suppress freeform upstream text. Implements [data-model.md](data-model.md) `ArcaneError.permission`.
  (`src/arcane/errors.ts` + `tests/arcane/errors.test.ts`.)
- [x] T010 Test and implement the Arcane client: authentication, envelope and pagination, GET-only retry, timeout and TLS-insecure warning.
  (`src/arcane/client.ts` + `tests/arcane/client.test.ts`.)
- [x] T011 [P] Test and implement structured secret redaction, including nested fields and `.env` values.
  (`src/security/redact.ts` + `tests/security/redact.test.ts`.)
- [x] T012 Define the variant's catalogue using the shared tool contracts. Each entry implements
  [data-model.md](data-model.md) `ToolDef.name`, `ToolDef.operations`, `ToolDef.permissions` and `ToolDef.annotations`.
- [x] T013 Check operation IDs, parameters, enum values, permissions, names and uniqueness against the pinned spec,
  validating [data-model.md](data-model.md) `ToolDef.name`, `ToolDef.operations` and `ToolDef.permissions`.
- [x] T014 Test the composed connector, portal and optional prefix name budgets against FR-035, using
  [data-model.md](data-model.md) `ToolDef.name`.
- [x] T015 Test and implement presets and allow/deny lists, with deny winning and destructive access opt-in.
  Implements [data-model.md](data-model.md) `ToolConfig.preset`, `ToolConfig.enable` and `ToolConfig.disable`.
- [x] T016 Test and implement configuration precedence, validation, unknown-key handling and
  secret-safe representation, including strict boolean/enum spelling, allow/deny list trimming,
  duplicates, malformed entries and unknown names.
  (`src/config.ts` + `tests/config.test.ts`.)
- [x] T071 Test configured output limits and their defaults and upper bounds for every tool result,
  including required notices, UTF-8 boundaries and startup rejection of invalid configurations.
- [x] T017 Test and implement one redacted JSON audit record per call, including compose length and hash.
  Implements the [data-model.md](data-model.md) `AuditRecord` redaction rules.
- [x] T018 Register enabled tools with annotations and prefix; convert failures to MCP errors and audit them. Publishes [data-model.md](data-model.md)
  `ToolDef.annotations`.
- [x] T019 Test that disabled tools are hidden, refused on direct calls and audited as refused.
- [x] T020 Run common deterministic contract scenarios against a mock Arcane server, checking requests, schemas and rendered outputs.

**Checkpoint**: that variant's empty server builds and passes its own gates; no other variant's
status is implied.

---

## Phase 3: US1 Inspect Docker state read-only (P1) 🎯 MVP

The read-only stage is incomplete; review any existing partial implementation before resuming.

- [x] T021 [P] [US1] Tests for environment resolution: by ID, by name, default when only one, choices when several, and duplicate names.
- [x] T022 [US1] Implement environment resolution and `environment_list`, `environment_get`, `version_get` (warns when Arcane differs from the pin).
- [x] T023 [P] [US1] Container read tools `container_list|get|counts|processes|logs` with tests for configurable line and byte limits, truncation direction and notices.
- [x] T024 [P] [US1] Project read tools `project_list|get|compose|runtime|counts|updates`; `project_compose` always redacts `.env` values; test for redaction.
- [x] T025 [P] [US1] Image, volume and network read tools with tests.
- [x] T026 [P] [US1] `system_docker_info`, `system_disk_usage`, `activity_list|get`, `event_list`, `vulnerability_summary` with tests
- [x] T027 [US1] Shared formatting (sizes, dates, "unknown", shown and available total counts) with tests.
- [x] T028 [US1] Security test: a 403 surfaces status and an identified allowlisted permission, but not arbitrary title or detail.
- [x] T029 [US1] CLI `serve --stdio`, `tools`; stdio smoke test listing 28 tools under the default preset.
- [x] T065 [US1] Test the unstructured log and Compose redaction cases in the secret-leak matrix below, including warning and truncation behavior.

**Checkpoint**: read-only MVP usable from Claude Code over stdio.

---

## Phase 4: US3 Control access in one place (P1)

- [x] T030 [P] [US3] Test then implement `arcane-mcp permissions [--environment]` (union of enabled tools' permissions, sorted, environment-scoped output)
- [x] T031 [P] [US3] Generate a permission table from the catalogue; CI fails if it is out of date.
- [x] T032 [US3] Tests: preset matrix (each preset lists exactly the expected tools; `operator` has no destructive tools; enabling `projects-destroy` adds only `project_destroy`)
- [x] T033 [US3] Startup log states preset, enabled count, and any destructive tools enabled (test)

---

## Phase 5: US2 Manage Compose projects end to end (P1)

- [x] T034 [P] [US2] Test stream fixtures — activity, raw progress, `{"done":true}` → success; `{"error":"..."}` → safe failure; EOF, oversized line or timeout without a terminal event → unknown.
- [x] T035 [US2] Implement the `application/x-json-stream` reader with configurable timeout. Implements
  [data-model.md](data-model.md) `StreamOutcome.result`.
- [x] T036 [P] [US2] Test `project` and `manifest` multipart JSON parts against research R3; omit `envContent` when absent.
- [x] T037 [US2] Implement multipart `project_create` and read back with `get-project`.
- [x] T038 [US2] `project_update` (fetch compose hash, send `expectedComposeHash`; test the conflict error path)
- [x] T039 [US2] `project_deploy`, `project_redeploy`, `project_pull` on `deploy-project` with fixed `action`, using the stream reader; success message includes running/total from `get-project-runtime`
- [x] T040 [US2] `project_down`, `project_restart` (`services[]`) on `project-action`; read back runtime
- [x] T070 [US2] Test confirmed writes followed by failed read-back: report confirmation with an
  unknown-state warning and never retry the write solely because read-back failed.
- [x] T041 [US2] `project_destroy` (destructive): always sends `removeFiles` and `removeVolumes`, default `false`; test asserts the body even when the caller omits them
- [x] T042 [US2] Security tests: deploy refused when `projects-write` disabled; Arcane 403 for `projects:deploy` surfaced; `.env` secrets in `project_create` absent from audit and logs
- [ ] T043 [US2] Opt-in live lifecycle test: create → deploy → running → down → destroy, plus broken-image deploy → failed.

---

## Phase 6: US4 Container lifecycle (P2)

- [x] T044 [P] [US4] `container_start|stop|restart` on `container-action`, read back state; tests
- [x] T045 [P] [US4] `container_redeploy`, `container_create` (name, image, ports, env, restart policy, labels); tests incl. body validation against spec
- [x] T046 [US4] `container_delete` (destructive, `force`/`volumes` default false, warns when project-managed); security test: refused unless enabled
- [ ] T047 [US4] Opt-in live container lifecycle test.

---

## Phase 7: US5 Know what the AI did (P2)

- [x] T048 [US5] `AUDIT_LOG_FILE` support with rotation-safe append; test that every call in a mixed session produces exactly one record
- [x] T049 [US5] Seeded-secret test across all write tools: no seeded secret appears in server diagnostics or audit records. In stdio mode, distinguish these from MCP protocol responses, which may contain best-effort-redacted unstructured output.
- [x] T050 [US5] Document audit format in `docs/audit.md`
- [x] T066 [US5] Exercise the structured audit, diagnostics, error, and transport cases in the secret-leak matrix below, including success, refusal, failure and timeout paths.

---

## Phase 8: US6 Stay correct as Arcane changes (P2)

- [ ] T051 [P] [US6] CI job `spec-regen`: build Arcane at `spec/PIN` commit, run `arcane openapi`, fail on diff with vendored spec
- [x] T052 [P] [US6] Test and implement a drift report (added/removed/changed operations, parameters and response schemas used by the catalogue; "no impact" otherwise).
- [ ] T053 [US6] `.github/workflows/arcane-drift.yml`: weekly, latest Arcane release tag, open or update one `arcane-drift` issue; workflow_dispatch for manual runs
- [x] T054 [US6] Mutation check: a test that edits a copy of the spec (rename a response field used by a tool) and asserts contract tests fail naming the tool

---

## Phase 9: US7 Run as an Arcane project (P2)

- [x] T055 [US7] Test 401 without bearer, constant-time comparison, loopback-only auth disablement,
  minimal `/healthz`, Streamable HTTP POST, exact Origin matching and unauthenticated validated
  preflights, including rejected origins, methods and headers and secret-safe responses.
- [x] T056 [US7] Implement stateless Streamable HTTP, authentication and Origin/CORS handling
  according to [config.md](contracts/config.md).
- [ ] T057 [P] [US7] Build amd64 and arm64 container images with a non-root user and healthcheck.
  Run dependency install and compile stages natively on the build host (no QEMU emulation); only the
  final runtime layer is per-architecture (constitution, Technology & Distribution Constraints).
- [ ] T058 [P] [US7] Configure multi-architecture image publication, timeouts and provenance using the agreed variant-specific image names.
  Build each architecture natively (no QEMU emulation), as required by the constitution.
- [ ] T059 [US7] `deploy/compose.yaml` (server + cloudflared, no published ports) and `deploy/.env.example`; CI validates compose with `docker compose config`
- [x] T060 [US7] Test and implement `arcane-mcp check`: version vs pin, zero-input enabled reads,
  explicit not-checked results for reads needing inputs, safe output and documented exit codes.
- [x] T074 [US7] Test and implement `arcane-mcp version` / `arcane-mcp --version`: print the server
  version and the pinned Arcane version without contacting Arcane or needing configuration (FR-001),
  as specified in [config.md](contracts/config.md).

---

## Phase 10: Polish

- [x] T061 [P] README: install as Arcane project, scoped API key walkthrough using `arcane-mcp permissions`, presets, Cloudflare portal setup (server ID `arcane`, why names have no prefix), troubleshooting
- [x] T062 [P] `CHANGELOG.md`, `SECURITY.md` (reporting, threat model summary)
- [ ] T063 Run quickstart.md sections 1–6 against the live Arcane v3.4.2 and record results in the release PR
- [ ] T064 Apply the agreed release tags and publish the selected variant images.

---

## Dependencies & Order

- Specification gates T067–T069 must be resolved first; then each variant follows Phase 1 →
  Phase 2 → US1 (MVP) → US3 → US2 → (US4, US5, US6, US7 in parallel) → Polish.
- US2 needs T034–T035 (stream) before T039; T036–T037 before T038.
- US7 image work (T057–T058) can start any time after Phase 2.
- T065 accompanies the read tools; T066 accompanies audit and transport work. Both use synthetic
  local fixtures only, never real credentials or production logs.

## Secret-leak test matrix

These are planned cases, not claims that current code handles them. Unstructured logs and Compose
content are best-effort: tests must record what is recognized and document residual exposure rather
than claim arbitrary unknown secrets can always be detected.

- **Recognizable text**: seed synthetic API keys, bearer headers, URL userinfo, registry passwords,
  and secret-looking assignments in log and Compose text; cover mixed case, whitespace, quoting,
  embedded `=` or `:`, JSON, YAML, dotenv syntax, arrays and nested objects. Verify documented
  supported forms are masked while ordinary diagnostic context remains usable.
- **Multiline and stream boundaries**: place supported secrets in multiline YAML blocks and private
  key blocks, across adjacent chunks, around UTF-8 boundaries and ANSI/control sequences, and at
  the last-line and byte-cap boundaries. Confirm no recognizable fragment escapes due to chunking
  or truncation, and truncation is disclosed. Explicitly document any unsupported variants.
- **Encoded or transformed values**: use URL-encoded, JSON-escaped, base64-encoded and partial or
  split examples. For each, specify whether detection is supported; if not, demonstrate and
  document the residual risk rather than asserting redaction.
- **`.env` handling**: test string, array and object representations, quoted and multiline values,
  absent values and repeated values in other fields. Verify `.env` field values are suppressed in
  structured output, audit and diagnostics regardless of `ARCANE_SHOW_ENV_VALUES`; test both
  settings. A value independently printed in arbitrary unstructured logs is subject only to the
  stated best-effort policy, not a guarantee.
- **Error and audit channels**: seed values in tool arguments, Arcane problem details and field
  errors, failed deploy progress, retry and timeout messages, exception text, tool names or
  metadata, startup/config errors and audit write failures. Inspect server diagnostics and audit
  records across success, refusal and failure, without recording the seeded values in test logs.
  Verify arbitrary upstream error details, progress text, process command lines, activity messages,
  event titles and project update error messages are not returned or logged, including benign
  markers that do not match secret patterns.
- **Transport and access**: inspect structured audit records on stderr in stdio mode and the
  configured HTTP/file channels separately from MCP response payloads. Verify unauthorized calls
  cannot retrieve log content, warnings accompany unstructured output, and Arcane's own log data
  is never modified. Confirm normal and error paths do not emit secrets into diagnostics.
- **Limits and false positives**: exercise empty, very short, repeated and overlapping secret
  values, huge lines, malformed inputs and oversized payloads; verify bounded resource use and
  preserve nonsensitive diagnostics where possible. Do not equate best-effort tests with proof
  that every unknown secret is removed.

## Parallel examples

- Phase 2: T007, T008, T009, T011 together (separate files).
- US1: T023, T024, T025, T026 together once T022 lands.

## MVP

Phases 1–3 (read-only over stdio), then US3 and US2 for the first deployable release.

---

## Phase 11: Convergence

- [~] T075 Add CI `spec-regen` job and `.github/workflows/arcane-drift.yml` weekly drift-issue workflow (requires GitHub token with `workflow` scope) per US6 / T051, T053 (won't-do)
- [~] T076 Verify native multi-arch `amd64`/`arm64` container build from `Dockerfile`, add CI image publication with provenance (no QEMU), and validate `deploy/compose.yaml` via `docker compose config` in CI per US7 / T057, T058, T059 / Constitution Technology & Distribution Constraints (won't-do)
- [ ] T077 Extend conformance harness for `mockTls`, audit-sink `faults`, and guaranteed chunk-boundary `splitAtEveryByteBoundary` delivery, and resolve harness-side `cli-check` stdout JSON-RPC parsing and `discovery-prefixed` double-prefix assertions per T073 / T020 / contracts/acceptance.md (partial)
- [ ] T078 Add and execute opt-in live Arcane v3.4.2 lifecycle tests (Compose project and container) and run `quickstart.md` sections 1-6 against a live Arcane v3.4.2 server per US2, US4, US7 / T043, T047, T063 (missing)
- [~] T079 Record agreed variant-specific image names and release tags in `contracts/comparison.md` and publish release images per T064 / contracts/comparison.md (won't-do)

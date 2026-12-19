<!--
Sync Impact Report
- Version change: (template) → 1.0.0 → 1.1.0 → 1.2.0 (VI: unprefixed tool names + length test)
  → 2.0.0 (aligned with spec 001: language-neutral, generated bindings optional, safe fixed error
  summaries, best-effort redaction of unstructured text with a warning)
  1.1.0: (testing: every feature needs ≥1 test;
  security: non-negotiable, ≥1 security test per feature)
- Principles defined: I. The Arcane API Spec Is the Source of Truth; II. Least Privilege, Read-Only
  by Default; III. Contract-Tested Against the Spec; IV. Honest Results; V. Secure by Default;
  VI. Simplicity
- Added sections: Technology & Distribution Constraints; Development Workflow & Quality Gates
- Removed sections: none
- Templates: plan/spec/tasks templates read the constitution at runtime; no edits needed
- Deferred TODOs: none
-->

# Arcane MCP Server Constitution

An independent Model Context Protocol (MCP) server for the Arcane Docker management platform.
Repository: `BenBtg/arcane-mcp`.

## Core Principles

### I. The Arcane API Spec Is the Source of Truth

- The server targets exactly one pinned Arcane release (initially **v3.4.0**). Its official
  OpenAPI document, as produced by Arcane itself at that release, is vendored in the repository.
- Requests and responses MUST be checked against the vendored spec by automated tests. Bindings
  generated from the spec are recommended but optional; hand-written shapes are allowed only when
  those tests validate them against the spec. A gap in the spec is handled by a documented, tested
  exception list, never by silent guesswork.
- Every tool MUST map to one or more `operationId`s that exist in the pinned spec. A build-time
  check fails if a tool references an unknown `operationId`, path, method or parameter.
- Behaviour the spec does not describe (for example, a multipart part encoded as JSON, or a
  streamed response body) MAY be confirmed from Arcane's own source at the pinned tag, and the
  finding MUST be recorded next to the code that relies on it.

Rationale: response and request shapes drifted silently from the real API in previous attempts;
a single generated source removes that class of bug.

### II. Least Privilege, Read-Only by Default

- A fresh install MUST expose read-only tools only. Write tools are enabled only by explicit
  operator configuration (environment variable or config file). Nothing a model can set in a tool
  call may enable a write tool or bypass a guard.
- Every tool MUST declare the Arcane permissions it requires (for example `containers:list`,
  `projects:deploy`). The documentation and a generated table MUST list them, so an operator can
  create a **scoped Arcane API key** (or a user with the built-in Viewer role) that grants exactly
  what the enabled tools need.
- Arcane's server-side RBAC is the real security boundary. MCP-side tool filtering is defence in
  depth and MUST NOT be described as the primary control.
- Destructive tools (delete, prune, destroy, down) MUST carry MCP `destructiveHint`, and MUST be
  disabled in every preset except an explicitly named full-access one.

Rationale: an AI client should never hold more power than the operator deliberately granted.

### III. Tested, Including Against the Spec (NON-NEGOTIABLE)

- Every feature, tool and bug fix MUST ship with at least one automated test that fails without
  the change. A pull request without a test for its behaviour is not mergeable; the only
  exceptions are documentation-only and CI-configuration-only changes.
- Tests are written before or with the code (red, then green). Coverage of tool handlers,
  request building, response formatting, access control and redaction MUST NOT decrease.
- For every tool, tests generated from the spec MUST verify the outgoing request (method, path,
  path/query parameters, content type and body schema) and that a spec-valid response is parsed
  and rendered without missing or `undefined` fields.
- CI MUST fail when the vendored spec, the generated types and the tool definitions disagree.
- A scheduled drift job MUST fetch or build the latest Arcane release's spec, diff it against the
  pinned one, and open an issue or pull request describing added, removed and changed operations
  used by tools.
- Moving to a new Arcane version is a deliberate pull request: new spec, regenerated types,
  updated pin, green contract tests.

### IV. Honest Results

- Tools MUST report Arcane failures honestly: the actual HTTP status and a safe fixed summary.
  Upstream RFC 9457 `title`, `detail` and `errors[]` text MUST NOT be echoed or logged. A missing
  permission is named only when it exactly matches a pinned, allowlisted permission. Client-side
  and transport errors MUST NOT invent an Arcane status.
- Streamed operations (project deploy, pull, build) MUST be read to completion; a stream that ends
  with an `error` line is a failure even when the HTTP status was 200. Tools MUST NOT report
  success for an operation that did not succeed.
- Long-running operations report their Arcane activity ID so the outcome can be checked later.

### V. Secure by Default (NON-NEGOTIABLE)

- Security is a first-class requirement of every feature: each spec MUST state its security
  considerations (permissions needed, secrets handled, destructive potential) and each feature
  MUST include at least one security test (refusal when disabled, permission error surfaced,
  input rejected, or secret redacted).
- No known secret (API key, client credentials, registry password, `.env` values) appears in
  server logs, audit records, structured metadata or error messages; `.env` values are always
  redacted. Container-log and Compose text is shared with best-effort redaction and an explicit
  warning that unknown secrets may remain.
- Every ID or name interpolated into a URL path MUST be validated and encoded; path traversal or
  injection into another endpoint MUST be impossible.
- HTTP transport MUST require client authentication (bearer token at minimum) unless the operator
  explicitly opts out for a loopback-only bind.
- Every tool call MUST be written to a structured audit log (time, tool, arguments with secrets
  redacted, outcome, Arcane activity ID).

### VI. Simplicity

- A small, explicit tool set: one tool per user intent, each mapped to the operations it calls.
- Tool names are `<resource>_<action>` with **no `arcane` prefix**: the MCP client and any portal
  already namespace them (e.g. Cloudflare portal `arcane_` + Claude `mcp__<connector>__`), so a
  server-side prefix would double up. Names are at most 30 characters, and a test MUST prove the
  longest fully prefixed name stays within the 64-character limit of Claude's API. No tool exists "because the
  endpoint exists".
- Implementations may use any language (initially Rust and TypeScript; Python allowed), with an
  official MCP SDK where one exists and minimal runtime dependencies. Every implementation MUST
  pass the shared conformance fixtures in `specs/`.
- YAGNI: features beyond the agreed scope need a spec change first.

## Technology & Distribution Constraints

- Primary distribution is a multi-arch (amd64, arm64) container image published to GHCR, designed
  to run as an Arcane project. The dependency install and compile stages MUST run natively on the
  build host (no QEMU emulation); only the final runtime layer is per-architecture.
- stdio transport for local clients; Streamable HTTP transport for remote clients behind a
  reverse proxy or tunnel. No ports are published by default in the example compose file.
- Configuration precedence: environment variables > config file > defaults. Defaults are the safe
  choice (read-only preset, TLS verification on, auth required for HTTP).

## Development Workflow & Quality Gates

- Spec Kit flow for every feature: specify → plan → tasks → implement; specs live in `specs/`.
- Every pull request MUST add or update tests for the behaviour it changes, and MUST pass: static checks, lint, unit tests, contract tests, the shared
  conformance fixtures, spec/operation coverage check, container build for both architectures.
- Changes to permissions, presets or write tools MUST update the generated permissions table and
  the README in the same pull request.
- Production dependency audit (high/critical, using the implementation's audit tool) and secret scanning run on every pull
  request; a high or critical finding blocks merge.
- Live verification against a real Arcane instance of the pinned version is required before a
  write tool is marked stable; results are recorded in the pull request.

## Governance

- This constitution supersedes other practices in this repository. Amendments are made by pull
  request that updates this file, bumps the version and states the reason.
- Versioning: MAJOR for removing or redefining a principle, MINOR for a new principle or materially
  expanded guidance, PATCH for clarifications.
- Every pull request review checks compliance with these principles; any deviation MUST be listed
  in the plan's Complexity Tracking table with a justification.

**Version**: 2.0.0 | **Ratified**: 2026-12-19 | **Last Amended**: 2026-12-19

# Implementation Plan: Arcane MCP Server v1

**Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

## Summary

A shared behavioral specification for independently built MCP servers for Arcane v3.4.0. Arcane's
official OpenAPI document for the pinned release is vendored, and every tool is declared in a
single **operation catalogue** that names the `operationId`s it calls, the Arcane permissions it
needs, its class (read / write / destructive) and its group. Each implementation uses the catalogue
to drive:
tool registration, preset filtering, the generated permission table, contract tests and the drift
report. Writes are off by default. Project deploy/redeploy/pull read Arcane's JSON stream to the
final `done`/`error` line so outcomes are real. The server ships as a multi-arch image that runs as
an Arcane project behind a Cloudflare tunnel and MCP portal.

## Technical Context

**Languages**: Rust and TypeScript are the initial comparison default; Python may be added or
substituted. Runtime versions, SDKs, schema-validation libraries and package managers are
implementation choices, not requirements. Existing TypeScript code is a prototype, not a
normative reference implementation.

**Storage**: none (stateless). Audit records are JSON lines; see the transport-specific channels in
the configuration contract.

**Testing**: common black-box acceptance scenarios and fixtures against each variant, supplemented
by its own unit, contract and security tests; opt-in live tests against a real Arcane test instance.

**Target Platform**: Linux container (amd64, arm64) run as an Arcane project; stdio for local use

**Project Type**: MCP server; each variant may use its own package and source structure.

**Performance Goals**: read tools answer in under 2 s on a home server; deploy tools wait up to a
configurable timeout (default 10 min) for the stream to finish

**Constraints**: read-only by default; redact secrets in structured output and use best-effort
redaction with a warning for unstructured logs and Compose content; bare tool names ≤ 30 chars (published/prefixed name ≤ 40 chars); image
container builds must support the declared target architectures

**Scale/Scope**: single operator, 1–5 environments; 42 tools in v1 (28 read, 12 write, 2 destructive)

## Constitution Check

These are design intentions, not evidence that any variant passes the shared contracts.

| Principle | How the plan complies | Status |
|---|---|---|
| I. Spec is source of truth | Vendored `arcane-openapi.v3.4.0.json`; catalogue entries reference `operationId`s; automated checks reject unknown ops/params. Non-spec behaviour (multipart JSON parts, `application/x-json-stream`, destroy defaults) confirmed in Arcane source at tag v3.4.0 and recorded in research.md | Planned |
| II. Least privilege | Default preset `read-only`; write groups opt-in via env/config only; destructive tools need explicit enable even in `operator`; per-tool permissions extracted from Arcane source; `arcane-mcp permissions` prints the scoped-key grant list | Planned |
| III. Tested (≥1 test per feature) | Every catalogue entry gets a generated contract test (request + response render) plus at least one hand-written behaviour test; CI blocks on coverage of catalogue; red/green order enforced in tasks | Planned |
| IV. Honest results | RFC 9457 parsing; stream reader returns failure on `error` line and "unknown" on truncation; writes read back state | Planned |
| V. Secure by default | Validated and percent-encoded path segments; bearer auth required for HTTP; redaction tests; audit log; dependency and secret scans; ≥1 security test per tool | Planned |
| VI. Simplicity | 42 tools mapped 1:1 to intents; bare tool names ≤ 30 chars; no plugin system or hot reload in v1 | Planned |
| Technology & Distribution | Multi-arch (amd64, arm64) image; dependency install and compile stages run natively on the build host (no QEMU emulation), only the final runtime layer is per-architecture (T057, T058) | Planned |

Post-design re-check: shared contracts and scenarios are specified, and
the shared conformance harness is implemented (T072, remaining gaps in T073); variant
conformance verification remains future work.

## Project Structure

### Documentation (this feature)

```text
specs/001-arcane-mcp-v1/
├── plan.md              # This file
├── research.md          # Phase 0: decisions and Arcane behaviour findings
├── data-model.md        # Phase 1: catalogue, config, audit record, stream events
├── quickstart.md        # Phase 1: validation guide (local + live Arcane)
├── contracts/
│   ├── tools.md         # Tool catalogue: name → operationIds, permissions, class, group
│   ├── list-inputs.md   # Native list query inputs
│   ├── read-inputs.md   # Environment selection and other read inputs
│   ├── read-outputs.md  # Minimum read-result information
│   ├── write-inputs.md  # Project and container write inputs
│   ├── write-outputs.md # Minimum write-result information
│   ├── config.md        # Environment variables, presets, CLI
│   ├── comparison.md    # Variant isolation, harness and optional benchmark plan
│   ├── behavior.md      # Shared validation, retries, redaction and truncation
│   ├── redaction.md     # Guaranteed and best-effort secret handling
│   └── acceptance.md    # Shared black-box acceptance scenarios
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Shared artifacts and logical components

The pinned OpenAPI document, permission maps and contracts are common inputs, not a requirement to
share code. Each independent variant needs configuration, catalogue, Arcane client, MCP transports,
tool handlers, redaction, auditing, and contract/security tests. Paths and module organization are
variant-specific. The TypeScript files and CI on `typescript-prototype` are prototype artifacts;
their presence does not imply another variant has been built or validated.

The common comparison suite must drive each variant through its public CLI and MCP transports
against the same deterministic mock Arcane responses. Compare tool names, schemas, annotations,
requests, outcomes, security boundaries and required output information. Ignore timestamps, durations,
generated identifiers and other fixture-declared nondeterministic values; compare text semantically
except where the contracts require a specific string or format. Run destructive live tests only
against separately provisioned disposable environments.

The default comparison, isolation, common harness invocation and optional benchmark method are in
[contracts/comparison.md](contracts/comparison.md). These are configurable choices, not proof that
either variant conforms or that a performance winner has been selected.

## Phases

- **Phase 0** (research.md): confirm Arcane behaviour not described by the spec.
- **Phase 1** (data-model.md, contracts/, quickstart.md): catalogue schema, tool list with
  permissions, configuration contract, validation guide.
- **Phase 2** (tasks.md): dependency-ordered tasks, tests first, grouped by user story.

## Complexity Tracking

No constitution violations.

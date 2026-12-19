# arcane-mcp

An independent MCP server for [Arcane](https://arcane.com), the self-hosted Docker
management platform. It lets AI clients (Claude Code, claude.ai connectors, and
similar) inspect and — optionally — operate an Arcane instance over the Model
Context Protocol.

**This project is not affiliated with Arcane.**

## Status: specification-first

`main` contains the **shared behavioral specification**, not a runnable server.
The specification is implementation-independent so that multiple implementations
("variants") can be built against it and compared for conformance. Implementation
has not started on `main` yet; the specification gates in
[`tasks.md`](specs/001-arcane-mcp-v1/tasks.md) must be resolved first.

| Branch | Contents |
| --- | --- |
| `main` | Shared specification: contracts, fixtures, task list. No implementation. |
| `typescript-prototype` | An early TypeScript prototype. Historical reference only — its behavior is **not** normative and must not be treated as fact. |

## Pinned Arcane release

The server targets a single pinned Arcane release, recorded in [`spec/PIN`](spec/PIN):

- **Version**: v3.4.0
- **Upstream commit**: `576a007a4c68e72b590921466a7cc4d9bc592f1b`

Vendored, generated artifacts for that release live in [`spec/`](spec/):

- `arcane-openapi.v3.4.0.json` — the official Arcane OpenAPI document
- `arcane-permissions.v3.4.0.json` — operation → required permission mapping
- `arcane-action-permissions.v3.4.0.json` — action-parameter permission overrides

CI verifies that the pin and the vendored artifacts agree (see
`scripts/check-spec.mjs`).

## Repository layout

```
spec/                          Pinned Arcane v3.4.0 API artifacts (vendored, generated)
specs/001-arcane-mcp-v1/       Spec Kit feature: the shared specification
  spec.md                      User stories, requirements, acceptance scenarios
  plan.md, research.md,        Technical context and design decisions
  data-model.md, quickstart.md
  contracts/                   Per-tool and cross-cutting contracts (17 documents)
    *.schema.json              JSON Schemas for canonical results, tool inputs
    fixtures/                  Deterministic conformance fixtures (baseline + edges)
  tasks.md                     Task list with specification gates
```

## Design highlights

- **Read-only by default.** Writes are opt-in via tool presets and explicit
  allow lists; deny always wins; destructive access requires explicit opt-in.
- **Catalogue-driven.** Every tool declares the Arcane `operationId`s it calls and
  the permissions it needs, driving tool registration, preset filtering, and drift
  detection against new Arcane releases.
- **Security-conscious.** Secret redaction (including `.env` values), an audit
  trail of every call, and strict configuration validation are part of the
  contract, not afterthoughts.

Read [`specs/001-arcane-mcp-v1/spec.md`](specs/001-arcane-mcp-v1/spec.md) for the
full specification and
[`specs/001-arcane-mcp-v1/contracts/`](specs/001-arcane-mcp-v1/contracts/) for the
per-tool contracts.

## Checking the specification

The spec-integrity check is dependency-free (Node.js 20+):

```sh
node scripts/check-spec.mjs
```

It verifies that the pin matches the vendored OpenAPI document and fixtures, that
all JSON artifacts parse, that required contract files exist, and that the
conformance fixtures are internally consistent.

## License

MIT — see [LICENSE](LICENSE).
# arcane-mcp

An independent MCP server for [Arcane](https://arcane.com), the self-hosted Docker
management platform. It lets AI clients (Claude Code, claude.ai connectors, and
similar) inspect and — optionally — operate an Arcane instance over the Model
Context Protocol.

**This project is not affiliated with Arcane.**

## Status: specification-first

`main` contains the **shared behavioral specification** and the TypeScript
implementation being built up phase by phase against it. The specification is
implementation-independent; the Phase 1 setup is complete and the specification
gates in [`tasks.md`](specs/001-arcane-mcp-v1/tasks.md) are resolved. There is
no runnable server yet.

| Branch                 | Contents                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `main`                 | Shared specification (contracts, fixtures, task list) plus the TypeScript implementation. No runnable server yet.             |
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
harness/                       Shared conformance harness (runs the fixtures against any variant)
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

## Development

The TypeScript implementation lives on `main` (Phase 1 setup is complete; see
[`tasks.md`](specs/001-arcane-mcp-v1/tasks.md)). Requires Node.js 22.18+ (the locked development dependency graph requires it):

```sh
npm ci
npm run typecheck # tsc --noEmit
npm run lint # eslint
npm run format:check # prettier
npm test # vitest
npm run check-spec # spec-integrity check (dependency-free)
```

The spec-integrity check verifies that the pin matches the vendored OpenAPI
document and fixtures, that all JSON artifacts parse, that required contract
files exist, and that the conformance fixtures are internally consistent. CI
runs all of the above on every push and pull request, plus a production
dependency audit and secret scan.

### Conformance harness

[`harness/`](harness/README.md) runs all 692 shared fixtures against a variant and
writes a conformance report, once per transport:

```sh
npm run build
npm run conformance -- --variant typescript --label ts-dist --transport stdio \
    --out report-stdio.json -- node dist/index.js
```

Its own tests (against a deliberately incomplete stub server) run with `npm test`.

## License

MIT — see [LICENSE](LICENSE).

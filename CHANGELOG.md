# Changelog

All notable changes to `arcane-mcp` will be documented in this file.

## [0.1.0] - Unreleased

### Changed

- Repinned the vendored Arcane specification, permission maps and conformance fixtures from `v3.4.0` to `v3.4.2` (`spec/PIN`, release commit `07b511e`). Arcane v3.4.1 and v3.4.2 made no breaking API changes to the 42 catalogued tools: no routes, methods, parameters, operation IDs or permission strings changed. The only spec additions are the `listToolsImageVersions` route and optional `secretEnvKeys` (container details) and `containerNames` (volume details) response fields, none of which the catalogue uses.

### Added

- Complete 42-tool MCP catalogue (28 read, 12 write, 2 destructive) pinned to Arcane `v3.4.0` (`spec/PIN`).
- Canonical JSON structured results and deterministic human-readable text rendering with UTF-8-safe bounded truncation and startup skeleton budget validation.
- Structured and best-effort secret redaction for logs, Compose content, `.env` values, error responses, and audit records.
- JSON-line audit logging with rotation-safe `AUDIT_LOG_FILE` support and mutation preflight checks.
- `stdio` and stateless Streamable HTTP (`/mcp`, `/healthz`) transports with constant-time Bearer authentication and strict Origin/CORS preflight validation.
- CLI commands: `serve`, `check`, `tools`, `permissions [--environment]`, and `version` / `--version`.
- OpenAPI drift comparator (`src/drift.ts`) and generated permission table (`docs/permissions.md`).
- Multi-architecture native-build `Dockerfile` and zero-published-port `deploy/compose.yaml` + `cloudflared` setup.

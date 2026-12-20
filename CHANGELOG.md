# Changelog

All notable changes to `arcane-mcp` will be documented in this file.

## [0.1.0] - Unreleased

### Added

- Complete 42-tool MCP catalogue (28 read, 12 write, 2 destructive) pinned to Arcane `v3.4.0` (`spec/PIN`).
- Canonical JSON structured results and deterministic human-readable text rendering with UTF-8-safe bounded truncation and startup skeleton budget validation.
- Structured and best-effort secret redaction for logs, Compose content, `.env` values, error responses, and audit records.
- JSON-line audit logging with rotation-safe `AUDIT_LOG_FILE` support and mutation preflight checks.
- `stdio` and stateless Streamable HTTP (`/mcp`, `/healthz`) transports with constant-time Bearer authentication and strict Origin/CORS preflight validation.
- CLI commands: `serve`, `check`, `tools`, `permissions [--environment]`, and `version` / `--version`.
- OpenAPI drift comparator (`src/drift.ts`) and generated permission table (`docs/permissions.md`).
- Multi-architecture native-build `Dockerfile` and zero-published-port `deploy/compose.yaml` + `cloudflared` setup.

# arcane-mcp

Independent Model Context Protocol (MCP) server for the [Arcane](https://github.com/getarcaneapp/arcane) Docker management platform, pinned to Arcane `v3.4.0` (`spec/PIN`).

> **Independent project notice:** This repository is not affiliated with, endorsed by, or maintained by the Arcane project.

## Features

- **42 tools** covering environments, containers, Compose projects, images, volumes, networks, system info, activities, events, and vulnerability summaries.
- **Presets & access control:** `read-only` (28 read tools, default), `operator` (40 read + write tools, zero destructive tools), `full` (42 tools), plus fine-grained `ARCANE_ENABLE` / `ARCANE_DISABLE` (deny wins).
- **Deterministic canonical output & secret redaction:** Structured `structuredContent` + exact human-readable text rendering, UTF-8-safe bounded truncation, `.env` value suppression, and best-effort log/Compose redaction.
- **Structured JSON-line audit logging:** One redacted record per call (including disabled-tool and auth refusals) with rotation-safe `AUDIT_LOG_FILE` support. See [docs/audit.md](docs/audit.md).
- **Dual transports:** `stdio` (default for local Claude Code / desktop clients) and stateless Streamable HTTP (`/mcp`, `/healthz`) with constant-time Bearer auth and strict Origin/CORS preflight checks.

## CLI Commands

```bash
# Print server version and pinned Arcane version (no config or network needed)
node dist/index.js version
node dist/index.js --version

# List enabled tools under current preset / enable / disable config
node dist/index.js tools

# Print sorted union of Arcane API key permissions needed for enabled tools
node dist/index.js permissions
node dist/index.js permissions --environment

# Verify connectivity, Arcane version vs pin, and zero-input enabled read tools
node dist/index.js check

# Start MCP server (stdio or Streamable HTTP)
node dist/index.js serve --stdio
node dist/index.js serve --http
```

## Scoped Arcane API Key Walkthrough

1. Pick your preset (`ARCANE_TOOL_PRESET=read-only` or `operator`) and any `ARCANE_ENABLE` / `ARCANE_DISABLE` overrides.
2. Run `node dist/index.js permissions` to print the exact sorted list of Arcane permissions required (see full table in [docs/permissions.md](docs/permissions.md)).
3. Create an Arcane API key granted only those permissions (optionally scoped to one environment).
4. Run `node dist/index.js check` to verify the key and Arcane version match `spec/PIN`.

## Deploy as an Arcane Compose Project (Cloudflare MCP Portal)

Use [deploy/compose.yaml](deploy/compose.yaml) and [deploy/.env.example](deploy/.env.example) to run `arcane-mcp` alongside `cloudflared` with **no published host ports**:

1. Copy `deploy/.env.example` to `.env` and fill in `ARCANE_URL`, `ARCANE_API_KEY`, `MCP_AUTH_TOKEN`, `MCP_ALLOWED_ORIGINS`, and `CLOUDFLARED_TUNNEL_TOKEN`.
2. Route your Cloudflare Tunnel hostname to `http://arcane-mcp:8080`.
3. In the Cloudflare MCP portal, register the server with **server ID `arcane`** and the `MCP_AUTH_TOKEN` Bearer credential.
    - Tool names intentionally carry **no `arcane_` prefix** so that behind the portal (server ID `arcane`) they publish cleanly as `arcane_project_deploy` and stay within the 64-character Claude composed name budget (FR-035).

## Troubleshooting

- **`Invalid configuration.` on startup:** Check required variables (`ARCANE_URL`, `ARCANE_API_KEY`, and `MCP_AUTH_TOKEN` in HTTP mode unless `MCP_AUTH_DISABLED=true` on loopback), strict boolean spelling (`true`/`false`), and output byte limits.
- **`Arcane server version differs from the pin.`:** Connected Arcane version does not match `spec/PIN` (`v3.4.0`); run `node dist/index.js check` or `version_get`.
- **`403` from Arcane:** The tool response reports the allowlisted missing permission (if identified) without leaking upstream text; re-run `node dist/index.js permissions` and update your Arcane API key.

## Development & Verification

```bash
npm run check-spec
npm run typecheck
npm run lint
npm run format:check
npm run build
npm test
```

Licensed under the [MIT License](LICENSE). See [SECURITY.md](SECURITY.md) for vulnerability reporting and threat model summary.

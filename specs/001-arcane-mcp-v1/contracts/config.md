# Contract: Configuration and CLI

Precedence: environment variables > config file (`ARCANE_CONFIG`, default `/config/arcane-mcp.json`)
> defaults. The JSON config file uses the same keys and string values as the environment variables
below. Unknown file keys and unknown `ARCANE_` or `MCP_` environment settings fail startup.

| Variable | Default | Meaning |
|---|---|---|
| `ARCANE_URL` | (required) | Arcane base URL, e.g. `http://arcane:3552` |
| `ARCANE_API_KEY` | (required) | Scoped Arcane API key; never logged |
| `ARCANE_DEFAULT_ENVIRONMENT` | (none) | Environment ID/name used when a tool gets none |
| `ARCANE_TOOL_PRESET` | `read-only` | `read-only` \| `operator` \| `full` |
| `ARCANE_ENABLE` | (empty) | Comma list of tools or groups to add (e.g. `projects-write,project_destroy`) |
| `ARCANE_DISABLE` | (empty) | Comma list of tools or groups to remove; wins over enable |
| `MCP_TOOL_PREFIX` | (empty) | Optional prefix added to every tool name, e.g. `arcane_` for a client that does not namespace tools. Leave empty behind a Cloudflare portal (it adds `<serverId>_`) |
| `MCP_CONNECTOR_NAME` | `Arcane_MCP` | Connector name used to validate the composed tool-name budget (maximum 16 characters) |
| `MCP_PORTAL_ID` | `arcane` | Cloudflare portal server ID used to validate the tool-name budget (maximum 8 characters; no underscores) |
| `ARCANE_SHOW_ENV_VALUES` | `false` | Deprecated; `.env` values remain redacted even when set to `true` |
| `ARCANE_TLS_INSECURE` | `false` | Skip TLS verification to Arcane (logged as a warning) |
| `ARCANE_DEPLOY_TIMEOUT_S` | `600` | Max wait for deploy/redeploy/pull streams |
| `MCP_TRANSPORT` | `stdio` | `stdio` \| `http` |
| `MCP_HTTP_HOST` | `0.0.0.0` | HTTP bind address; must be `127.0.0.1` when authentication is disabled |
| `MCP_HTTP_PORT` | `8080` | HTTP listen port (container-internal) |
| `MCP_AUTH_TOKEN` | (required for http) | Bearer token clients must send |
| `MCP_AUTH_DISABLED` | `false` | Only honoured when bound to 127.0.0.1; logs a warning |
| `MCP_ALLOWED_ORIGINS` | (empty) | Origin allow-list for browser clients |
| `AUDIT_LOG_FILE` | (none) | Also write audit JSON lines to this file |
| `LOG_LEVEL` | `info` | `debug` never prints secrets either |

CLI:

- `arcane-mcp serve` — start (transport from env)
- `arcane-mcp tools` — list enabled tools with class and group
- `arcane-mcp permissions [--environment <id>]` — print Arcane permission grants needed for the
  enabled tools, one per line, ready to tick in Arcane's API key dialog
- `arcane-mcp check` — connect, report Arcane version vs pin, verify key can call each enabled
  read tool's operation (dry run, read-only)

HTTP endpoints: `POST /mcp` (Streamable HTTP, bearer required), `GET /healthz` (no auth, no detail).

Audit records and diagnostics go to stderr in stdio mode so stdout remains a valid MCP protocol
stream. In HTTP mode, audit records go to stdout; the optional audit file receives records in either
mode. Tool responses may contain best-effort-redacted unstructured content as described in
[tools.md](tools.md); they are not audit or diagnostic records.

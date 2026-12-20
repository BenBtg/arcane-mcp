# Contract: Configuration and CLI

Precedence: environment variables > config file (`ARCANE_CONFIG`, default `/config/arcane-mcp.json`)
> defaults. The JSON config file uses the same keys and string values as the environment variables
below. A missing default file is treated as empty; an explicitly configured file that cannot be
read, malformed JSON, a non-object root, non-string values, unknown file keys and unknown
`ARCANE_` or `MCP_` environment settings fail startup with a safe error.
`ARCANE_CONFIG` is a bootstrap environment setting and is not permitted inside the config file.
`ARCANE_URL` and `ARCANE_API_KEY` must both be present and nonempty. `ARCANE_URL` must be an
absolute HTTP(S) URL with a host and without userinfo, query or fragment; an optional base path
is allowed. Reject invalid or missing values with a fixed safe startup error, without echoing
the URL or key. For each Arcane operation, remove literal trailing slashes from the base URL's
path and append the operation path beginning with `/`, without decoding the base path.
Verify Arcane's TLS certificate by default. When `ARCANE_TLS_INSECURE=true`, emit the fixed
startup diagnostic `TLS certificate verification is disabled for Arcane.` regardless of
`LOG_LEVEL`; do not include certificate contents or endpoint credentials in diagnostics.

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
| `ARCANE_DEPLOY_PROGRESS_ENABLED` | `true` | Include the number of nonterminal progress events, never their arbitrary text |
| `ARCANE_STREAM_LINE_MAX_BYTES` | `65536` | Maximum bytes in one deploy-stream line before reporting an unknown outcome |
| `ARCANE_REQUEST_TIMEOUT_S` | `30` | Timeout for each non-stream Arcane request attempt |
| `ARCANE_GET_RETRIES` | `2` | Maximum additional attempts for a retryable GET |
| `ARCANE_RETRY_BASE_MS` | `200` | Initial GET retry delay in milliseconds |
| `ARCANE_RETRY_MAX_MS` | `2000` | Maximum GET retry delay in milliseconds |
| `ARCANE_LIST_MAX_LIMIT` | `1000` | Maximum caller-requested list page size or per-filter event limit |
| `ARCANE_LIST_MAX_START` | `1000000` | Maximum caller-requested list offset |
| `ARCANE_ACTIVITY_MAX_MESSAGES` | `1000` | Maximum requested activity-message count |
| `ARCANE_LOG_DEFAULT_LINES` | `200` | Default number of recent container-log lines |
| `ARCANE_LOG_MAX_LINES` | `2000` | Configurable upper bound on requested container-log lines |
| `ARCANE_LOG_DOWNLOAD_MAX_BYTES` | `16777216` | Maximum encoded and decoded body bytes accepted from one Arcane container-log download |
| `MCP_TRANSPORT` | `stdio` | `stdio` \| `http` |
| `MCP_HTTP_HOST` | `0.0.0.0` | HTTP bind address; must be `127.0.0.1` when authentication is disabled |
| `MCP_HTTP_PORT` | `8080` | HTTP listen port (container-internal) |
| `MCP_AUTH_TOKEN` | (required for authenticated http) | Bearer token clients must send |
| `MCP_AUTH_DISABLED` | `false` | Only honoured when bound to 127.0.0.1; logs a warning |
| `MCP_ALLOWED_ORIGINS` | (empty) | Comma-separated exact HTTP(S) origins permitted for browser clients; empty permits no Origin |
| `MCP_OUTPUT_MAX_BYTES` | `1048576` | Configurable upper bound on per-response representation limits |
| `MCP_LOG_OUTPUT_BYTES` | `262144` | Maximum UTF-8 bytes for each text and canonical structured representation of a container-log result |
| `MCP_TOOL_OUTPUT_BYTES` | `262144` | Maximum UTF-8 bytes for each text and canonical structured representation of another tool result |
| `MCP_LOG_TRUNCATION` | `newest` | Log text retained when the byte limit truncates it: `newest` \| `oldest` |
| `MCP_TOOL_TRUNCATION` | `oldest` | Other result text retained when the byte limit truncates it: `oldest` \| `newest` |
| `AUDIT_LOG_FILE` | (none) | Also write audit JSON lines to this file |
| `LOG_LEVEL` | `info` | `debug` never prints secrets either |

The user selected 256 KiB as the default for log and other MCP text responses, and specified that
these limits must be configurable rather than hard-coded. The same per-representation defaults
apply to canonical structured results under the shared result contract.

Byte and line limits must be positive finite integers; the two per-response limits cannot exceed
`MCP_OUTPUT_MAX_BYTES`, and `ARCANE_LOG_DEFAULT_LINES` cannot exceed `ARCANE_LOG_MAX_LINES`.
There is no unlimited setting. The upper bounds are themselves configurable, not immutable
product limits. Reject invalid configurations at startup, including limits too small to contain
the mandatory notices and structured envelope. The representations and byte measurement are
specified in [canonical-result.md](canonical-result.md). These controls do not disable redaction
or alter Arcane's stored logs.
Request timeouts, list limits and activity-message limits are positive finite integers;
`ARCANE_LIST_MAX_START`, `ARCANE_GET_RETRIES` and retry delays may also be zero. The stream-line
limit is a positive finite integer. The retry maximum delay cannot be less than the base delay.
Numeric configuration values are nonempty ASCII decimal digits only, with leading zeros permitted;
reject signs, whitespace, fractions and exponent notation. Reject integers outside the interoperable
JSON safe-integer range. `MCP_HTTP_PORT` must be between 1 and 65535 inclusive. All defaults and
other upper bounds in this table are operator-configurable.
Boolean values are exactly `true` or `false`, and enum values are case-sensitive. For
`ARCANE_ENABLE` and `ARCANE_DISABLE`, split on commas, trim ASCII spaces and tabs around each
entry, and remove duplicates. An entirely empty value selects no entries; reject empty entries
within a nonempty value and reject unknown tool or group names.
Before publishing discovery metadata, reject a nonempty `MCP_TOOL_PREFIX` containing any nonempty
configured Arcane API key or MCP bearer token as an exact substring. Emit only a fixed safe startup
error, never the prefix or credential. This check does not scan fixed catalogue names.
Validate name budgets at startup against every enabled tool. The connector is 1–16 ASCII
letters, digits, underscores or hyphens; the portal ID is 1–8 ASCII letters, digits or hyphens.
The optional tool prefix contains only ASCII letters, digits, underscores or hyphens. The
published tool name is the prefix immediately followed by the bare catalogue name. It must be
at most 40 characters, and `mcp__<connector>__<portal>_<published tool name>` must be at most
64 characters. Fail startup with a fixed safe error on invalid characters or a budget violation,
without echoing the configured values. These ASCII lengths are character counts and byte counts.
Configuration changes require a restart; running servers do not reload their tool set.

For `serve`, after configuration validation and before accepting calls, attempt the non-mutating `getVersion`
request using the normal GET timeout and retry rules, even if `version_get` is disabled. Compare
its `currentVersion` with the pin. A mismatch emits the fixed diagnostic
`Arcane server version differs from the pin.`; a failed, malformed or unavailable version response
emits `Arcane server version could not be checked.`. Neither condition prevents serving. Do not
include upstream version strings, response bodies, credentials or exception text in these
diagnostics; emit the warning regardless of `LOG_LEVEL`. This startup check is not a tool
invocation and does not produce a tool-call audit.
`version_get` and the CLI `check` command still perform their own documented diagnostics.

CLI:

- `arcane-mcp serve` — start (transport from env)
- `arcane-mcp version` (also `arcane-mcp --version`) — print the server's own version and the
  pinned Arcane version from `spec/PIN` (e.g. `arcane-mcp 0.1.0 (Arcane pin v3.4.2)`), then exit 0.
  It works without configuration, does not contact Arcane, writes no audit record and prints no
  secrets. This is the "version output" required by FR-001.
- `arcane-mcp tools` — list enabled tools with class and group
- `arcane-mcp permissions [--environment <id>]` — print Arcane permission grants needed for the
  enabled tools, one per line, ready to tick in Arcane's API key dialog
- `arcane-mcp check` — connect, report Arcane version vs pin, and call enabled read tools whose
  input schemas have no required properties, using empty input. Never call write or destructive
  tools. Report each other enabled read tool as `not-checked` because it requires caller-supplied
  input; do not infer that its permissions work. A version mismatch is a warning. Exit 1 for a
  failed attempted check, 2 when none failed but any enabled read was not checked, and 0 only
  when all enabled read tools were checked successfully. Apply ordinary redaction and audit rules
  to calls; do not print raw upstream responses. Obtain version diagnostics using the `getVersion`
  and `getEnvironmentVersion` reads even if `version_get` is disabled, following normal environment
  resolution. If `version_get` is enabled, reuse that diagnostic result for its check instead of
  repeating those requests and audit that check as one tool call, including on failure. If it is
  disabled, the internal diagnostic is not a tool invocation and has no tool-call audit. A failed
  version diagnostic is a failed attempted check.

HTTP endpoints: `POST /mcp` (Streamable HTTP, bearer required unless the loopback-only opt-out is
enabled), `GET /healthz` (no auth, no detail), and CORS preflight `OPTIONS /mcp`.

### HTTP bearer authentication

When HTTP authentication is enabled, `MCP_AUTH_TOKEN` is required and must match the RFC 6750
`b64token` grammar `[A-Za-z0-9._~+/-]+=*` as a whole. Reject an invalid token at startup with a
fixed safe error. After the Origin gate, authenticate an MCP POST using exactly one Authorization field:
the case-insensitive scheme `Bearer`, one or more ASCII spaces, and the exact configured token,
with no comma-combined credentials or extra material. Compare the token in constant time.
Reject missing, malformed, duplicate or incorrect credentials with HTTP 401 and
`WWW-Authenticate: Bearer`; do not dispatch MCP or echo credentials. Emit a fixed safe diagnostic
without credential or arbitrary header content. The explicit `MCP_AUTH_DISABLED=true` opt-out
is valid only with `MCP_HTTP_HOST=127.0.0.1`; an invalid bind fails startup.

### HTTP Origin and CORS

Origin is not authentication: an accepted Origin never bypasses bearer authentication or the
loopback-only authentication opt-out. `/healthz` remains unauthenticated. Apply the following
Origin gate to all HTTP requests, including `/healthz` and preflight, before invoking MCP:

- Parse `MCP_ALLOWED_ORIGINS` as a comma-separated list, trimming ASCII spaces and tabs around
  entries and removing duplicates. The empty string permits no Origin-bearing request. Reject empty
  entries in a nonempty list, wildcards, `null`, and entries other than one ASCII serialized
  `http` or `https` origin with host and optional port, without userinfo, path, query or fragment.
  Also reject any entry containing a nonempty configured Arcane API key or MCP bearer token as an
  exact substring, so an allowed Origin cannot reflect a known credential.
  Invalid settings fail startup with a fixed safe error, without echoing their contents.
- A request with no Origin passes this gate and still follows the endpoint's usual authentication
  rules. A request with one Origin passes only when it is a single valid origin exactly equal,
  byte for byte and case-sensitively, to a configured entry after HTTP header optional whitespace
  is removed. Do not normalize schemes, host spelling, default ports or trailing slashes.
  Reject `null`, malformed, multiple or comma-combined Origin values. Deny a failed gate with
  HTTP 403 and an empty body, without an MCP invocation, Arcane request, tool-call audit record,
  reflected Origin, credential or arbitrary request text.
- Include `Origin` in the `Vary` response field. For a non-preflight request with an accepted
  Origin, include `Access-Control-Allow-Origin` with exactly that origin, including on an
  authentication failure; never return `*` or reflect a rejected value.
- A preflight is an `OPTIONS /mcp` request with one accepted Origin and
  `Access-Control-Request-Method: POST`. Its optional comma-separated
  `Access-Control-Request-Headers` names are HTTP tokens, compared case-insensitively after
  trimming ASCII spaces and tabs; all must be from `accept`, `authorization`, `content-type`,
  `mcp-protocol-version` and `mcp-session-id`. Reject malformed or empty list entries, multiple
  request-method values, unsupported methods and unsupported headers with HTTP 403 and an empty
  body. A preflight without Origin is also rejected. Invalid preflights do not receive
  `Access-Control-Allow-Origin`. All preflight responses also include
  `Access-Control-Request-Method` and `Access-Control-Request-Headers` in `Vary`.
- A valid preflight returns HTTP 204 with an empty body, `Access-Control-Allow-Origin` set to the
  matched Origin, `Access-Control-Allow-Methods: POST`, and `Access-Control-Allow-Headers` set to
  `accept, authorization, content-type, mcp-protocol-version, mcp-session-id`. It requires no bearer
  token and invokes neither MCP nor Arcane and exposes no protected data. Ordinary requests,
  including the subsequent POST, still require their normal authorization.

Audit records and diagnostics go to stderr in stdio mode so stdout remains a valid MCP protocol
stream. In HTTP mode, audit records go to stdout; the optional audit file receives records in either
mode. Startup and append failures follow [audit.md](audit.md). Tool responses may contain
best-effort-redacted unstructured content as described in
[tools.md](tools.md); they are not audit or diagnostic records.

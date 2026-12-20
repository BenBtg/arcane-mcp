# arcane-mcp

<p align="center">
  <a href="https://github.com/getarcaneapp/arcane"><img src="https://raw.githubusercontent.com/getarcaneapp/arcane/a7554760a387f35f7e9a86a0b79ec8e8155d99e6/.github/assets/img/arcane-full-trace-fill.svg" alt="Arcane" width="320" /></a>
</p>

<p align="center">
  <strong>Let your AI assistant inspect and operate Arcane-managed Docker hosts through the Model Context Protocol, safely and on a least-privilege footing.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
  <a href="spec/PIN"><img src="https://img.shields.io/badge/Arcane-v3.4.2%20pinned-2496ED" alt="Pinned to Arcane v3.4.2" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/node-%3E%3D22.18-339933" alt="Node.js 22.18 or newer" /></a>
  <a href="https://modelcontextprotocol.io"><img src="https://img.shields.io/badge/protocol-MCP-black" alt="Model Context Protocol" /></a>
</p>

<p align="center">
  <a href="#what-is-this">What is this?</a> &bull;
  <a href="#quick-start">Quick Start</a> &bull;
  <a href="#presets--tool-filtering">Presets</a> &bull;
  <a href="#all-42-tools">All 42 Tools</a> &bull;
  <a href="#configuration">Configuration</a> &bull;
  <a href="#cli-commands">CLI</a> &bull;
  <a href="#safety--security">Safety</a> &bull;
  <a href="#troubleshooting">Troubleshooting</a>
</p>

---

> **Independent project notice:** `arcane-mcp` is an independent project. It is not affiliated with, endorsed by, or maintained by [Arcane](https://github.com/getarcaneapp/arcane) or its maintainers, and it talks to Arcane only through Arcane's public API.

## What is this?

`arcane-mcp` is a Model Context Protocol (MCP) server for the [Arcane](https://github.com/getarcaneapp/arcane) Docker management platform. Once connected, an MCP client such as Claude Desktop or Claude Code can answer questions about your environments, containers, Compose projects, images, volumes and networks, and, if you allow it, deploy and restart things for you.

It is built specification-first against one Arcane release, `v3.4.2` (recorded in [`spec/PIN`](spec/PIN)), and exposes a deliberately curated set of **42 tools**: 28 read-only, 12 non-destructive writes, and 2 destructive operations.

Things you can ask once it is connected:

> "Which containers are unhealthy right now?"
>
> "Show me the last 100 log lines from the `api` container, and tell me if anything errored."
>
> "What does the Compose file for the `monitoring` project look like?"
>
> "Are any images or projects due for an update?"
>
> "Pull the latest images and redeploy the `docs` project."

### Architecture

```mermaid
flowchart LR
    subgraph Local["Local / optional alternative (stdio)"]
        LC["Claude Desktop or Claude Code<br/>(when Arcane is reachable directly,<br/>e.g. LAN/Tailscale/HTTPS)"]
    end

    subgraph Remote["Typical / recommended: remote via Cloudflare MCP Portal (Streamable HTTP)"]
        RC["Claude Desktop, Claude.ai, Claude Code,<br/>or other remote MCP clients"]
        CF["Cloudflare MCP Portal /<br/>cloudflared tunnel<br/>(no published host ports)"]
        RC -->|"HTTPS"| CF
    end

    subgraph Server["arcane-mcp (dist/index.js)"]
        STDIO["serve --stdio"]
        HTTP["serve --http<br/>POST /mcp with Bearer MCP_AUTH_TOKEN<br/>Origin allowlist check<br/>GET /healthz"]
        FILTER["Tool registration and filter<br/>read-only: 28 tools (default)<br/>operator: 40 tools<br/>full: 42 tools<br/>plus ARCANE_ENABLE / ARCANE_DISABLE"]
        PIPE["Tool execution pipeline"]
        CLIENT["Arcane HTTP client<br/>X-API-Key header<br/>per-client TLS settings<br/>retries for GET only"]
        STDIO --> FILTER
        HTTP --> FILTER
        FILTER --> PIPE
        PIPE --> CLIENT
    end

    ARCANE["Arcane v3.4.2 API<br/>(pinned in spec/PIN)"]

    LC -->|"stdin / stdout"| STDIO
    CF -->|"http://arcane-mcp:8080"| HTTP
    CLIENT -->|"HTTPS or HTTP"| ARCANE
```

### Why arcane-mcp?

| Concern                 | How arcane-mcp handles it                                                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Least privilege**     | Starts in the `read-only` preset (28 tools). The `permissions` command prints exactly which Arcane API key permissions the enabled tools need, so you can mint a narrowly scoped key.     |
| **Destructive actions** | `project_destroy` and `container_delete` are only available in the `full` preset or when explicitly added with `ARCANE_ENABLE`.                                                           |
| **Secrets**             | `.env` values are always withheld, configured keys and tokens are stripped from results and audit records, and logs and Compose files get best-effort redaction with a warning.           |
| **Predictable output**  | Every result returns machine-readable `structuredContent` plus a deterministic text rendering, both capped at configurable UTF-8 byte limits.                                             |
| **Accountability**      | One redacted JSON-line audit record per tool call, including calls refused because a tool is disabled or HTTP auth failed.                                                                |
| **Version safety**      | Checks the connected Arcane version against the `v3.4.2` pin at startup and in `check`.                                                                                                   |
| **Remote access**       | Stateless Streamable HTTP with constant-time Bearer authentication and strict Origin/CORS checks, designed to sit behind a Cloudflare Tunnel and MCP portal with no published host ports. |

## Quick Start

### Prerequisites

- **Node.js 22.18 or newer** (`engines` in [`package.json`](package.json)).
- A running **Arcane `v3.4.2`** instance reachable from the machine or container that runs `arcane-mcp`.
- An **Arcane API key**. A scoped key is recommended; see [Scoped Arcane API Key Walkthrough](#scoped-arcane-api-key-walkthrough).

### 1. Build

```bash
git clone https://github.com/BenBtg/arcane-mcp.git
cd arcane-mcp
npm ci && npm run build
```

### 2. Preflight check

```bash
ARCANE_URL="https://arcane.example.com" \
ARCANE_API_KEY="your-scoped-api-key" \
node dist/index.js check
```

`check` is read-only. It confirms the configuration, compares the Arcane version with the pin, and calls each enabled read tool that needs no input. Exit code `0` means everything checked passed, `1` means something failed, and `2` means some read tools need resource IDs and were not checked.

### 3. Connect a local MCP client (stdio)

The server is started with the `serve` command. `serve --stdio` selects stdio explicitly; plain `serve` uses whatever `MCP_TRANSPORT` is set to (default `stdio`).

<details>
<summary><strong>Claude Desktop</strong></summary>

Add this to your Claude Desktop MCP configuration (`claude_desktop_config.json`), using the absolute path to your clone:

```json
{
    "mcpServers": {
        "arcane": {
            "command": "node",
            "args": ["/absolute/path/to/arcane-mcp/dist/index.js", "serve", "--stdio"],
            "env": {
                "ARCANE_URL": "https://arcane.example.com",
                "ARCANE_API_KEY": "your-scoped-api-key",
                "ARCANE_TOOL_PRESET": "read-only"
            }
        }
    }
}
```

</details>

<details>
<summary><strong>Claude Code</strong></summary>

Run this in your own terminal rather than pasting the API key into a chat:

```bash
claude mcp add --scope user --transport stdio \
  --env ARCANE_URL=https://arcane.example.com \
  --env ARCANE_API_KEY=your-scoped-api-key \
  --env ARCANE_TOOL_PRESET=read-only \
  arcane -- node /absolute/path/to/arcane-mcp/dist/index.js serve --stdio
```

</details>

### 4. Deploy as a container behind a Cloudflare MCP Portal

[`deploy/compose.yaml`](deploy/compose.yaml) pulls the prebuilt multi-arch image `ghcr.io/benbtg/arcane-mcp` (published by `.github/workflows/docker.yml` on pushes to `main` and `v*` tags) and runs `arcane-mcp` (Streamable HTTP on port `8080` by default) next to `cloudflared` on a private network, with **no published host ports**. The `arcane-mcp` container runs read-only with `no-new-privileges` and drops all Linux capabilities (`cap_drop: [ALL]`).

1. Copy [`deploy/.env.example`](deploy/.env.example) to `deploy/.env` and fill in `ARCANE_URL`, `ARCANE_API_KEY`, `MCP_AUTH_TOKEN`, `MCP_ALLOWED_ORIGINS` and `CLOUDFLARED_TUNNEL_TOKEN`. Optionally set `ARCANE_MCP_VERSION` to pin an image tag (default `latest`) and `MCP_HTTP_PORT` to change the listen port (default `8080`, e.g. `3000`).
2. Start the stack from the `deploy/` directory:
    ```bash
    cd deploy
    docker compose pull
    docker compose up -d
    ```
3. In Cloudflare, route your tunnel hostname to `http://arcane-mcp:8080` (or `http://arcane-mcp:<MCP_HTTP_PORT>` if you changed the port).
4. In the Cloudflare MCP portal, register the server with **server ID `arcane`** and the `MCP_AUTH_TOKEN` Bearer credential.

```mermaid
flowchart LR
    PORTAL["Claude Desktop, Claude.ai, Claude Code,<br/>or other remote MCP clients"] -->|"HTTPS"| EDGE["Cloudflare MCP Portal /<br/>cloudflared tunnel<br/>(server ID arcane)"]
    subgraph Stack["deploy/compose.yaml: private network, no published host ports"]
        CFD["cloudflared"]
        MCP["arcane-mcp container<br/>multi-arch image (amd64, arm64)<br/>read-only, no-new-privileges, cap_drop ALL<br/>POST /mcp and GET /healthz on port 8080"]
        CFD -->|"http://arcane-mcp:8080<br/>Bearer MCP_AUTH_TOKEN"| MCP
    end
    EDGE --> CFD
    MCP -->|"X-API-Key"| ARC["Arcane v3.4.2"]
```

Tool names deliberately have **no `arcane_` prefix**. Behind a portal with server ID `arcane`, the portal adds the prefix itself, so `project_deploy` is published as `arcane_project_deploy` and the composed Claude tool name stays within its 64-character limit. Only set `MCP_TOOL_PREFIX` for a client that does not namespace tools itself.

## Presets & Tool Filtering

| Preset (`ARCANE_TOOL_PRESET`) | Classes included           | Tools |
| ----------------------------- | -------------------------- | ----- |
| `read-only` _(default)_       | read                       | 28    |
| `operator`                    | read + write               | 40    |
| `full`                        | read + write + destructive | 42    |

Fine-tune either way with comma-separated lists of tool names or group names:

- `ARCANE_ENABLE`: add tools on top of the preset, e.g. `ARCANE_ENABLE=projects-write` or `ARCANE_ENABLE=project_destroy`.
- `ARCANE_DISABLE`: remove tools or groups. **Deny wins** over enable.

Groups you can use as selectors: `environments`, `containers`, `projects`, `images`, `volumes`, `networks`, `system`, `activities`, `vulnerabilities`, `projects-write`, `containers-write`, `projects-destroy`, `containers-destroy`.

Run `node dist/index.js tools` to see the effective enabled set for your configuration. Disabled tools are not listed to clients, and a call to one is refused and audited.

## All 42 Tools

<details>
<summary><strong>Show all 42 tools by category</strong></summary>

Required Arcane permissions for every tool are listed in [`docs/permissions.md`](docs/permissions.md).

### Environments (read)

| Tool               | Description                             |
| ------------------ | --------------------------------------- |
| `environment_list` | List visible Arcane environments.       |
| `environment_get`  | Get details for one Arcane environment. |

### Containers (read)

| Tool                  | Description                                                   |
| --------------------- | ------------------------------------------------------------- |
| `container_list`      | List containers in an environment.                            |
| `container_get`       | Inspect one container.                                        |
| `container_counts`    | Get container status counts.                                  |
| `container_processes` | List running processes inside a container (safe fields only). |
| `container_logs`      | Return recent redacted container log lines.                   |

### Compose Projects (read)

| Tool              | Description                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `project_list`    | List Compose projects.                                                                     |
| `project_get`     | Inspect one Compose project.                                                               |
| `project_compose` | Read Compose content (best-effort redacted) and `.env` key names (values always redacted). |
| `project_runtime` | Get runtime service counts and statuses for a project.                                     |
| `project_counts`  | Get Compose project status counts.                                                         |
| `project_updates` | Check image update status for a project.                                                   |

### Images, Volumes & Networks (read)

| Tool                   | Description                                          |
| ---------------------- | ---------------------------------------------------- |
| `image_list`           | List Docker images.                                  |
| `image_get`            | Inspect one Docker image.                            |
| `image_update_summary` | Summarise available image updates in an environment. |
| `volume_list`          | List Docker volumes.                                 |
| `volume_get`           | Inspect one Docker volume.                           |
| `volume_usage`         | Inspect usage details for one Docker volume.         |
| `network_list`         | List Docker networks.                                |
| `network_get`          | Inspect one Docker network.                          |

### System, Activity & Vulnerabilities (read)

| Tool                    | Description                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `version_get`           | Get the Arcane server (and optional environment) version compared with the `v3.4.2` pin. |
| `system_docker_info`    | Get Docker daemon info for an environment.                                               |
| `system_disk_usage`     | Get the Docker disk usage breakdown.                                                     |
| `activity_list`         | List recent activities.                                                                  |
| `activity_get`          | Inspect one activity record.                                                             |
| `event_list`            | List recent events.                                                                      |
| `vulnerability_summary` | Get environment vulnerability summary counts.                                            |

### Compose Projects (write, `operator` and `full`)

| Tool               | Description                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `project_create`   | Create a Compose project via multipart upload and read it back.                                |
| `project_update`   | Update a Compose project with optimistic concurrency (`expectedComposeHash`) and read it back. |
| `project_deploy`   | Deploy (`up`) a project and read back runtime state.                                           |
| `project_redeploy` | Redeploy a project and read back runtime state.                                                |
| `project_pull`     | Pull images for a project and read back runtime state.                                         |
| `project_down`     | Stop and remove a project's containers while keeping the project.                              |
| `project_restart`  | Restart all or selected services in a project.                                                 |

### Containers (write, `operator` and `full`)

| Tool                 | Description                                   |
| -------------------- | --------------------------------------------- |
| `container_start`    | Start a container and read back its state.    |
| `container_stop`     | Stop a container and read back its state.     |
| `container_restart`  | Restart a container and read back its state.  |
| `container_redeploy` | Redeploy a container and read back its state. |
| `container_create`   | Create a container and read back its state.   |

### Destructive (`full` only, unless added with `ARCANE_ENABLE`)

| Tool               | Description                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `project_destroy`  | Permanently destroy a Compose project (`removeFiles` and `removeVolumes` default to `false`).                         |
| `container_delete` | Permanently delete a container (`force` and `volumes` default to `false`; warns if the container is project-managed). |

</details>

## Configuration

Configuration comes from environment variables, then an optional JSON config file (`ARCANE_CONFIG`, default `/config/arcane-mcp.json`), then defaults. The file uses the same keys and string values as the environment variables. Unknown keys, malformed values, and invalid booleans or enums fail startup with a fixed error that never echoes the configured value. Booleans must be exactly `true` or `false`.

### Arcane connection

| Variable                     | Required | Default                   | Description                                                                                         |
| ---------------------------- | -------- | ------------------------- | --------------------------------------------------------------------------------------------------- |
| `ARCANE_URL`                 | Yes      | none                      | Arcane base URL, e.g. `http://arcane:3552`. Absolute HTTP(S) URL; an optional base path is allowed. |
| `ARCANE_API_KEY`             | Yes      | none                      | Arcane API key, sent as `X-API-Key`. Never logged.                                                  |
| `ARCANE_DEFAULT_ENVIRONMENT` | No       | none                      | Environment ID or name used when a tool call does not name one.                                     |
| `ARCANE_TLS_INSECURE`        | No       | `false`                   | Skip TLS certificate verification to Arcane. Prints a startup warning.                              |
| `ARCANE_CONFIG`              | No       | `/config/arcane-mcp.json` | Path to the JSON config file (bootstrap setting; not allowed inside the file).                      |

### Tools and naming

| Variable                 | Required | Default      | Description                                                                                      |
| ------------------------ | -------- | ------------ | ------------------------------------------------------------------------------------------------ |
| `ARCANE_TOOL_PRESET`     | No       | `read-only`  | `read-only`, `operator` or `full`.                                                               |
| `ARCANE_ENABLE`          | No       | empty        | Comma-separated tools or groups to add.                                                          |
| `ARCANE_DISABLE`         | No       | empty        | Comma-separated tools or groups to remove; wins over `ARCANE_ENABLE`.                            |
| `MCP_TOOL_PREFIX`        | No       | empty        | Optional prefix added to every tool name. Leave empty behind a Cloudflare portal.                |
| `MCP_CONNECTOR_NAME`     | No       | `Arcane_MCP` | Connector name used to check the composed tool-name length (max 16 characters).                  |
| `MCP_PORTAL_ID`          | No       | `arcane`     | Portal server ID used to check the composed tool-name length (max 8 characters, no underscores). |
| `ARCANE_SHOW_ENV_VALUES` | No       | `false`      | Deprecated. `.env` values stay redacted even when set to `true`.                                 |

### Transport and HTTP security

| Variable              | Required                   | Default   | Description                                                                                  |
| --------------------- | -------------------------- | --------- | -------------------------------------------------------------------------------------------- |
| `MCP_TRANSPORT`       | No                         | `stdio`   | `stdio` or `http`. `serve --stdio` / `serve --http` override it.                             |
| `MCP_HTTP_HOST`       | No                         | `0.0.0.0` | HTTP bind address. Must be `127.0.0.1` when authentication is disabled.                      |
| `MCP_HTTP_PORT`       | No                         | `8080`    | HTTP listen port.                                                                            |
| `MCP_AUTH_TOKEN`      | In authenticated HTTP mode | none      | Bearer token clients must send.                                                              |
| `MCP_AUTH_DISABLED`   | No                         | `false`   | Disable HTTP authentication. Only honoured on `127.0.0.1`; prints a warning.                 |
| `MCP_ALLOWED_ORIGINS` | No                         | empty     | Comma-separated exact HTTP(S) origins allowed for browser clients. Empty allows no `Origin`. |

### Timeouts, retries and limits

| Variable                         | Required | Default    | Description                                                                        |
| -------------------------------- | -------- | ---------- | ---------------------------------------------------------------------------------- |
| `ARCANE_REQUEST_TIMEOUT_S`       | No       | `30`       | Timeout for each non-stream Arcane request attempt.                                |
| `ARCANE_GET_RETRIES`             | No       | `2`        | Additional attempts for a retryable GET.                                           |
| `ARCANE_RETRY_BASE_MS`           | No       | `200`      | Initial GET retry delay in milliseconds.                                           |
| `ARCANE_RETRY_MAX_MS`            | No       | `2000`     | Maximum GET retry delay in milliseconds.                                           |
| `ARCANE_DEPLOY_TIMEOUT_S`        | No       | `600`      | Maximum wait for deploy, redeploy and pull streams.                                |
| `ARCANE_DEPLOY_PROGRESS_ENABLED` | No       | `true`     | Include the count of non-terminal progress events (never their text).              |
| `ARCANE_STREAM_LINE_MAX_BYTES`   | No       | `65536`    | Maximum bytes in one deploy-stream line before the outcome is reported as unknown. |
| `ARCANE_LIST_MAX_LIMIT`          | No       | `1000`     | Maximum list page size or per-filter event limit a caller may request.             |
| `ARCANE_LIST_MAX_START`          | No       | `1000000`  | Maximum list offset a caller may request.                                          |
| `ARCANE_ACTIVITY_MAX_MESSAGES`   | No       | `1000`     | Maximum activity-message count a caller may request.                               |
| `ARCANE_LOG_DEFAULT_LINES`       | No       | `200`      | Default number of recent container-log lines.                                      |
| `ARCANE_LOG_MAX_LINES`           | No       | `2000`     | Upper bound on requested container-log lines.                                      |
| `ARCANE_LOG_DOWNLOAD_MAX_BYTES`  | No       | `16777216` | Maximum bytes accepted from one container-log download.                            |
| `MCP_OUTPUT_MAX_BYTES`           | No       | `1048576`  | Upper bound on the per-response limits below.                                      |
| `MCP_LOG_OUTPUT_BYTES`           | No       | `262144`   | Byte limit for each text and structured representation of a container-log result.  |
| `MCP_TOOL_OUTPUT_BYTES`          | No       | `262144`   | Byte limit for each text and structured representation of any other tool result.   |
| `MCP_LOG_TRUNCATION`             | No       | `newest`   | Which end of log text to keep when truncated: `newest` or `oldest`.                |
| `MCP_TOOL_TRUNCATION`            | No       | `oldest`   | Which end of other result text to keep when truncated: `oldest` or `newest`.       |

### Logging and audit

| Variable         | Required | Default | Description                                                       |
| ---------------- | -------- | ------- | ----------------------------------------------------------------- |
| `AUDIT_LOG_FILE` | No       | none    | Also append audit JSON lines to this file (rotation-safe).        |
| `LOG_LEVEL`      | No       | `info`  | `debug`, `info`, `warn` or `error`. `debug` never prints secrets. |

## CLI Commands

| Command                                        | Purpose                                                                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node dist/index.js version` (or `--version`)  | Print the server version and pinned Arcane version. Needs no configuration or network.                                                                        |
| `node dist/index.js tools`                     | List the tools enabled by the current preset and overrides, with group and class.                                                                             |
| `node dist/index.js permissions`               | Print the sorted union of Arcane permissions the enabled tools need.                                                                                          |
| `node dist/index.js permissions --environment` | Same, limited to environment-scoped permissions.                                                                                                              |
| `node dist/index.js check`                     | Read-only preflight: configuration, Arcane version vs pin, and enabled read tools that need no input. Exit `0` pass, `1` failure, `2` some reads not checked. |
| `node dist/index.js serve [--stdio\|--http]`   | Start the MCP server.                                                                                                                                         |

### Scoped Arcane API Key Walkthrough

1. Choose a preset (`ARCANE_TOOL_PRESET=read-only` or `operator`) and any `ARCANE_ENABLE` / `ARCANE_DISABLE` overrides.
2. Run `node dist/index.js permissions` to print exactly the Arcane permissions those tools need (full mapping in [`docs/permissions.md`](docs/permissions.md)).
3. In Arcane, create an API key granted only those permissions, optionally scoped to a single environment.
4. Run `node dist/index.js check` to confirm the key works and the Arcane version matches `spec/PIN`.

## Safety & Security

- **Preset guardrails:** The default `read-only` preset registers only the 28 read tools. Destructive tools need `full` or an explicit `ARCANE_ENABLE`.
- **`.env` suppression and secret redaction:** `.env` values are always withheld (only key names are shown). The configured `ARCANE_API_KEY` and `MCP_AUTH_TOKEN` are stripped from results and audit records. Container logs and Compose content get best-effort redaction and always carry a `best-effort` warning.
- **No upstream error leakage:** Arcane error bodies are only scanned for known permission names; arbitrary upstream messages are never returned or logged.
- **Audit log:** One compact, redacted JSON-line record per tool call, including refused calls to disabled tools and HTTP authentication refusals. Records go to `stderr` in stdio mode and `stdout` in HTTP mode, plus `AUDIT_LOG_FILE` if set. See [`docs/audit.md`](docs/audit.md).
- **HTTP hardening:** Streamable HTTP is stateless and requires a constant-time Bearer token check. Authentication can only be disabled on loopback. `Origin` headers are checked against an exact allowlist with no wildcards.
- **Retries:** Only GET requests are retried (on connection failures, timeouts and HTTP 429/502/503/504). Writes are never retried automatically.

### How a tool call is handled

The same pipeline serves MCP `tools/call` requests and the read-only tools that the `check` command runs. The `tools` and `permissions` commands only resolve the enabled set and never call Arcane.

```mermaid
flowchart TD
    SERVE["serve: MCP tools/call"] --> EN{"Tool known and<br/>enabled?"}
    CHECK["check: enabled read tools<br/>that need no input"] --> EN
    EN -->|"No"| REFUSED["Refuse with errorKind disabled"]
    REFUSED --> REFAUDIT["Audit record<br/>with outcome refused"]
    EN -->|"Yes"| SCHEMA{"Arguments match the<br/>input schema and<br/>path segment rules?"}
    SCHEMA -->|"No"| INVALID["Error: errorKind validation"]
    SCHEMA -->|"Yes"| PRE{"Write or<br/>destructive tool?"}
    PRE -->|"Yes"| AUDPRE{"Audit log<br/>writable?"}
    AUDPRE -->|"No"| STOP["Stop before mutating Arcane"]
    AUDPRE -->|"Yes"| CALL["Call the Arcane v3.4.2 API<br/>via the tool handler"]
    PRE -->|"No"| CALL
    CALL --> REDACT["Suppress .env values and redact<br/>known secrets; best-effort redaction<br/>for container logs and Compose content"]
    INVALID --> REDACT
    REDACT --> AUDIT["Write one redacted<br/>JSON-line audit record"]
    AUDIT --> BOUND["Apply the UTF-8 byte cap<br/>with newest or oldest truncation"]
    REFAUDIT --> BOUND
    STOP --> BOUND
    BOUND --> OUT["MCP result: deterministic text<br/>plus structuredContent"]
```

## Troubleshooting

- **`Invalid configuration.` on startup:** Check that `ARCANE_URL` and `ARCANE_API_KEY` are set (plus `MCP_AUTH_TOKEN` in HTTP mode unless `MCP_AUTH_DISABLED=true` on loopback), that booleans are spelled `true`/`false`, that tool and group names in `ARCANE_ENABLE`/`ARCANE_DISABLE` are valid, and that the output byte limits are consistent.
- **`Arcane server version differs from the pin.`:** The connected Arcane version is not `v3.4.2`. Run `node dist/index.js check` or call `version_get`.
- **`TLS certificate verification is disabled for Arcane.`:** `ARCANE_TLS_INSECURE=true` is set. Prefer a trusted certificate where possible.
- **`403` from Arcane:** The response names the missing permission when it can identify one, without leaking upstream text. Re-run `node dist/index.js permissions` and update the Arcane API key.
- **Client reports the server exited immediately:** Make sure the client command includes `serve` (for example `serve --stdio`).

## Development & Verification

```bash
npm run check-spec
npm run typecheck
npm run lint
npm run format:check
npm run build
npm test
```

The shared, language-neutral conformance harness lives in [`harness/`](harness/README.md):

```bash
npm run build
node harness/run.mjs --variant typescript --label ts-dist --transport stdio --out report-stdio.json -- node dist/index.js
```

The specification, contracts and fixtures are under [`specs/001-arcane-mcp-v1/`](specs/001-arcane-mcp-v1/), and the pinned Arcane OpenAPI and permission files are under [`spec/`](spec/).

## License & Security

Licensed under the [MIT License](LICENSE). See [SECURITY.md](SECURITY.md) for vulnerability reporting and a threat model summary, and [CHANGELOG.md](CHANGELOG.md) for release notes.

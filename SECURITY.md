# Security Policy

## Reporting a Vulnerability

Please report security issues privately by opening a GitHub Security Advisory on `BenBtg/arcane-mcp` or contacting the repository maintainer directly. Do not post credentials, live Arcane logs, or exploit details in public issues.

## Threat Model Summary

- **Least privilege by default:** The default `read-only` preset exposes 28 read tools only. Destructive tools (`project_destroy`, `container_delete`) require `full` or explicit opt-in via `ARCANE_ENABLE`.
- **No upstream error leakage:** Arcane HTTP error bodies are scanned only for exact allowlisted permission names; arbitrary upstream titles, details, field errors, progress text, and process command lines are never returned or logged.
- **Secret redaction:** Configured secrets (`ARCANE_API_KEY`, `MCP_AUTH_TOKEN`), `.env` values, and container `env` arguments are stripped from audit records and structured output. Unstructured container logs and Compose files undergo best-effort redaction and always carry the `best-effort` warning.
- **HTTP transport hardening:** Streamable HTTP requires constant-time Bearer token verification (auth disablement is permitted only when bound to loopback), enforces exact `Origin` allowlisting with no wildcards, and runs statelessly with no published host ports in `deploy/compose.yaml`.

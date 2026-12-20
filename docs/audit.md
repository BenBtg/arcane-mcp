# Audit Log Format

Every MCP tool call (including refused calls to disabled tools) and every HTTP authentication refusal emits one compact JSON-line audit record.

## Channels

- **Primary sink:** `stderr` in `stdio` mode (so `stdout` stays a clean MCP protocol stream), and `stdout` in `http` mode.
- **Optional file sink:** `AUDIT_LOG_FILE` receives an identical JSON-line copy opened with `O_APPEND` on every write for log-rotation safety.

## Record Schema

```json
{
    "ts": "2026-12-20T00:00:00.000Z",
    "event": "tool_call",
    "tool": "project_deploy",
    "class": "write",
    "client": "stdio",
    "environment": "env-1",
    "args": { "projectId": "abc", "forceRecreate": false },
    "outcome": "success",
    "status": 200,
    "activityId": "act-1",
    "durationMs": 412
}
```

| Field          | Description                                                                        |
| -------------- | ---------------------------------------------------------------------------------- |
| `ts`           | ISO-8601 UTC timestamp                                                             |
| `event`        | `tool_call` or `auth_refused`                                                      |
| `tool`         | Unprefixed catalogue tool name (omitted on `auth_refused`)                         |
| `class`        | `read`, `write`, or `destructive`                                                  |
| `client`       | Caller transport/auth label (`stdio`, `http:bearer`, `http:loopback`, `cli:check`) |
| `environment`  | Resolved Arcane environment ID when applicable                                     |
| `args`         | Redacted tool arguments                                                            |
| `outcome`      | `success`, `failed`, `unknown`, `refused`, or `error`                              |
| `status`       | HTTP status code received from Arcane (or `401` on `auth_refused`)                 |
| `activityId`   | Arcane activity ID when returned                                                   |
| `durationMs`   | Nonnegative elapsed milliseconds                                                   |
| `auditFailure` | Present and `true` on the primary record when `AUDIT_LOG_FILE` append failed       |

## Secret Redaction Rules

- `envContent` and container `env` entries are never copied into audit records.
- `composeContent` is replaced with `{"length": <utf8-bytes>, "sha256": "<hex>"}`.
- Configured credentials (`ARCANE_API_KEY`, `MCP_AUTH_TOKEN`) and recognized secret values are masked with `[REDACTED]`.
- Upstream freeform error messages, progress lines, and command lines are never logged.

## Sink Failure Handling

- If `AUDIT_LOG_FILE` cannot be opened for appending at startup, startup fails before accepting calls.
- Before any Arcane mutation, a best-effort writability preflight checks `AUDIT_LOG_FILE`. If unwritable, the mutation is not sent and the tool returns an `audit` error with the `audit-failure` warning.
- If a file append fails after a call, the primary sink receives a record with `auditFailure: true`. A successful read is converted to an `audit` error; an already-confirmed write preserves its confirmed result and adds the `audit-failure` warning.

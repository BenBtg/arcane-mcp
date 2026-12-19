# Data Model: Arcane MCP Server v1

The server is stateless; these are the in-memory and on-disk shapes it works with.

## ToolDef (catalogue entry)

| Field | Type | Rules |
|---|---|---|
| `name` | string | `^[a-z]+(_[a-z]+)+$` (no `arcane_` prefix), ≤ 30 chars, unique; composed-length test (FR-035) |
| `title` | string | human readable |
| `description` | string | what it does and returns; mentions required permissions |
| `group` | string | e.g. `projects`, `projects-write`, `projects-destroy` |
| `class` | `read` \| `write` \| `destructive` | drives presets and annotations |
| `operations` | `{ operationId, fixedQuery? }[]` | each `operationId` exists in pinned spec; `fixedQuery` values (e.g. `action=up`) are in the param's enum |
| `permissions` | string[] | each exists in `arcane-permissions` for those operations |
| `input` | JSON Schema-compatible input contract | fields have descriptions; path IDs are validated and encoded |
| `annotations` | derived | `readOnlyHint = class==read`, `destructiveHint = class==destructive`, `idempotentHint = class==read` conservatively, `openWorldHint = false` |
| `handler` | implementation-defined | returns a `ToolResult`; failures must not escape the tool boundary |

Validation: each implementation checks its catalogue against the shared contracts and pinned API.

## ToolConfig (resolved at startup)

| Field | Type | Rules |
|---|---|---|
| `preset` | `read-only` \| `operator` \| `full` | default `read-only` |
| `enable` | string[] | tool names or groups; unknown names fail startup |
| `disable` | string[] | applied last (deny wins) |
| `enabledTools` | set of strings | derived; logged at startup with count |

Resolution: `preset classes → + enable → − disable`. Destructive tools are only in `full` or via
explicit `enable` naming the tool or its `*-destroy` group.

## ArcaneError

`{ status?: number, category: string, permission?: string, operationId: string }`. The optional
permission is included only when the upstream refusal identifies an exact pinned allowlisted
permission. Do not persist, log or return arbitrary upstream error strings.

## StreamOutcome (deploy/redeploy/pull)

| Field | Type |
|---|---|
| `activityId` | optional string (from first `{"type":"activity"}` line) |
| `result` | `success` (saw `{"done":true}`) \| `failed` (saw `{"error":...}`) \| `unknown` (EOF/timeout without either) |
| `error` | optional fixed category, never upstream error text |
| `progressEvents` | nonnegative integer count; arbitrary progress text is not retained |
| `durationMs` | number |

State transitions: `started → (progress)* → success | failed` on the first terminal event; before
a terminal event, EOF/timeout → `unknown`.

## AuditRecord (one JSON line per tool call)

```json
{"ts":"2026-12-19T12:00:00.000Z","event":"tool_call","tool":"arcane_project_deploy",
 "class":"write","client":"<session or token label>","environment":"0",
 "args":{"projectId":"abc","forceRecreate":false},"outcome":"success|failed|unknown|refused|error",
 "status":200,"activityId":"...","durationMs":8123}
```

Rules: arguments are redacted; `envContent`, container environment entries, credentials and
authorization headers are never copied. `composeContent` is replaced by its length and hash;
refused calls (disabled tool, auth failure) are recorded with `outcome:"refused"`. Audit sink
failure behavior is specified in [audit.md](contracts/audit.md); the primary record includes
`auditFailure: true` when a configured audit-file check or append failed.

## Pinned spec artefacts

- `spec/PIN`: `version=v3.4.0`, `commit=576a007`, `generated=<date>`.
- `spec/arcane-openapi.v3.4.0.json`: Arcane's generated OpenAPI 3.1 document.
- `spec/arcane-permissions.v3.4.0.json`: `{ "<operationId>": ["<permission>", ...] }`.
- `spec/arcane-action-permissions.v3.4.0.json`: action parameter and action-specific permission
  for each action-dispatched operation, extracted alongside the operation permission map.

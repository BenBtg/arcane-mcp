# List tool inputs (draft)

This contract specifies the native query parameters exposed by list tools. It does not complete
the per-tool schemas, output requirements or error contracts in T067. The source for parameter
types, descriptions and defaults is the pinned `spec/arcane-openapi.v3.4.0.json`.

All parameters below are optional MCP inputs with the same spelling and JSON type as the named
Arcane query parameter. A supplied non-null parameter is forwarded to the corresponding Arcane
operation; an omitted parameter is omitted except when the configured maximum requires a lower
page-size default as described in [behavior.md](behavior.md). A null event filter is omitted.
Environment-scoped tools also accept the common `environment` selector. `environment_list` is
global and has no environment selector.

`start` and `limit` are integers; `search`, `sort` and `order` are strings. Filters listed as
strings remain strings even when they describe boolean-like values. Do not silently convert them
to JSON booleans. Bounds and unexpected-input handling are specified in
[behavior.md](behavior.md); the OpenAPI defaults below do not establish maximum values.

| Tool | Arcane operation | Optional query inputs | Documented defaults when omitted |
|---|---|---|---|
| `environment_list` | `listEnvironments` | `search`, `sort`, `order`, `type` (string), `start`, `limit` | `order=asc`, `start=0`, `limit=20` |
| `container_list` | `list-containers` | `search`, `sort`, `order`, `groupBy`, `updates`, `standalone`, `label`, `status` (strings), `start`, `limit`, `includeInternal`, `includeHidden` (booleans) | `order=asc`, `start=0`, `limit=20`, `includeInternal=false`, `includeHidden=false` |
| `project_list` | `list-projects` | `search`, `sort`, `order`, `status`, `updates`, `archived`, `tags`, `label`, `name` (strings), `start`, `limit` | `order=asc`, `start=0`, `limit=20` |
| `image_list` | `list-images` | `search`, `sort`, `order`, `inUse`, `updates`, `hardened`, `label` (strings), `start`, `limit` | `order=asc`, `start=0`, `limit=20` |
| `volume_list` | `list-volumes` | `search`, `sort`, `order`, `inUse`, `label` (strings), `start`, `limit`, `includeInternal` (boolean) | `order=asc`, `start=0`, `limit=20`, `includeInternal=false` |
| `network_list` | `list-networks` | `search`, `sort`, `order`, `inUse`, `label` (strings), `start`, `limit` | `order=asc`, `start=0`, `limit=20` |
| `activity_list` | `list-activities` | `search`, `sort`, `order`, `status`, `type`, `resourceType` (strings), `start`, `limit`, `includeTotal` (boolean) | `order=desc`, `start=0`, `limit=50` |
| `event_list` | `listRecentEnvironmentEvents` | `type` (array of strings or null), `limit` | `limit=20` per type filter |

`activity_list` can receive `totalItems=-1` when an exact total is not requested; it must not
present that sentinel as an actual count. `event_list` has neither a native `start` parameter nor
native search or sort parameters; do not imply that those controls are available.

## Planned contract checks

- For each row, assert the MCP schema accepts each listed input with the specified type and the
  outgoing request forwards it under the same query name. Test omitted arguments separately from
  explicit false, zero, empty and null where applicable.
- Compare query encoding semantically, including repeated event `type` parameters; do not require
  a particular query-string parameter ordering. Check type-specific serialization against the
  pinned OpenAPI and, where it is silent, pinned Arcane source before declaring the gate complete.
- Verify provided totals and pagination indicators against mock responses, with no fabricated
  total when it is absent or represented by the documented unavailable sentinel.

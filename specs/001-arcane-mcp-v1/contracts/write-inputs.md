# Write tool inputs (draft)

This contract defines the common v1 input surface for project and container writes. Environment
selection and path safety follow [read-inputs.md](read-inputs.md). All tools below accept the
common optional `environment` selector. Required IDs and names are nonempty strings; validate and
encode IDs before using them in Arcane paths. Response shapes and some request details remain
open under T067.

The table gives MCP input names, not an instruction to expose every Arcane write-body field.
Omitted optional inputs are omitted from the Arcane request unless an explicit safe default is
specified below. Do not retry a write solely because read-back failed.

| Tool | Required inputs | Optional inputs | Arcane request |
|---|---|---|---|
| `project_create` | `name`, `composeContent` (nonempty strings) | `envContent` (string), `tags` (array of strings) | `create-project` multipart JSON string parts `project` and `manifest`; manifest is `{"fileChanges":[]}`. Do not upload extra files. |
| `project_update` | `projectId`; at least one of `composeContent`, `envContent` (strings) | whichever content field was not required | Read the current compose hash, then call `update-project` with supplied fields and `expectedComposeHash`. Do not overwrite on conflict. |
| `project_deploy` | `projectId` | `forceRecreate`, `removeOrphans` (booleans), `pullPolicy` (string) | `deploy-project` with `action=up` and supplied options. |
| `project_redeploy` | `projectId` | `forceRecreate`, `removeOrphans` (booleans), `pullPolicy` (string) | `deploy-project` with `action=redeploy` and supplied options. |
| `project_pull` | `projectId` | none | `deploy-project` with `action=pull`. |
| `project_down` | `projectId` | none | `project-action` with `action=down`. |
| `project_restart` | `projectId` | `services` (array of strings) | `project-action` with `action=restart`; omitted or empty services target all services. |
| `project_destroy` | `projectId` | `removeFiles`, `removeVolumes` (booleans, each default false) | `destroy-project`, explicitly sending both flags even when omitted. |
| `container_start` | `containerId` | none | `container-action` with `action=start`. |
| `container_stop` | `containerId` | none | `container-action` with `action=stop`. |
| `container_restart` | `containerId` | none | `container-action` with `action=restart`. |
| `container_redeploy` | `containerId` | none | `redeploy-container`. |
| `container_create` | `name`, `image` (nonempty strings) | `command`, `env` (arrays of strings), `ports`, `labels` (objects with string values), `restartPolicy` (string) | `create-container` with supplied fields; `env` is Arcane's alias for container environment values, not the environment selector. |
| `container_delete` | `containerId` | `force`, `volumes` (booleans, each default false) | `delete-container` with both query flags explicitly sent. Warn when the container is project-managed. |

`project_create` and `project_update` treat `envContent` as secret-bearing. `container_create`
uses `env` entries in `KEY=VALUE` form. Never copy those values into server diagnostics or audit
records; `.env` field values are always redacted in structured output.

## State read-back and deletion

After a confirmed `project_create` or `project_update`, call `get-project` using the created or
requested project ID. After a confirmed project deploy, redeploy, pull, down or restart, call
`get-project-runtime`. After confirmed container create, start, stop, restart or redeploy, call
`get-container` using the created or requested container ID. Created IDs come from Arcane's
confirmed create response. Report available resulting state; on a failed read-back, report the
confirmed write and warn that resulting state is unknown without retrying the write.

Before `container_delete`, call `get-container` and inspect `composeInfo` to identify a
project-managed container. Warn when it is project-managed; if the preflight request fails, fail
without sending the delete. If the response does not establish ownership, warn that ownership is
unknown rather than claiming the container is standalone. After Arcane confirms a project or
container deletion, call `get-project` or `get-container` respectively. A 404 reports that Arcane no longer finds that
ID in the selected environment; a successful read means the resource is still visible; any other
failure reports that the confirmed delete's resulting state is unknown. A post-delete 404 is an
expected verification result, not a failed write.

## Remaining contract work

- Specify value bounds, allowed `pullPolicy` and `restartPolicy` values, port formats and treatment
  of empty, null, duplicate or unrecognized input. Confirm against Arcane source where the pinned
  API is not sufficiently precise.
- Specify the JSON-stream request and response behavior, including the shape of an omitted
  options body and query serialization of `services`.
- Complete per-tool success, failure, unknown and confirmed-write/read-back-failure output
  details. Verify all operation and action-specific permissions against the pinned source.

## Planned contract checks

- For each row, test required fields, omitted optional fields and valid non-default inputs;
  assert method, path, fixed action, query, content type and body against the pinned API and
  source findings.
- Test safe destructive defaults and explicit true values; verify disabled calls do not reach
  Arcane. Check preflight refusal, project-ownership warning and post-delete 404, still-visible and
  read-back-failure cases. Simulate a confirmed write followed by a failed read-back and verify it
  is not retried.
- Exercise `.env` and container environment secrets in requests, error responses, diagnostics
  and audit records using the secret-leak matrix in [tasks.md](../tasks.md).

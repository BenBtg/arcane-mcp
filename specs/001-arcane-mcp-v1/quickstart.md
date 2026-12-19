# Quickstart & Validation: Arcane MCP Server v1

## Prerequisites

- The selected variant's documented runtime/build tools, or Docker to run its image
- An Arcane v3.4.0 instance and a **scoped API key** (Arcane → Settings → API Keys → New → Scoped);
  tick the grants printed by `arcane-mcp permissions` (see [contracts/config.md](contracts/config.md))

## 1. Offline checks (no Arcane needed)

Use the selected variant's documented commands to install dependencies and run its static checks,
unit, contract and security tests; check catalogue and generated permission documentation against
the pinned spec. Run the same shared black-box scenarios and fixtures against every variant.

Expected: all green; contract tests cover 42 tools; rendered sample output contains no accidental
placeholders such as `undefined` or `[object Object]`. A canonical null denotes an unknown list
total where specified. Report absent or unrun tests.

## 2. Read-only against a live Arcane

```bash
ARCANE_URL=... ARCANE_API_KEY=... arcane-mcp check
ARCANE_URL=... ARCANE_API_KEY=... arcane-mcp tools     # 28 read tools, 0 write
```

Run the selected variant's documented opt-in read-only live tests against the same test instance.
Expected: `check` reports the version and each attempted or skipped read; exit 2 means at least
one read needed input and was not checked. Spot-check those tools explicitly against the Arcane UI;
any write tool call is refused as "not enabled".

## 3. Project lifecycle (test environment only)

Use the selected variant's documented opt-in lifecycle test command with
`ARCANE_TOOL_PRESET=operator` and `ARCANE_ENABLE=project_destroy`. Never run it against an
unspecified or production environment.

Scenario (throwaway project `mcp-lifecycle-<random>`, single `nginx:alpine` service):
create → deploy (expect `success`, activity ID) → runtime shows 1/1 running → down (0 running,
project still listed) → destroy (`removeFiles=true`, `removeVolumes=true`, gone).
Negative: deploy a project with image `does-not-exist:never` → expect a safe failure summary.
Permission: with a key lacking `projects:deploy`, deploy → expect refusal naming the permission.

## 4. Container lifecycle

Create `mcp-ctr-<random>` (`alpine`, `sleep 300`) → stop → start → restart → delete; state read back
after each step.

## 5. Security checks

- An MCP HTTP POST without `Authorization: Bearer` → 401 and a safe diagnostic, without a
  tool-call audit record. An Origin-bearing request with the default empty allow-list → 403.
  Configure `MCP_ALLOWED_ORIGINS` with exact browser origins when needed; matching an Origin
  does not replace bearer authentication. See [config.md](contracts/config.md) for preflight.
- Tool arg `containerId="../../settings"` → rejected before any request.
- Project create with `.env` `SECRET=hunter2` → `hunter2` absent from logs and audit file.

## 6. Run as an Arcane project

Arcane → Projects → Create Project → paste `deploy/compose.yaml`, fill `.env` from
`deploy/.env.example` → Save & Deploy. Expected: `/healthz` OK inside the network; the Cloudflare
MCP portal lists the enabled tools; no ports published on the host.

## 7. Compare variants

Run the same pinned API, mocked responses, configuration, call sequence and acceptance checks for
each variant independently, following [contracts/acceptance.md](contracts/acceptance.md) once its
open gates are resolved. Compare MCP schemas and annotations, outgoing Arcane requests, tool
outcomes, redaction warnings, permission behavior and audit records. Normalize only values that
are inherently nondeterministic (such as timestamps, durations and generated IDs); compare
human-readable wording by required information unless a contract specifies exact text. Record
variant revision, environment, commands, results and any skipped scenario.

For live write tests, give each variant its own disposable project and isolated resources with
equivalent permissions; clean up only those explicitly created by the test. For optional
performance comparison, record the hardware, workload and sampling parameters described in
[contracts/comparison.md](contracts/comparison.md).

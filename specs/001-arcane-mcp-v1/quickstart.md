# Quickstart & Validation: Arcane MCP Server v1

## Prerequisites

- Node.js 22 (for development) or Docker (to run the image)
- An Arcane v3.4.0 instance and a **scoped API key** (Arcane → Settings → API Keys → New → Scoped);
  tick the grants printed by `arcane-mcp permissions` (see [contracts/config.md](contracts/config.md))

## 1. Offline checks (no Arcane needed)

```bash
npm ci
npm run typecheck && npm run lint
npm test                  # unit + contract + security
npm run check-catalogue   # every tool matches the pinned spec; names ≤ 40 chars
npm run permissions-table # regenerates docs/permissions.md; git diff must be empty
```

Expected: all green; contract tests list 42 tools; no `undefined` in rendered sample output.

## 2. Read-only against a live Arcane

```bash
ARCANE_URL=... ARCANE_API_KEY=... npx arcane-mcp check
ARCANE_URL=... ARCANE_API_KEY=... npx arcane-mcp tools     # 28 read tools, 0 write
ARCANE_LIVE_TEST=1 npm run test:live -- read
```

Expected: version matches pin; every read tool returns data matching the Arcane UI (spot-check
containers, projects, images); any write tool call is refused as "not enabled".

## 3. Project lifecycle (test environment only)

```bash
ARCANE_TOOL_PRESET=operator ARCANE_ENABLE=project_destroy \
ARCANE_LIVE_TEST=1 npm run test:live -- project-lifecycle
```

Scenario (throwaway project `mcp-lifecycle-<random>`, single `nginx:alpine` service):
create → deploy (expect `success`, activity ID) → runtime shows 1/1 running → down (0 running,
project still listed) → destroy (`removeFiles=true`, `removeVolumes=true`, gone).
Negative: deploy a project with image `does-not-exist:never` → expect `failed` with Arcane's error.
Permission: with a key lacking `projects:deploy`, deploy → expect refusal naming the permission.

## 4. Container lifecycle

Create `mcp-ctr-<random>` (`alpine`, `sleep 300`) → stop → start → restart → delete; state read back
after each step.

## 5. Security checks

- HTTP mode without `Authorization: Bearer` → 401, audit record `refused`.
- Tool arg `containerId="../../settings"` → rejected before any request.
- Project create with `.env` `SECRET=hunter2` → `hunter2` absent from logs and audit file.

## 6. Run as an Arcane project

Arcane → Projects → Create Project → paste `deploy/compose.yaml`, fill `.env` from
`deploy/.env.example` → Save & Deploy. Expected: `/healthz` OK inside the network; the Cloudflare
MCP portal lists the enabled tools; no ports published on the host.

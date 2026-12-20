# syntax=docker/dockerfile:1
# Multi-architecture container image (amd64 & arm64).
# Dependency installation and TypeScript compilation run natively on $BUILDPLATFORM
# (no QEMU emulation); only the final slim runtime stage is per-architecture.

FROM --platform=$BUILDPLATFORM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
COPY spec ./spec
COPY specs/001-arcane-mcp-v1/contracts/tool-inputs.schema.json ./specs/001-arcane-mcp-v1/contracts/tool-inputs.schema.json

RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV MCP_TRANSPORT=http
ENV MCP_HTTP_HOST=0.0.0.0
ENV MCP_HTTP_PORT=8080

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/spec ./spec
COPY --from=builder /app/specs/001-arcane-mcp-v1/contracts/tool-inputs.schema.json ./specs/001-arcane-mcp-v1/contracts/tool-inputs.schema.json

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.MCP_HTTP_PORT || '8080') + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["node", "dist/index.js"]
CMD ["serve"]

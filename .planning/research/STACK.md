# Stack Research

**Domain:** ShadowrunMatrixClient — v1.2 Runner Sheets & Dice (backend service additions)
**Researched:** 2026-03-06
**Confidence:** HIGH for versions; MEDIUM for container resource estimates (runtime varies)

---

## Scope

This document covers ONLY new stack additions for v1.2. The existing frontend stack is validated and unchanged:

| Technology | Installed Version | Status |
|------------|------------------|--------|
| React | `^19.2.4` | Unchanged |
| TypeScript | `^5.9.3` | Unchanged |
| Vite | `^7.3.1` | Unchanged |
| matrix-js-sdk | `^41.0.0-rc.0` | Unchanged |
| react-router | `^7.13.1` | Unchanged |
| Zustand | `^5.0.11` | Unchanged |
| date-fns | `^4.1.0` | Unchanged |

**New in v1.2:** CouchDB document store + Node.js/Hono middleware service (new container), frontend HTTP client for the sheet API, SR5/SR6 dice logic (pure TypeScript, no library).

---

## Recommended Stack

### Core Technologies — New for v1.2

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| CouchDB | `3.5.1` | Document store for character sheets | User-chosen. JSON-native, HTTP API built-in, no schema migrations for evolving SR data shapes. Single-node mode appropriate for ~8 users. |
| Hono | `4.12.5` | HTTP framework for Node middleware service | Ultrafast, zero-dependency, Web Standards API. Leaner than Express (no legacy baggage) and simpler than Fastify (no plugin system to learn). Ships with bearer-auth middleware built-in — exactly what the Matrix token proxy needs. Works on Node 18+. |
| `@hono/node-server` | `4.x` (matches Hono) | Node.js HTTP server adapter for Hono | Hono core targets Web Standards (WinterCG). This adapter bridges to Node's `http` module. Required since the middleware runs in Node, not an edge runtime. |
| nano | `11.0.1` | Official Apache CouchDB Node.js client | Official Apache library, TypeScript definitions built in, Promise-based, uses Node 18's native fetch (no extra HTTP dep). `nano.use(db).insert/get/list` maps directly to CouchDB operations. |

### Supporting Libraries — Middleware Service

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `zod` | `^3.x` | Request body validation for sheet writes | Validate incoming sheet payloads before writing to CouchDB. Prevents corrupt/partial documents. Already a well-known pattern in the TS ecosystem; adds ~14KB to the middleware bundle. |
| `dotenv` | `^16.x` | Load env vars in local dev | For `COUCHDB_URL`, `COUCHDB_DB`, `MATRIX_HOMESERVER` in development. Not needed in production containers (env vars injected by Podman). |

### Frontend Additions — Vite/React App

| Addition | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| No new npm packages required | — | Sheet API calls use native `fetch` | The existing pattern (raw `fetch` + Bearer token from auth store) used for Synapse Admin API calls applies directly to the sheet middleware. No client library needed for 5-6 endpoints. |

**SR dice math** is pure TypeScript: count 5/6 on a pool of d6, count 1s for glitch. No library needed or desired — the math is trivial and a library would be opaque to the group's house rules.

---

## Container Setup

### Architecture

```
[Vite frontend] ──HTTP──> [Hono middleware :3001]
                                │
                  ┌─────────────┴──────────────┐
                  │  1. verify Matrix token     │
                  │     GET /account/whoami     │
                  │     (Synapse :8008)         │
                  │  2. proxy to CouchDB :5984  │
                  └─────────────────────────────┘
                                │
                         [CouchDB :5984]
```

The Hono middleware never exposes CouchDB admin credentials to the frontend. All writes require a valid Matrix session.

### Podman Compose File

The existing `dev-server.sh` runs Synapse as a standalone `podman run`. For v1.2, add a `compose.yaml` (Compose V2 spec, compatible with `podman-compose`) that brings up CouchDB + the Node middleware together. Synapse stays as-is in `dev-server.sh`.

```yaml
# compose.yaml — CouchDB + sheet middleware for local dev
# Run with: podman-compose up -d
# Assumes Synapse is already running via dev-server.sh on host port 8008

name: shadowrun-sheets

services:
  couchdb:
    image: docker.io/library/couchdb:3.5.1
    container_name: shadowrun-couchdb
    environment:
      COUCHDB_USER: admin
      COUCHDB_PASSWORD: ${COUCHDB_ADMIN_PASSWORD:-changeme-local-dev}
    volumes:
      - shadowrun-couchdb-data:/opt/couchdb/data:Z
    ports:
      - "5984:5984"          # expose for local dev inspection only; remove in prod
    ulimits:
      nofile:
        soft: 1024
        hard: 1024           # prevents Erlang VM pre-allocating for unlimited fd
    healthcheck:
      test: ["CMD", "curl", "-sf", "http://localhost:5984/_up"]
      interval: 10s
      timeout: 5s
      retries: 5

  sheet-service:
    build:
      context: ./services/sheet-service
      dockerfile: Dockerfile
    container_name: shadowrun-sheet-service
    environment:
      COUCHDB_URL: http://admin:${COUCHDB_ADMIN_PASSWORD:-changeme-local-dev}@couchdb:5984
      COUCHDB_DB: runner_sheets
      MATRIX_HOMESERVER: ${MATRIX_HOMESERVER:-http://host.containers.internal:8008}
      PORT: 3001
    ports:
      - "3001:3001"
    depends_on:
      couchdb:
        condition: service_healthy

volumes:
  shadowrun-couchdb-data:
```

**Key decisions in this compose file:**

- `ulimits nofile 1024/1024` — Erlang/CouchDB pre-allocates for the system `nofile` limit. Default container ulimit is often `unlimited`, causing CouchDB to allocate ~1.5GB on startup. Capping at 1024 brings idle memory to ~150-250MB, appropriate for a small Hetzner VPS. (Source: apache/couchdb issue #4926, official troubleshooting docs.)
- `host.containers.internal` — Podman's hostname that resolves to the host. The middleware needs to reach Synapse on host port 8008. Use `host.containers.internal:8008` in the container; `docker.host.internal` is Docker-specific.
- CouchDB admin user required — CouchDB 3.x+ will not start without an admin user configured.
- No Fauxton port exposed in prod — port 5984 is development convenience only. In production, firewall it or remove the `ports` mapping for CouchDB entirely; only the middleware's port 3001 needs to be externally accessible.

### Middleware Service Dockerfile

```dockerfile
# services/sheet-service/Dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build        # tsc --outDir dist

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
EXPOSE 3001
CMD ["node", "dist/index.js"]
```

**Node 22 LTS** (not 20) — Node 22 is the current LTS as of 2025. `nano` 11 requires Node 18+; Node 22 gives latest native fetch stability. Alpine image keeps the container small (~60MB image vs ~300MB for debian-based).

### CouchDB Single-Node Initialization

CouchDB 3.x does not auto-create system databases. After first start, the middleware service must call the setup endpoint once:

```typescript
// In middleware startup (services/sheet-service/src/setup.ts)
// Called once on boot before server starts accepting requests
async function initCouchDB(nano: ServerScope) {
  // Finish single-node setup if not already done
  await fetch(`${process.env.COUCHDB_URL}/_cluster_setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'finish_cluster' }),
  }).catch(() => {}) // idempotent — ignore if already set up

  // Create database if it doesn't exist
  try {
    await nano.db.create(process.env.COUCHDB_DB!)
  } catch (err: any) {
    if (err.statusCode !== 412) throw err // 412 = already exists, fine
  }
}
```

---

## Middleware Service: API Design

The Hono middleware is a thin proxy. It has exactly two responsibilities:
1. Verify the caller has a valid Matrix session (GET `/_matrix/client/v3/account/whoami` against Synapse)
2. Proxy CRUD operations to CouchDB using the caller's Matrix user ID as the document owner

### Endpoint Surface (minimal)

```
GET    /health                   → 200 OK (no auth, for container healthcheck)
GET    /sheet/:userId            → fetch sheet doc from CouchDB
PUT    /sheet/:userId            → create/update own sheet (auth: must be self or GM)
GET    /sheets                   → list all sheets in the room party (auth required)
GET    /gm/:roomId               → get GM designation for a room
PUT    /gm/:roomId               → set GM designation (auth: must be current GM or no GM set)
```

### Auth Middleware Pattern (Hono)

```typescript
// services/sheet-service/src/middleware/matrixAuth.ts
import { createMiddleware } from 'hono/factory'

export const matrixAuth = createMiddleware(async (c, next) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '')
  if (!token) return c.json({ error: 'Unauthorized' }, 401)

  const resp = await fetch(
    `${process.env.MATRIX_HOMESERVER}/_matrix/client/v3/account/whoami`,
    { headers: { Authorization: `Bearer ${token}` } }
  )
  if (!resp.ok) return c.json({ error: 'Invalid Matrix token' }, 401)

  const { user_id } = await resp.json()
  c.set('userId', user_id)   // available to route handlers as c.get('userId')
  await next()
})
```

This is the ONLY auth mechanism needed. Do not add JWT, sessions, or a separate user database — Matrix is the identity provider.

---

## Installation

### Middleware Service (new directory: `services/sheet-service/`)

```bash
mkdir -p services/sheet-service && cd services/sheet-service
npm init -y
npm install hono @hono/node-server nano zod dotenv
npm install -D typescript @types/node tsx
```

The middleware is a separate Node project, not part of the frontend Vite workspace. Keep it isolated — its `package.json`, `tsconfig.json`, and `Dockerfile` live under `services/sheet-service/`.

### Frontend (no new packages)

No new npm packages for the Vite app. Sheet API calls use the same `fetch` + Bearer token pattern already established for Synapse Admin calls (`synapseAdminFetch`). Create a parallel `sheetServiceFetch` utility in `src/lib/sheets/api.ts`.

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Hono | Express 5.x | If the team already has Express expertise and cross-platform portability is irrelevant. Express 5.x is now stable but carries more legacy baggage and no built-in TypeScript-first approach. |
| Hono | Fastify 5.x | If the service grows into a complex plugin ecosystem (never for this use case — it's 6 endpoints). Fastify has a steeper learning curve for a thin proxy. |
| nano 11 | Direct `fetch` to CouchDB HTTP API | Viable — CouchDB has a clean REST API. Nano provides typed documents and handles URL construction, which is worth the dependency for document-heavy operations. |
| nano 11 | `pouchdb-node` | Only if offline sync to the browser is needed. PouchDB is heavier and designed for client-side sync; server-side it adds complexity without benefit. |
| node:22-alpine | node:22-debian | If native bindings are needed (none here). Alpine saves ~240MB per image. |
| `compose.yaml` (podman-compose) | Quadlet systemd units | Quadlets are the modern Podman recommendation for production systemd deployments but require more setup. `podman-compose` is simpler for a dev workflow already driven by shell scripts. Migrate to Quadlets if the server deployment needs systemd integration. |
| Single `compose.yaml` for sheets | Fold Synapse into compose | The existing `dev-server.sh` works and is understood. Don't break it. CouchDB + middleware in a separate compose file avoids disrupting the Synapse workflow. |

---

## What NOT to Add

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Full ORM (TypeORM, Prisma, Mongoose) | CouchDB is a document store with a HTTP API — ORMs designed for SQL or MongoDB add impedance mismatch and migration complexity. SR sheets have evolving schemas; schema-less JSON is the advantage. | `nano` with TypeScript interfaces for document shapes |
| Separate auth system (JWT tokens, Auth0, Passport.js) | The group already has Matrix accounts on Synapse. Reinventing auth for 8 users is unnecessary complexity. | `/account/whoami` as the single verification step |
| `express-http-proxy` / `http-proxy-middleware` | A full proxy library is overkill when the service only proxies to CouchDB in structured ways (not transparent passthrough). The middleware reads, validates, and writes documents — it's CRUD, not forwarding. | Direct `nano` calls in route handlers |
| `cors` npm package | Hono has CORS middleware built in (`import { cors } from 'hono/cors'`). | `app.use(cors({ origin: 'http://localhost:5173' }))` |
| Redis / session store | No sessions — stateless token verification on every request is correct for this scale and security model. | Stateless Bearer token check per request |
| CouchDB cluster setup | Single-node is correct for ~8 users. Cluster setup adds Erlang clustering complexity with no benefit. | `COUCHDB_SINGLE_NODE=true` env var + `finish_cluster` call |
| `pm2` in the container | Containers already have process restart via `--restart` policy. PM2 inside Docker/Podman is an anti-pattern. | Podman restart policy on the container |
| Separate database per user | CouchDB's per-user database model (CouchDB 1.x pattern) is obsolete for this use case — it complicates "list all party sheets". Use a single `runner_sheets` database with `userId` as a field + `_id`. | Single DB, query by `userId` field |

---

## Stack Patterns by Variant

**If SR6 rules differ significantly from SR5 at the dice math level:**
- Keep dice logic in `src/lib/dice/sr5.ts` and `src/lib/dice/sr6.ts` as pure functions — no shared state, no framework.
- The edition toggle stored in the group's sheet doc (or localStorage) determines which module is called.
- Do not put dice logic in the backend service — dice are client-side, posted to chat as Matrix events.

**If GM designation needs per-room-per-user granularity:**
- Store GM docs in CouchDB as `{ _id: 'gm:roomId', gmUserId: string }` — one doc per room.
- This avoids the need for a relational join and keeps the CouchDB document model clean.

**If the VPS memory is severely constrained (<512MB total):**
- Set CouchDB's Erlang VM to use fewer schedulers: add `ERL_FLAGS="+S 1"` to the CouchDB container environment.
- The Node middleware (Hono + nano) idles at ~30-50MB. CouchDB with the `ulimits` cap idles at ~150-250MB.

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| `nano@11.0.1` | Node.js 18+ | Uses native `fetch` — Node 18 introduced it as experimental, Node 20+ stable. Node 22 is fully supported. |
| `hono@4.12.5` | Node.js 18+ via `@hono/node-server` | Core Hono has zero Node-specific deps; the adapter targets Node 18+. |
| `couchdb:3.5.1` | Docker/Podman, amd64/arm64 | Official image. Erlang/OTP 26.2.5 bundled. |
| `@hono/node-server` | Must match Hono major version (4.x) | Install together; mismatched versions cause type errors. |

---

## Sources

- [CouchDB 3.5.1 release announcement](https://blog.couchdb.org/2025/11/11/3-5-1/) — confirmed latest stable. HIGH confidence.
- [CouchDB Docker Hub official image](https://hub.docker.com/_/couchdb) — env vars (`COUCHDB_USER`, `COUCHDB_PASSWORD`), CouchDB 3.x requires admin on start. HIGH confidence.
- [CouchDB installation troubleshooting docs](https://docs.couchdb.org/en/stable/install/troubleshooting.html) — ulimit / Erlang memory issue documented. HIGH confidence.
- [apache/couchdb issue #4926](https://github.com/apache/couchdb/issues/4926) — 1.5GB RAM on empty CouchDB with unlimited nofile. MEDIUM confidence (issue thread).
- [nano npm package](https://www.npmjs.com/package/nano) — version 11.0.1, Node 18+ requirement, built-in TypeScript types. HIGH confidence.
- [apache/couchdb-nano GitHub](https://github.com/apache/couchdb-nano) — official Apache library, Promise-based. HIGH confidence.
- [hono npm package](https://www.npmjs.com/package/hono) — version 4.12.5. HIGH confidence.
- [Hono Node.js getting started](https://hono.dev/docs/getting-started/nodejs) — `@hono/node-server` adapter requirement for Node runtime. HIGH confidence.
- [Hono bearer-auth middleware docs](https://hono.dev/docs/middleware/builtin/bearer-auth) — built-in, no extra package. HIGH confidence.
- WebSearch: Hono vs Express vs Fastify comparison 2025 — performance and DX tradeoffs. MEDIUM confidence (multiple independent sources agree on Hono's lighter footprint).

---

*Stack research for: ShadowrunMatrixClient v1.2 (CouchDB + Node middleware + SR dice)*
*Researched: 2026-03-06*

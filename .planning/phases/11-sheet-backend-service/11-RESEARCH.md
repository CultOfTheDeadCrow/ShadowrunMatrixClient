# Phase 11: Sheet Backend Service - Research

**Researched:** 2026-03-07
**Domain:** Node.js REST API + CouchDB + Podman container networking
**Confidence:** HIGH (core stack), MEDIUM (CouchDB init patterns)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Separate containers joined to a named Podman network (not same pod/namespace)
- CouchDB runs as its own container using the official image; data persists in a named volume
- Node sheet service is a separate container on the same named network
- Extend `dev-server.sh` — one command starts everything (Synapse + CouchDB + sheet service)
- Validate Matrix Bearer tokens via `/_matrix/client/v3/account/whoami` on Synapse
- Short-lived in-memory cache (~60s) per token → userId mapping; reduces Synapse load
- Node communicates with Synapse via internal Podman network (e.g. `http://synapse:8008`) — not the public URL
- Invalid/expired token → 401 with `{error: 'M_UNKNOWN_TOKEN'}`
- Sheet service exposes port 8080
- Single document per user in CouchDB, keyed by Matrix userId
- SR5 only — no SR6 support
- `GET /sheets/:userId`, `PUT /sheets/:userId`, `GET /sheets` endpoints
- No sheet yet → GET returns 404; first PUT creates the document
- Node validates PUTs: required fields, numeric attributes, skills array shape

### Claude's Discretion
- CouchDB admin credentials and database initialization details
- Node framework choice (Express vs Fastify or similar)
- Exact cache eviction strategy (TTL, max size)
- Error response body format beyond the 401 case
- Docker/Podman image tags and build approach for Node service

### Deferred Ideas (OUT OF SCOPE)
- SR6 edition support — explicitly out of scope; SR5 only for v1.2
- GM authorization on `PUT /sheets/:userId` (editing others' sheets) — Phase 13
- `GET /sheets` list-all endpoint authorization (GM/admin gate) — Phase 13
</user_constraints>

---

## Summary

This phase builds a standalone backend service with three components: a CouchDB container for persistence, a Node.js middleware container exposing a 3-endpoint REST API, and Podman network plumbing that lets all three services (Synapse, CouchDB, Node) address each other by container name. The React client gets a new `VITE_SHEET_SERVICE_URL` env var and a `src/lib/sheets/` module following the established `synapseAdminFetch` pattern.

The primary technical risks are CouchDB initialization (system databases are NOT auto-created by the official Docker image) and Podman DNS resolution (requires a named custom network, not the default bridge). Both have well-established workarounds that must be implemented explicitly in `dev-server.sh`.

For a 3-endpoint API serving ~8 users, Express v5 is the pragmatic choice: stable, broadly understood, minimal boilerplate. Fastify v5 is faster but the performance delta is irrelevant at this scale and it introduces unnecessary complexity. The token cache is best handled by a plain `Map` with timestamp-based TTL — no external library needed at this user count.

**Primary recommendation:** Express v5 + Nano 11 + CouchDB 3 official image + named Podman bridge network with DNS. Initialize system databases in `dev-server.sh` via curl after CouchDB readiness check.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| express | ^5.x (latest default) | HTTP framework for 3-endpoint API | Stable, v5 released 2025, broad ecosystem, no framework overhead for this scale |
| nano | ^11.x | Official Apache CouchDB client for Node.js | Maintained by Apache CouchDB project; built-in TypeScript types; uses native fetch (Node 18+); minimal abstraction |
| cors | ^2.x | Express CORS middleware | Single-package solution for `Access-Control-Allow-Origin` headers |
| apache/couchdb | 3 (image tag) | Database container | Official Apache image; `COUCHDB_USER`/`COUCHDB_PASSWORD` env vars set admin on first run |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| nodemon | ^3.x | Dev-time auto-reload | Dev container only (devDependency) |

### Why NOT These
| Instead of | Rejected Because |
|------------|-----------------|
| Fastify v5 | Requires Node 20+, adds plugin/schema complexity for 3 endpoints; performance irrelevant at 8 users |
| node-cache / lru-cache | Overkill for ~8 concurrent tokens; plain Map with timestamp is sufficient and zero-dependency |
| PouchDB | Adds client-side sync complexity not needed here |
| Bun / Deno | Locked decision: Node.js |
| MongoDB | Locked decision: CouchDB |

### Installation (Node service)
```bash
npm install express nano cors
npm install --save-dev nodemon
```

---

## Architecture Patterns

### Recommended Project Structure
```
sheet-service/
├── Containerfile          # Node service container build
├── package.json
├── src/
│   ├── index.js           # Entry point — creates Express app, starts server
│   ├── db.js              # nano connection, db reference, DB_NAME constant
│   ├── auth.js            # validateToken(token) → userId; in-memory cache
│   ├── routes/
│   │   └── sheets.js      # GET /sheets/:userId, PUT /sheets/:userId, GET /sheets
│   └── validate.js        # SR5 sheet shape validation (400 responses)
```

### Pattern 1: Token Cache (plain Map with TTL)
**What:** A module-level `Map<string, {userId: string, expiresAt: number}>` keyed by Bearer token. No external library.
**When to use:** Always — for all validated tokens.
```javascript
// auth.js
const cache = new Map();
const CACHE_TTL_MS = 60_000;

async function validateToken(token) {
  const cached = cache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.userId;
  }
  // Call Synapse whoami — use internal Podman network URL
  const SYNAPSE_URL = process.env.SYNAPSE_INTERNAL_URL; // e.g. http://synapse:8008
  const res = await fetch(`${SYNAPSE_URL}/_matrix/client/v3/account/whoami`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const { user_id } = await res.json();
  cache.set(token, { userId: user_id, expiresAt: Date.now() + CACHE_TTL_MS });
  return user_id;
}
```
**Note:** Cache grows by at most one entry per unique token. At 8 users this is negligible. No explicit eviction needed — tokens are short-lived; expired entries are overwritten on next access.

### Pattern 2: Express Auth Middleware
**What:** Express middleware that calls `validateToken()` and either attaches `req.userId` or returns 401.
```javascript
// routes/sheets.js — auth middleware
async function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return res.status(401).json({ error: 'M_UNKNOWN_TOKEN' });
  const userId = await validateToken(auth.slice(7));
  if (!userId) return res.status(401).json({ error: 'M_UNKNOWN_TOKEN' });
  req.userId = userId;
  next();
}
```

### Pattern 3: CouchDB GET/PUT with nano (upsert pattern)
**What:** GET by document `_id` (Matrix userId); PUT creates-or-replaces using current `_rev`.
```javascript
// routes/sheets.js
const db = require('../db'); // nano db reference

// GET /sheets/:userId
router.get('/:userId', requireAuth, async (req, res) => {
  try {
    const doc = await db.get(req.params.userId);
    res.json(doc);
  } catch (err) {
    if (err.statusCode === 404) return res.status(404).json({ error: 'Sheet not found' });
    res.status(500).json({ error: 'Internal error' });
  }
});

// PUT /sheets/:userId — upsert pattern (must handle _rev for existing docs)
router.put('/:userId', requireAuth, async (req, res) => {
  // Auth: userId in token must match route param
  if (req.userId !== req.params.userId) return res.status(403).json({ error: 'Forbidden' });
  const sheet = req.body;
  const validationError = validateSheet(sheet);
  if (validationError) return res.status(400).json({ error: validationError });

  try {
    // Fetch current _rev to allow overwrite
    let rev;
    try {
      const existing = await db.get(req.params.userId);
      rev = existing._rev;
    } catch (e) {
      if (e.statusCode !== 404) throw e;
    }
    const doc = { ...sheet, _id: req.params.userId, ...(rev ? { _rev: rev } : {}) };
    await db.insert(doc);
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal error' });
  }
});
```

### Pattern 4: CouchDB nano initialization
```javascript
// db.js
const nano = require('nano')(process.env.COUCHDB_URL); // e.g. http://admin:pass@couchdb:5984
const DB_NAME = 'sheets';

async function ensureDb() {
  try {
    await nano.db.create(DB_NAME);
  } catch (err) {
    if (err.statusCode !== 412) throw err; // 412 = already exists, OK
  }
  return nano.use(DB_NAME);
}

module.exports = { nano, DB_NAME, ensureDb };
```
Call `ensureDb()` at service startup before accepting requests. 412 "file already exists" is expected on restarts — treat as success.

### Anti-Patterns to Avoid
- **Storing `_rev` externally:** Always fetch the current doc before PUT to get a fresh `_rev`. Stale `_rev` causes 409 Conflict.
- **Using default Podman network for inter-container DNS:** Default bridge does NOT resolve container names. Must use a named custom network.
- **Calling Synapse's public URL from inside the container:** The Node container must reach Synapse via the internal network (`http://synapse:8008`), not `http://localhost:8008` (which does not exist inside the container).
- **Skipping system database creation:** CouchDB 3 official image does NOT auto-create `_users`, `_replicator`, `_global_changes`. CouchDB will start but the admin dashboard will show warnings; more critically, without proper setup, single-node behavior may be undefined.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CORS headers | Custom header-setting middleware | `cors` npm package | Handles preflight, methods, credentials, origin matching correctly |
| CouchDB client | Raw fetch to CouchDB HTTP API | `nano` (official) | Handles `_rev` management, error code normalization, TypeScript types |
| HTTP framework | Raw `http.createServer()` | Express v5 | Route matching, JSON body parsing, middleware stack |

**Key insight:** At this scale (3 endpoints, 8 users) the only real complexity is CouchDB `_rev` management (nano handles it) and Podman network setup (documented patterns). Everything else is straightforward.

---

## Common Pitfalls

### Pitfall 1: CouchDB system databases not created
**What goes wrong:** CouchDB 3 starts successfully with `COUCHDB_USER`/`COUCHDB_PASSWORD` set, but `_users`, `_replicator`, and `_global_changes` databases do not exist. The admin Fauxton UI shows a warning; more importantly, without `[couchdb] single_node=true`, CouchDB's cluster mode is ambiguous.
**Why it happens:** Since CouchDB 2.x, system databases are NOT auto-created on startup because the image cannot know if this is a single-node or multi-node cluster deployment.
**How to avoid:** Two-part fix in `dev-server.sh`:
1. Mount an ini file to set `single_node=true` OR use curl to manually PUT the three system databases after readiness check.
2. The curl approach is simpler for dev:
```bash
# After CouchDB readiness check passes:
curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD}@localhost:5984/_users" > /dev/null || true
curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD}@localhost:5984/_replicator" > /dev/null || true
curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD}@localhost:5984/_global_changes" > /dev/null || true
```
**Warning signs:** CouchDB logs "Apache CouchDB 3.x is not set up as a single node" or PUT to `_users` returns an error.

### Pitfall 2: Podman inter-container DNS not working
**What goes wrong:** Node service cannot resolve `couchdb` or `synapse` as hostnames. Connections fail with `ENOTFOUND`.
**Why it happens:** The default Podman bridge network does NOT enable DNS. Only custom named networks (created with `podman network create`) have `dns_enabled: true` by default.
**How to avoid:** Create a named network in `dev-server.sh` and pass `--network shadowrun-net` to all three containers:
```bash
podman network exists shadowrun-net || podman network create shadowrun-net
```
Containers on this network resolve each other by `--name` (e.g., container named `shadowrun-couchdb` resolves as `shadowrun-couchdb`).
**Warning signs:** `curl http://couchdb:5984/` from inside Node container returns `ENOTFOUND couchdb`.

### Pitfall 3: CouchDB 409 Conflict on PUT (stale `_rev`)
**What goes wrong:** Updating an existing sheet document returns 409 Conflict.
**Why it happens:** CouchDB uses multi-version concurrency control. Every update requires the current `_rev`. If you try to `insert` without `_rev` for a doc that already exists, or with an old `_rev`, CouchDB rejects it.
**How to avoid:** Always fetch the existing doc first to get `_rev`, then include it in the insert. Use the upsert pattern shown in Code Examples. Treat 404 from the fetch as "first insert, no `_rev` needed."
**Warning signs:** nano throws error with `statusCode: 409`.

### Pitfall 4: Synapse URL from inside Node container
**What goes wrong:** Node service calls `http://localhost:8008` to reach Synapse for whoami validation; this fails because `localhost` inside the container is the container itself.
**Why it happens:** Port mapping (`-p 8008:8008`) only exposes the port on the host machine. Inside the Podman network, Synapse is reachable by its container name.
**How to avoid:** Set `SYNAPSE_INTERNAL_URL=http://shadowrun-synapse:8008` as an environment variable on the Node container. The container name used in `dev-server.sh` becomes the DNS hostname.
**Warning signs:** whoami calls return `ECONNREFUSED` or `ENOTFOUND localhost`.

### Pitfall 5: CouchDB container not ready when Node starts
**What goes wrong:** Node service starts before CouchDB is accepting connections; nano initialization fails; service crashes or exits.
**Why it happens:** `podman run -d` returns immediately; CouchDB takes 3-10 seconds to initialize.
**How to avoid:** Add a readiness loop in `dev-server.sh` before starting the Node container (same pattern as existing Synapse readiness check):
```bash
echo -n "Waiting for CouchDB"
for i in $(seq 1 30); do
  if curl -sf "http://localhost:5984/" > /dev/null 2>&1; then
    echo " ready!"
    break
  fi
  echo -n "."
  sleep 1
done
```

### Pitfall 6: CORS missing for Vite dev server origin
**What goes wrong:** Browser fetch from `http://localhost:5173` to `http://localhost:8080` is blocked by CORS policy.
**Why it happens:** Cross-origin requests require the server to include `Access-Control-Allow-Origin` header. Default Express has no CORS headers.
**How to avoid:** Use the `cors` package. For dev, allow `http://localhost:5173`. For production flexibility, configure via `ALLOWED_ORIGIN` env var:
```javascript
const cors = require('cors');
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || 'http://localhost:5173',
  methods: ['GET', 'PUT'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
```

---

## Code Examples

Verified patterns from official sources and established project conventions:

### Nano connection with auth credentials
```javascript
// Source: https://github.com/apache/couchdb-nano
// COUCHDB_URL includes credentials: http://admin:password@couchdb:5984
const nano = require('nano')(process.env.COUCHDB_URL);
const db = nano.use('sheets');
```

### Upsert document (create or replace)
```javascript
// Source: nano docs — insert with _id; fetch _rev for existing docs
async function upsertSheet(userId, sheetData) {
  let rev;
  try {
    const existing = await db.get(userId);
    rev = existing._rev;
  } catch (err) {
    if (err.statusCode !== 404) throw err;
  }
  return db.insert({
    ...sheetData,
    _id: userId,
    ...(rev ? { _rev: rev } : {}),
  });
}
```

### Express v5 minimal app skeleton
```javascript
// Source: https://expressjs.com
const express = require('express');
const cors = require('cors');
const app = express();

app.use(express.json());
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || 'http://localhost:5173' }));
app.use('/sheets', require('./routes/sheets'));

app.listen(8080, () => console.log('Sheet service on :8080'));
```

### Podman network and container startup (dev-server.sh additions)
```bash
NETWORK_NAME="shadowrun-net"
COUCH_NAME="shadowrun-couchdb"
SHEET_NAME="shadowrun-sheet-service"
COUCH_VOLUME="shadowrun-couchdb-data"
COUCH_PORT=5984
SHEET_PORT=8080

# Ensure network exists
podman network exists "$NETWORK_NAME" || podman network create "$NETWORK_NAME"

# Connect existing Synapse container to the network (if already running)
podman network connect "$NETWORK_NAME" shadowrun-synapse 2>/dev/null || true

# Start CouchDB
podman volume exists "$COUCH_VOLUME" || podman volume create "$COUCH_VOLUME"
podman rm -f "$COUCH_NAME" 2>/dev/null || true
podman run -d \
  --name "$COUCH_NAME" \
  --network "$NETWORK_NAME" \
  -v "$COUCH_VOLUME:/opt/couchdb/data:Z" \
  -p "$COUCH_PORT:5984" \
  -e COUCHDB_USER=admin \
  -e COUCHDB_PASSWORD="${COUCHDB_PASSWORD:-shadowrun-dev-couch}" \
  docker.io/apache/couchdb:3

# Wait for CouchDB
echo -n "Waiting for CouchDB"
for i in $(seq 1 30); do
  if curl -sf "http://localhost:${COUCH_PORT}/" > /dev/null 2>&1; then
    echo " ready!"
    break
  fi
  echo -n "."; sleep 1
done

# Create system databases (idempotent — 412 = already exists, OK)
curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD:-shadowrun-dev-couch}@localhost:${COUCH_PORT}/_users" > /dev/null || true
curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD:-shadowrun-dev-couch}@localhost:${COUCH_PORT}/_replicator" > /dev/null || true
curl -sf -X PUT "http://admin:${COUCHDB_PASSWORD:-shadowrun-dev-couch}@localhost:${COUCH_PORT}/_global_changes" > /dev/null || true

# Start Sheet Service (built from sheet-service/ Containerfile)
podman rm -f "$SHEET_NAME" 2>/dev/null || true
podman run -d \
  --name "$SHEET_NAME" \
  --network "$NETWORK_NAME" \
  -p "$SHEET_PORT:8080" \
  -e COUCHDB_URL="http://admin:${COUCHDB_PASSWORD:-shadowrun-dev-couch}@${COUCH_NAME}:5984" \
  -e SYNAPSE_INTERNAL_URL="http://shadowrun-synapse:8008" \
  -e ALLOWED_ORIGIN="http://localhost:5173" \
  localhost/shadowrun-sheet-service:latest
```

### Containerfile for Node service (non-multi-stage — appropriate for dev tool)
```dockerfile
# sheet-service/Containerfile
FROM docker.io/node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src/ ./src/
EXPOSE 8080
CMD ["node", "src/index.js"]
```
Multi-stage builds are worth the complexity only when reducing image size matters for deployment bandwidth. For a local dev setup with ~8 users, single-stage Alpine is sufficient and simpler.

### React client utility (src/lib/sheets/api.ts)
```typescript
// Follows synapseAdminFetch() pattern from src/lib/matrix/admin.ts
import { useAuthStore } from '../../stores/auth-store';

function getSheetServiceUrl(): string {
  return import.meta.env.VITE_SHEET_SERVICE_URL ?? 'http://localhost:8080';
}

async function sheetFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const { accessToken } = useAuthStore.getState();
  return fetch(`${getSheetServiceUrl()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...options.headers,
    },
  });
}

export async function fetchSheet(userId: string) {
  const res = await sheetFetch(`/sheets/${encodeURIComponent(userId)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Sheet fetch failed: ${res.status}`);
  return res.json();
}

export async function saveSheet(userId: string, sheet: unknown) {
  const res = await sheetFetch(`/sheets/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    body: JSON.stringify(sheet),
  });
  if (res.status === 401) {
    // Session expired — same pattern as Matrix session expiry handling
    useAuthStore.getState().logout();
    return;
  }
  if (!res.ok) throw new Error(`Sheet save failed: ${res.status}`);
  return res.json();
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Express 4 (de facto standard) | Express 5 (now default on npm) | March 2025 (v5.1.0 became npm latest) | `npm install express` now gets v5; async/await in middleware; promise rejection auto-forwarded to error handler |
| Nano 10 (uses `got` HTTP client) | Nano 11 (uses native `fetch`) | 2023 | Requires Node.js 18+; lighter dependency tree |
| Podman CNI networking (cni plugins) | Podman netavark + aardvark-dns | Podman 4.x | DNS enabled by default on custom networks; dnsname plugin no longer needed separately |
| `COUCHDB_SINGLE_NODE` env var (requested) | Not implemented — mount .ini file or curl system db creation | Never merged | Must handle system DB creation explicitly in dev-server.sh |

**Deprecated/outdated:**
- Podman CNI `dnsname` plugin: replaced by netavark + aardvark-dns in modern Podman (4.x+). Arch Linux ships Podman 5.x — this is already the default.
- nano 10: still works but should use nano 11 with Node 18+ (project is new, no legacy constraint).

---

## Open Questions

1. **Synapse container name on the Podman network**
   - What we know: `dev-server.sh` runs Synapse as `shadowrun-synapse` (`CONTAINER_NAME` variable). The existing script does NOT attach Synapse to a named network (no `--network` flag).
   - What's unclear: `podman network connect` can attach a running container to a new network, but only if the container is already running. The start order matters.
   - Recommendation: Add `--network shadowrun-net` to the Synapse `podman run` call in `dev-server.sh` AND add `podman network connect shadowrun-net shadowrun-synapse 2>/dev/null || true` as a fallback for already-running instances.

2. **CouchDB credentials in dev-server.sh**
   - What we know: Credentials are passed as env vars; for dev they can be simple strings.
   - What's unclear: Should they be sourced from `.env` file or hardcoded defaults?
   - Recommendation: Use shell variable with default (`${COUCHDB_PASSWORD:-shadowrun-dev-couch}`); document in `.env.example` as optional override. This matches how `VITE_MATRIX_BASE_URL` is handled.

3. **COUCHDB_URL in Node container includes credentials**
   - What we know: nano URL with embedded credentials (`http://admin:pass@host:port`) works.
   - What's unclear: Whether to split into separate `COUCHDB_HOST`, `COUCHDB_USER`, `COUCHDB_PASSWORD` env vars or use a single URL.
   - Recommendation: Use a single `COUCHDB_URL` env var for simplicity. Fewer env vars to manage.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None detected in project — this is a new Node.js service; no existing test infrastructure |
| Config file | Wave 0 gap — none yet |
| Quick run command | `cd sheet-service && npm test` (once configured) |
| Full suite command | `cd sheet-service && npm test` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SHEET-01 | `GET /sheets/:userId` returns 404 for unknown user | integration | `npm test -- --grep "GET /sheets/:userId 404"` | Wave 0 |
| SHEET-02 | `PUT /sheets/:userId` creates document on first save | integration | `npm test -- --grep "PUT creates"` | Wave 0 |
| SHEET-03 | `PUT /sheets/:userId` rejects malformed data with 400 | unit | `npm test -- --grep "PUT validation"` | Wave 0 |
| SHEET-04 | Token validation returns 401 for missing/invalid Bearer | unit | `npm test -- --grep "auth 401"` | Wave 0 |
| SHEET-05 | Token cache returns cached userId within TTL | unit | `npm test -- --grep "cache hit"` | Wave 0 |
| SHEET-06 | Node service resolves CouchDB and Synapse by hostname | manual-only | `podman exec sheet-service curl http://shadowrun-couchdb:5984/` | N/A |

**Note:** For this phase, manual integration testing via curl against the running containers is the primary verification path. Unit tests for the validation and auth cache functions are valuable additions but not the gate.

### Sampling Rate
- **Per task commit:** Start containers, smoke-test each endpoint with curl
- **Per wave merge:** Full curl test suite against running dev environment
- **Phase gate:** All three endpoints respond correctly before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `sheet-service/` directory and `package.json` — new service, doesn't exist yet
- [ ] No test framework installed — if unit tests are desired, install `node:test` (built-in, Node 18+) or `vitest`
- [ ] `.env.example` entry for `VITE_SHEET_SERVICE_URL`

*(Primary verification for this phase is curl-based integration testing against live containers, not automated unit tests. The service is small enough that manual smoke testing is the pragmatic gate.)*

---

## Sources

### Primary (HIGH confidence)
- [https://github.com/apache/couchdb-nano](https://github.com/apache/couchdb-nano) — nano version, TypeScript support, insert/get patterns, Node 18+ requirement for nano 11
- [https://docs.couchdb.org/en/stable/setup/single-node.html](https://docs.couchdb.org/en/stable/setup/single-node.html) — system database creation curl commands, single_node=true behavior
- [https://docs.podman.io/en/latest/markdown/podman-network-create.1.html](https://docs.podman.io/en/latest/markdown/podman-network-create.1.html) — DNS enabled by default on custom named networks, `--disable-dns` flag
- [https://expressjs.com/2025/03/31/v5-1-latest-release.html](https://expressjs.com/2025/03/31/v5-1-latest-release.html) — Express v5.1 is now npm latest (March 2025)
- [https://hub.docker.com/_/couchdb](https://hub.docker.com/_/couchdb) — official image name, COUCHDB_USER/COUCHDB_PASSWORD env vars, port 5984, /opt/couchdb/data volume

### Secondary (MEDIUM confidence)
- [https://github.com/apache/couchdb/discussions/2948](https://github.com/apache/couchdb/discussions/2948) — COUCHDB_SINGLE_NODE was explicitly rejected by maintainer; mount ini file or curl is the recommended approach
- [https://github.com/fastify/fastify-cors](https://github.com/fastify/fastify-cors) — @fastify/cors origin configuration patterns (referenced for comparison, Express cors package used instead)
- deepwiki.com/apache/couchdb-docker — system databases NOT auto-created confirmed; admin user created via docker.ini

### Tertiary (LOW confidence — verified against multiple sources)
- WebSearch results on Express v5 vs Fastify v5 performance comparisons — Fastify ~3x faster but irrelevant at 8 users scale
- WebSearch results on node-cache vs Map TTL — consensus supports plain Map for minimal-user services

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — nano and Express have official documentation; CouchDB image verified on Docker Hub
- Architecture: HIGH — CouchDB `_rev` upsert pattern is documented in nano official README; Podman DNS verified in official docs
- Pitfalls: HIGH for system DB creation (confirmed by official CouchDB docs + maintainer discussion); HIGH for Podman DNS (confirmed by official Podman docs); MEDIUM for Synapse URL from container (logical deduction from networking model, consistent with existing project patterns)

**Research date:** 2026-03-07
**Valid until:** 2026-06-07 (stable ecosystem — Express, nano, CouchDB, Podman are all mature; 90-day validity reasonable)

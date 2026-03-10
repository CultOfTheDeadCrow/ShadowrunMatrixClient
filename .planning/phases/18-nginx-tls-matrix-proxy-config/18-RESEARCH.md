# Phase 18: nginx TLS + Matrix Proxy Config - Research

**Researched:** 2026-03-10
**Domain:** nginx reverse proxy, Matrix homeserver routing, WebSocket proxying, docker-compose nginx service
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| PROXY-01 | nginx proxies `/_matrix/*` and `/_synapse/*` to Synapse via `location ~ ^(/_matrix|/_synapse)` with no trailing slash on `proxy_pass http://synapse:8008` | Critical: trailing slash causes URI rewriting that breaks Matrix federation signature verification. Regex location block must cover both prefixes to avoid silent 404s on `/_synapse/admin/*` calls |
| PROXY-02 | nginx proxies `/sheets/*` to sheet-service internal endpoint (port 8080) | sheet-service listens on `:8080` per `src/index.js`; routes registered at `/sheets`; compose service name is `sheet-service` |
| PROXY-03 | nginx serves `.well-known/matrix/client` and `.well-known/matrix/server` JSON endpoints | Must return exact JSON shapes with correct Content-Type; no trailing slash issues; exact paths matter for Matrix spec compliance |
| PROXY-04 | `client_max_body_size 50M` configured in nginx | Default nginx `client_max_body_size` is 1MB; homeserver.yaml already sets `max_upload_size: 50M`; both must agree |
| PROXY-05 | WebSocket upgrade headers configured (`Connection: upgrade`, `Upgrade: $http_upgrade`) | Matrix sync long-poll and sync v3 rely on keep-alive connections; `Connection: upgrade` + `Upgrade: $http_upgrade` headers must be forwarded |

</phase_requirements>

---

## Summary

Phase 18 rewrites the existing `nginx.conf` (currently a minimal SPA server on port 80) into a full reverse proxy configuration that routes Matrix API traffic, sheet-service API traffic, and serves static React files — all with correct upload limits, WebSocket headers, and `.well-known` endpoints. The nginx container is the `frontend` service already in `docker-compose.yml`, built from the project's `Containerfile` with `nginx:alpine` as the serve stage.

The biggest correctness risks in nginx Matrix proxy configuration are: (1) trailing slash on `proxy_pass` — it causes nginx to rewrite the URI path, breaking Matrix federation signature verification and admin API paths; (2) undersized location block — using `/_synapse/client` instead of `^(/_matrix|/_synapse)` silently 404s the admin dashboard's `/_synapse/admin/v1/*` calls. Both are documented in STATE.md as known pitfalls for this project.

Phase 18 is deliberately scoped to proxy configuration only — no TLS, no certbot. The HTTP-only configuration (port 80) must be correct and complete before Phase 19 adds TLS, because Phase 19 needs the ACME challenge location block to already exist and nginx must start successfully on port 80 for certbot's webroot challenge to work. The `.well-known/acme-challenge/` location block should be included in Phase 18's nginx.conf to avoid a Phase 19 chicken-and-egg problem.

**Primary recommendation:** Write a single `nginx.conf` that handles all five PROXY-* requirements on port 80 (HTTP only), and include the ACME challenge location so Phase 19 can add TLS without re-editing the proxy logic. The `frontend` compose service is the nginx container; no new compose service is needed.

---

## Standard Stack

### Core
| Component | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| nginx | alpine (current in Containerfile) | Reverse proxy + static file server | Already used as the `frontend` container stage-2; no new image needed |
| nginx:alpine | pinned via `FROM docker.io/nginx:alpine` in Containerfile | All proxy logic, static serving | Already in use; phase adds location blocks only |

### Supporting
| Component | Purpose | When to Use |
|---------|---------|-------------|
| `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for` | Passes client IP to Synapse | Required — homeserver.yaml has `x_forwarded: true`; without this header Synapse cannot honour it |
| `proxy_set_header X-Forwarded-Proto $scheme` | Passes protocol to Synapse | Required — `public_baseurl` uses `https://`; Synapse uses this to detect the protocol |
| `proxy_set_header Host $host` | Passes original Host header | Required for proper Synapse hostname resolution |
| `proxy_http_version 1.1` | HTTP/1.1 for WebSocket upgrade | Required — WebSocket upgrade (`Connection: upgrade`) only works with HTTP/1.1 |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Single `nginx.conf` in project root (current pattern) | Separate `nginx/` directory with multiple includes | Project already has `nginx.conf` at root, Containerfile copies it directly; keep existing pattern for simplicity |
| Building nginx into the frontend image | Separate nginx compose service | The `frontend` service IS nginx; no separate service needed; this is already the established architecture |

---

## Architecture Patterns

### What Already Exists

The `Containerfile` builds the React app in stage 1, then serves it from `nginx:alpine` in stage 2:

```dockerfile
# Stage 2: Serve with nginx
FROM docker.io/nginx:alpine AS serve
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

The current `nginx.conf` (project root) is a minimal SPA server:

```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;
    gzip on;
    gzip_types text/html text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1024;
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Phase 18 rewrites this file. The Containerfile and compose service require no changes.

### Recommended nginx.conf Structure

```nginx
server {
    listen 80;
    server_name _;

    # PROXY-04: upload size limit — must match homeserver.yaml max_upload_size: 50M
    client_max_body_size 50M;

    # Gzip for web assets (retain from existing config)
    gzip on;
    gzip_types text/html text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1024;

    # PROXY-01: Matrix and Synapse admin API — regex location, no trailing slash on proxy_pass
    location ~ ^(/_matrix|/_synapse) {
        proxy_pass http://synapse:8008;   # NO trailing slash — ever
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # PROXY-05: WebSocket upgrade headers
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        # Long-poll support
        proxy_read_timeout 60s;
    }

    # PROXY-02: Sheet service API
    location /sheets {
        proxy_pass http://sheet-service:8080;   # NO trailing slash
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # PROXY-03: Matrix well-known endpoints
    location = /.well-known/matrix/client {
        return 200 '{"m.homeserver":{"base_url":"https://YOUR_DOMAIN"},"m.identity_server":{"base_url":"https://vector.im"}}';
        add_header Content-Type application/json;
        add_header Access-Control-Allow-Origin *;
    }

    location = /.well-known/matrix/server {
        return 200 '{"m.server":"YOUR_DOMAIN:443"}';
        add_header Content-Type application/json;
        add_header Access-Control-Allow-Origin *;
    }

    # ACME challenge (needed for Phase 19 — include now to avoid Phase 19 re-edit)
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    # React SPA — fallback for all other paths
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### Pattern 1: Matrix API Location Block — Regex, No Trailing Slash

**What:** A regex location block that matches both `/_matrix` and `/_synapse` prefix paths, proxying to Synapse with no URI modification.

**When to use:** PROXY-01 — all Matrix client API and admin API traffic.

```nginx
# Source: nginx documentation + STATE.md locked decision
location ~ ^(/_matrix|/_synapse) {
    proxy_pass http://synapse:8008;
    # ^^ NO trailing slash. No path. Ever.
    # With trailing slash: location ~ ^(/_matrix|/_synapse) { proxy_pass http://synapse:8008/; }
    # nginx would rewrite /_matrix/client/v3/sync → /client/v3/sync — breaks everything.
}
```

**Why `~` not `^~`:** The `~` prefix means regex match. The `^~` prefix means "longest prefix match, no regex" — which doesn't work here because we need to match a prefix pattern with regex alternation `(/_matrix|/_synapse)`.

**Why `~ ^(/_matrix|/_synapse)` not `location /_matrix`:** The literal prefix block `location /_matrix` would not cover `/_synapse`. Two separate location blocks would work but a single regex is cleaner and matches both in one declaration.

### Pattern 2: WebSocket Upgrade Headers

**What:** Required headers for Matrix sync long-poll connections to stay open.

```nginx
# Source: nginx WebSocket proxying docs
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
```

**Why `Connection "upgrade"` not `Connection $connection_upgrade`:** The `$connection_upgrade` map variable requires a map block in the global nginx context. Using the literal string `"upgrade"` in the location block is simpler and correct for this use case. The map approach is only needed when you have mixed WebSocket and non-WebSocket connections in the same location and need to conditionally set Connection to "close" for non-upgrade requests. For Matrix, always forwarding the upgrade header is safe.

**proxy_read_timeout:** Matrix sync polls can hold open for 30 seconds by default. nginx's default `proxy_read_timeout` is 60s — adequate. No change needed unless Synapse timeout exceeds this.

### Pattern 3: `.well-known` Endpoints

**What:** Nginx returns static JSON for Matrix well-known discovery without hitting Synapse.

```nginx
# Source: Matrix Client-Server spec, Section 2.1
location = /.well-known/matrix/client {
    return 200 '{"m.homeserver":{"base_url":"https://YOUR_DOMAIN"},"m.identity_server":{"base_url":"https://vector.im"}}';
    add_header Content-Type application/json;
    add_header Access-Control-Allow-Origin *;
}

location = /.well-known/matrix/server {
    return 200 '{"m.server":"YOUR_DOMAIN:443"}';
    add_header Content-Type application/json;
    add_header Access-Control-Allow-Origin *;
}
```

**Why `= /` (exact match):** The `=` prefix forces an exact URI match, which is faster than regex and prevents these locations from matching sub-paths.

**Access-Control-Allow-Origin:** Matrix clients may perform cross-origin discovery requests. The CORS header is required for browser clients to read the JSON response.

**Domain placeholder:** The well-known JSON must contain the real production domain. Since `nginx.conf` is built into the Docker image (baked at `docker compose build` time), the domain is a placeholder that the deployer replaces before building. This is consistent with the `YOUR_*` placeholder pattern established in Phase 17.

### Pattern 4: Location Block Specificity Order

nginx matches location blocks in this priority order:
1. `=` exact match (highest priority)
2. `^~` prefix match (no regex)
3. `~` or `~*` regex match (first match wins in file order)
4. Longest prefix match (lowest priority for `/`)

For this config, the ordering implication:
- `location = /.well-known/matrix/client` (exact) matches before any regex
- `location ~ ^(/_matrix|/_synapse)` (regex) matches before the prefix `/`
- `location /sheets` (prefix) matches `/sheets/*` before the catch-all `/`
- `location /` (prefix catch-all) matches everything else

No conflicts. The `.well-known/acme-challenge/` block is also exact-prefix `location /.well-known/acme-challenge/` which resolves correctly.

### Anti-Patterns to Avoid

- **`proxy_pass http://synapse:8008/;` (trailing slash):** nginx strips the matched location prefix and replaces it with the trailing-slash path. `/_matrix/client/v3/sync` becomes `/client/v3/sync`. Synapse returns 404. Never add a trailing slash or path to the proxy_pass target for Matrix.
- **`location /_synapse/client`:** Too narrow. `/_synapse/admin/v1/*` calls for the admin dashboard will 404. Use the regex `^(/_matrix|/_synapse)`.
- **Missing `proxy_http_version 1.1`:** Without HTTP/1.1, the Upgrade header cannot be sent, breaking WebSocket negotiation.
- **Forgetting `client_max_body_size`:** nginx's default is 1MB. File uploads and media uploads will fail with `413 Request Entity Too Large`. Must match homeserver.yaml `max_upload_size: 50M`.
- **Omitting `X-Forwarded-For`:** homeserver.yaml already has `x_forwarded: true`. If nginx doesn't pass the header, Synapse reads it as empty and falls back to the nginx container IP for all rate limiting.
- **Using `proxy_pass http://sheet-service:8080/;` with trailing slash for `/sheets` location:** The `/sheets` prefix would be stripped. Sheet-service routes are registered at `/sheets` in Express. Stripping it would route to `/` which doesn't exist.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| ACME challenge file serving | Custom location with alias | `location /.well-known/acme-challenge/ { root /var/www/certbot; }` | nginx's built-in static file serving with root directive handles this correctly; certbot webroot drops files into this directory |
| `.well-known` JSON serving | A microservice or Synapse delegation | nginx `return 200` with static JSON | Static JSON in nginx config is trivial, requires no additional service, and is the standard approach for private non-federated servers |
| WebSocket connection mapping | Custom nginx module | `proxy_http_version 1.1` + Upgrade headers | Built into nginx core; no modules needed |
| Upload buffering | Custom proxy buffer tuning | Accept nginx defaults | Default proxy buffering is adequate for 50MB uploads; tuning is premature for 8 users |

**Key insight:** nginx handles all five PROXY-* requirements with built-in directives. No custom modules, no Lua, no additional services.

---

## Common Pitfalls

### Pitfall 1: Trailing Slash on proxy_pass (CRITICAL)
**What goes wrong:** All Matrix API requests get URI-rewritten. `/_matrix/client/v3/sync` becomes `/client/v3/sync`. Synapse returns 404 for everything. Federation breaks (signature verification uses the full URI path).
**Why it happens:** When `proxy_pass` has a URI component (including a bare trailing slash), nginx strips the location prefix from the request URI and replaces it with the proxy_pass URI. `proxy_pass http://synapse:8008;` (no trailing slash) passes the full original URI unchanged. `proxy_pass http://synapse:8008/;` rewrites it.
**How to avoid:** `proxy_pass http://synapse:8008;` — no trailing slash, no path, no exceptions. This is documented in STATE.md and must be verified in the plan's automated check.
**Warning signs:** All Matrix API calls return 404; Synapse logs show requests hitting non-existent paths.

### Pitfall 2: Narrow Synapse Location Block
**What goes wrong:** `location /_synapse/client` matches `/_synapse/client/*` but NOT `/_synapse/admin/*`. The admin dashboard makes API calls to `/_synapse/admin/v1/users` which get served by the SPA catch-all (`try_files`), returning `index.html` instead of a 404, causing confusing silent failures.
**Why it happens:** The minimal pattern `/_synapse/client` only covers one Synapse API namespace. The admin dashboard uses `/_synapse/admin/v1/` which is a different namespace.
**How to avoid:** Use `location ~ ^(/_matrix|/_synapse)` — covers all Matrix client API, server API, and all Synapse admin API paths in one block.
**Warning signs:** Matrix chat works but admin dashboard returns empty results or 200 with HTML instead of JSON.

### Pitfall 3: Missing `proxy_http_version 1.1` for WebSocket
**What goes wrong:** Matrix sync long-poll connections may time out early or fail to upgrade. The `Upgrade` header cannot be sent over HTTP/1.0 connections.
**Why it happens:** nginx defaults to HTTP/1.0 for upstream connections when using `proxy_pass`. HTTP/1.0 does not support the `Connection: upgrade` mechanism.
**How to avoid:** Always include `proxy_http_version 1.1;` in the Matrix proxy location block.
**Warning signs:** Real-time sync stops working; clients need to reconnect frequently; browser shows WebSocket upgrade failures in the network tab.

### Pitfall 4: `client_max_body_size` Not Set or Set in Wrong Context
**What goes wrong:** File uploads larger than 1MB fail with HTTP 413. Users cannot upload images or files in chat.
**Why it happens:** nginx defaults to `client_max_body_size 1m`. The directive must be in the `server` block (or `http` block) to apply globally. If only set in a sub-location, other location blocks still use the default.
**How to avoid:** Set `client_max_body_size 50M;` in the `server` block so it applies to all locations including the Matrix proxy location.
**Warning signs:** HTTP 413 in browser network tab for uploads > 1MB; Synapse never sees the request.

### Pitfall 5: `.well-known` JSON Domain Mismatch
**What goes wrong:** Matrix clients discover the wrong homeserver URL from `.well-known`. Clients attempt to connect to the wrong endpoint.
**Why it happens:** The `nginx.conf` is baked into the Docker image at build time. If the deployer builds before updating the `YOUR_DOMAIN` placeholder, the static JSON contains the placeholder literal.
**How to avoid:** The `nginx.conf` should document the placeholder clearly with a comment. The DEPLOY.md (Phase 20) must include "replace YOUR_DOMAIN in nginx.conf" as a step before `docker compose build`.
**Warning signs:** Matrix clients auto-discover fails; users cannot log in without specifying the server URL manually.

### Pitfall 6: `Connection: upgrade` vs `Connection $connection_upgrade`
**What goes wrong:** If `Connection: upgrade` is sent for non-WebSocket requests, some HTTP/1.1 servers interpret it as a connection upgrade request. This is generally harmless for Synapse but not technically correct.
**Why it happens:** The `Connection "upgrade"` literal always sends the Upgrade header. The `$connection_upgrade` map variable only sends it when `Upgrade` is present in the request.
**How to avoid:** For this project (small private server, Matrix only), always sending `Connection: upgrade` is acceptable and simpler. The map variable approach is only worth adding if there are non-WebSocket upstreams sharing the same location block. Matrix sync does use WebSocket upgrade, so this is correct.
**Warning signs:** None — this pitfall has no visible failure mode for this configuration.

### Pitfall 7: `frontend` Service Port Binding Conflict (Phase 18 vs Production)
**What goes wrong:** The current compose has `ports: - "80:80"` on the `frontend` service. Phase 19 will need port 443 added as well. Phase 18 must not change this port binding (TLS is Phase 19's scope).
**Why it happens:** Scope creep — it's tempting to add `443:443` while editing the nginx config. Phase 19 handles that.
**How to avoid:** Phase 18 changes only `nginx.conf`. The compose `ports:` block is untouched until Phase 19.

---

## Code Examples

### Complete Phase 18 nginx.conf (verified pattern)

```nginx
# nginx.conf — Phase 18: Proxy config, no TLS (TLS added in Phase 19)
# Deployer: replace YOUR_DOMAIN with your actual domain before docker compose build
#
# PROXY-01: Matrix/Synapse proxy (no trailing slash on proxy_pass — ever)
# PROXY-02: Sheet service proxy
# PROXY-03: .well-known Matrix endpoints
# PROXY-04: client_max_body_size 50M
# PROXY-05: WebSocket upgrade headers

server {
    listen 80;
    server_name _;

    # PROXY-04: match homeserver.yaml max_upload_size: 50M
    client_max_body_size 50M;

    # Gzip compression for web assets
    gzip on;
    gzip_types text/html text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1024;

    # PROXY-01 + PROXY-05: Matrix API and Synapse admin — regex, no trailing slash
    location ~ ^(/_matrix|/_synapse) {
        proxy_pass http://synapse:8008;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # PROXY-05: WebSocket / long-poll support
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 60s;
    }

    # PROXY-02: Sheet service API
    location /sheets {
        proxy_pass http://sheet-service:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # PROXY-03: Matrix well-known client discovery
    location = /.well-known/matrix/client {
        return 200 '{"m.homeserver":{"base_url":"https://YOUR_DOMAIN"},"m.identity_server":{"base_url":"https://vector.im"}}';
        add_header Content-Type application/json;
        add_header Access-Control-Allow-Origin *;
    }

    # PROXY-03: Matrix well-known server discovery
    location = /.well-known/matrix/server {
        return 200 '{"m.server":"YOUR_DOMAIN:443"}';
        add_header Content-Type application/json;
        add_header Access-Control-Allow-Origin *;
    }

    # ACME challenge for Phase 19 certbot webroot (include now to avoid re-edit)
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    # React SPA — all other paths serve index.html (client-side routing)
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### Compose Changes Required for Phase 18

None required for the proxy config itself. The `frontend` service already builds from the `Containerfile` which copies `nginx.conf`. The only change is to `nginx.conf` itself.

However, for Phase 19 compatibility, the `frontend` service will need a volume mount for the ACME webroot. Phase 18 should add the volume declaration in advance if the planner decides to prepare the compose for Phase 19:

```yaml
# Addition to frontend service (OPTIONAL — Phase 19 will add this if not done in Phase 18)
frontend:
  volumes:
    - acme_webroot:/var/www/certbot:ro

# Addition to volumes block
volumes:
  acme_webroot:
```

**Decision for planner:** Whether to add the `acme_webroot` volume wiring in Phase 18 or Phase 19. Arguments:
- Phase 18: fewer compose changes in Phase 19; cleaner separation of concerns
- Phase 19: Phase 18 is nginx.conf only; keeping Phase 19 self-contained is simpler if Phase 18 fails

Recommendation: Add the volume mount in Phase 19 only. Phase 18 is nginx.conf rewrite only. Phase 19 owns all certbot/TLS compose changes.

### Automated Verification Commands

```bash
# Verify no trailing slash on synapse proxy_pass
grep 'proxy_pass http://synapse:8008' nginx.conf | grep -v 'http://synapse:8008;$'
# should return no output (empty = no trailing slash)

# Verify Matrix location covers both prefixes
grep 'location.*_matrix.*_synapse' nginx.conf
# should match: location ~ ^(/_matrix|/_synapse)

# Verify WebSocket headers present
grep 'Upgrade\|proxy_http_version 1.1' nginx.conf

# Verify upload size
grep 'client_max_body_size 50M' nginx.conf

# Verify well-known locations
grep '\.well-known/matrix' nginx.conf

# Docker build validation (builds the image; catches nginx config syntax errors)
docker compose build frontend 2>&1 | tail -5
# nginx:alpine runs `nginx -t` style config test during container startup

# nginx config syntax test (after build)
docker compose run --rm frontend nginx -t
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Separate nginx service in compose | nginx baked into frontend image (multi-stage Containerfile) | Project v1.0 architecture decision | Simpler; no separate nginx service needed; one fewer container |
| `proxy_pass http://synapse:8008/;` (trailing slash) | `proxy_pass http://synapse:8008;` (no trailing slash) | nginx docs always stated this; common pitfall | Matrix API paths pass through unmodified |
| `location /_synapse/client` (narrow) | `location ~ ^(/_matrix|/_synapse)` (broad regex) | STATE.md locked decision | Covers admin API paths |
| `Connection: close` in proxy headers | `Connection: upgrade` + `Upgrade: $http_upgrade` | WebSocket support requirement | Matrix sync long-poll connections stay open |

**Deprecated/outdated:**
- Minimal SPA-only `nginx.conf` (current state): Does not proxy to Synapse or sheet-service; all API calls fail
- `listen 80` only: Phase 19 will add `listen 443 ssl` — Phase 18 must leave the server block structured to accept this addition cleanly

---

## Open Questions

1. **`acme_webroot` volume — Phase 18 or Phase 19**
   - What we know: The ACME challenge location `location /.well-known/acme-challenge/ { root /var/www/certbot; }` in `nginx.conf` requires the `acme_webroot` volume to be mounted at `/var/www/certbot` in the frontend container
   - What's unclear: Whether Phase 18 should wire the compose volume mount (even though certbot doesn't exist until Phase 19)
   - Recommendation: Add ACME location block to `nginx.conf` in Phase 18 (safe — nginx ignores a root dir that doesn't exist until a request hits it). Defer the volume mount to Phase 19, which owns all certbot compose changes. If the volume isn't mounted, the location block will return 404 — harmless until Phase 19.

2. **`proxy_read_timeout` for Matrix sync**
   - What we know: Matrix `/sync` requests have a `timeout` parameter (default 30s). nginx default `proxy_read_timeout` is 60s.
   - What's unclear: Whether Element Web (or the custom Matrix SDK client in this project) uses longer timeouts than 60s
   - Recommendation: Keep `proxy_read_timeout 60s;` explicitly set on the Matrix location block. This is defensive documentation and overrides any global default. If users experience disconnects, increase to 120s in Phase 20.

3. **Sheet-service CORS interaction with nginx proxy**
   - What we know: `sheet-service/src/index.js` sets `ALLOWED_ORIGIN: ${ALLOWED_ORIGIN:-http://localhost}`. Once nginx proxies `/sheets`, the `ALLOWED_ORIGIN` env var should be updated to the production domain.
   - What's unclear: Whether Phase 18 should update `.env.example` / `ALLOWED_ORIGIN` value, or whether this is deferred to Phase 20 DEPLOY.md
   - Recommendation: Phase 18 adds a note in `nginx.conf` comments and defers `ALLOWED_ORIGIN` documentation to Phase 20 DEPLOY.md. The service still functions without CORS update for same-origin access through nginx.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | nginx config syntax test via `docker compose run --rm frontend nginx -t` |
| Config file | `nginx.conf` (project root) |
| Quick run command | `grep -c 'proxy_pass\|client_max_body_size\|well-known\|Upgrade' nginx.conf` |
| Full suite command | `docker compose build frontend 2>&1 && docker compose run --rm frontend nginx -t 2>&1` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PROXY-01 | Matrix/Synapse location block present with no trailing slash | smoke | `grep 'location ~ \^(/_matrix\|/_synapse)' nginx.conf && grep 'proxy_pass http://synapse:8008;' nginx.conf` | ✅ `nginx.conf` exists, needs content update |
| PROXY-02 | Sheet-service proxy location present | smoke | `grep 'proxy_pass http://sheet-service:8080' nginx.conf` | ✅ same file |
| PROXY-03 | Well-known locations present | smoke | `grep -c 'well-known/matrix' nginx.conf \| grep -q 2` | ✅ same file |
| PROXY-04 | Upload size configured | smoke | `grep 'client_max_body_size 50M' nginx.conf` | ✅ same file |
| PROXY-05 | WebSocket headers present | smoke | `grep 'proxy_http_version 1.1' nginx.conf && grep 'Upgrade' nginx.conf` | ✅ same file |

### Sampling Rate
- **Per task commit:** `grep 'proxy_pass http://synapse:8008;' nginx.conf` (no trailing slash check)
- **Per wave merge:** `docker compose build frontend 2>&1 | tail -3`
- **Phase gate:** `docker compose run --rm frontend nginx -t 2>&1` — nginx parses its own config on startup; syntax errors fail the test

### Wave 0 Gaps
None — `nginx.conf` already exists. Phase 18 is a rewrite of the existing file. No new infrastructure needed before implementation begins.

---

## Sources

### Primary (HIGH confidence)
- `.planning/STATE.md` — Locked decisions: `proxy_pass` no trailing slash, `^(/_matrix|/_synapse)` location block, `x_forwarded: true` already in homeserver.yaml, Hetzner Cloud Firewall (ports 22/80/443 only), two-phase cert bootstrap
- `nginx.conf` (project root) — Existing config showing current SPA-only state; confirms rewrite scope
- `Containerfile` — Confirms nginx:alpine is the serve stage; confirms `COPY nginx.conf /etc/nginx/conf.d/default.conf` is the config deployment pattern
- `docker-compose.yml` — Confirms service names: `synapse`, `sheet-service`; confirms `frontend` service is the nginx container
- `sheet-service/src/index.js` — Confirms sheet-service listens on port 8080; routes registered at `/sheets`
- `synapse/homeserver.yaml.template` — Confirms `x_forwarded: true` set, `max_upload_size: 50M` — both must align with nginx config

### Secondary (MEDIUM confidence)
- nginx documentation on `proxy_pass` URI rewriting behavior — trailing slash semantics are well-documented; the no-trailing-slash rule for Matrix is a direct consequence of this behavior
- Matrix Client-Server spec Section 2.1 — `.well-known/matrix/client` JSON shape: `{"m.homeserver":{"base_url":"..."}}`; Access-Control-Allow-Origin required for browser clients
- nginx WebSocket proxying guide — `proxy_http_version 1.1` + `Upgrade` + `Connection` headers are the documented pattern

### Tertiary (LOW confidence)
- Community nginx + Synapse config examples confirming the `^(/_matrix|/_synapse)` regex pattern — consistent across multiple deployments but not from an official nginx or Matrix source

---

## Metadata

**Confidence breakdown:**
- PROXY-01 (trailing slash, location block): HIGH — locked in STATE.md; nginx proxy_pass URI rewriting is documented behavior
- PROXY-02 (sheet-service proxy): HIGH — port confirmed from source code; compose service name confirmed from compose file
- PROXY-03 (well-known JSON): HIGH — Matrix spec defines the exact JSON shape; nginx `return 200` pattern is straightforward
- PROXY-04 (upload size): HIGH — `client_max_body_size` is standard nginx directive; 50M matches homeserver.yaml
- PROXY-05 (WebSocket headers): HIGH — nginx WebSocket proxying is well-documented; `proxy_http_version 1.1` requirement is fundamental
- ACME challenge location: HIGH — standard certbot webroot pattern; included now to avoid Phase 19 re-edit

**Research date:** 2026-03-10
**Valid until:** 2026-06-10 (nginx stable; Matrix proxy patterns are stable; Synapse API paths stable)

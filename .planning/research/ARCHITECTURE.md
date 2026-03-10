# Architecture Research

**Domain:** Single-VPS production deployment — Matrix chat app (nginx + Synapse + sheet-service + CouchDB)
**Researched:** 2026-03-09
**Confidence:** HIGH (official Synapse reverse proxy docs + established certbot/nginx patterns + direct codebase inspection)

---

## Scope Note

This document supersedes the v1.2 architecture document (which covered character sheets and dice integration, all shipped). v1.3 is purely infrastructure: making the existing app stack deployable on a Hetzner CX22 VPS with HTTPS.

v1.3 changes:
1. **Synapse added to docker-compose.yml** — currently running via Podman `dev-server.sh`, must join compose
2. **nginx reconfigured** — from static-only to TLS terminator + reverse proxy for `/_matrix/*` and `/_synapse/*`
3. **Let's Encrypt certificates** — via certbot webroot challenge, shared volume between certbot and nginx
4. **CouchDB secrets** — migrate from `external: true` swarm secrets to file-based secrets (works without swarm)
5. **VITE_HOMESERVER_URL** — baked at build time, must match the single production domain
6. **Port exposure strategy** — only 80/443 to host; all backend services internal to `shadowrun-net`

No React code changes. No matrix-js-sdk changes. No sheet-service logic changes. This is 100% infrastructure.

---

## Existing Architecture (v1.2 shipped, current compose)

```
docker-compose.yml (current):
  frontend     → builds React SPA, nginx serves static on :80, exposed to host
  sheet-service → Node/Express :8080, exposed to 127.0.0.1:8080 on host
  couchdb      → CouchDB :5984, exposed to 127.0.0.1:5984 on host

NOT in compose:
  synapse      → runs via dev-server.sh (Podman, separate container, :8008 on host)

Network: shadowrun-net (Docker network, all compose services share it)

Secrets: external: true (requires pre-created Docker secrets — swarm-style, fails on plain compose)

nginx.conf (current):
  listen 80
  location / → try_files (SPA fallback)
  No TLS. No proxy. No /_matrix/* routing.

VITE_HOMESERVER_URL: baked at build time via ARG in Containerfile
VITE_SHEET_SERVICE_URL: baked at build time via ARG in Containerfile
```

---

## Target Architecture (v1.3 production)

```
Internet
    │ :443 (HTTPS) + :80 (HTTP→HTTPS redirect)
    ▼
┌─────────────────────────────────────────────────────────┐
│  nginx (frontend container — modified)                   │
│  Port 80:  ACME challenge path + redirect to 443         │
│  Port 443: TLS termination (Let's Encrypt cert)          │
│    location /_matrix/*     → proxy → synapse:8008        │
│    location /_synapse/*    → proxy → synapse:8008        │
│    location /sheets/*      → proxy → sheet-service:8080  │
│    location /              → static SPA (index.html)     │
└────────┬──────────────────┬──────────────────────────────┘
         │ internal         │ internal
         │ shadowrun-net    │ shadowrun-net
         ▼                  ▼
┌──────────────────┐  ┌──────────────────────┐
│  synapse          │  │  sheet-service        │
│  :8008 (internal) │  │  :8080 (internal)     │
│  NOT on host      │  │  NOT on host          │
└──────────────────┘  └──────────────────────┘
         │ internal shadowrun-net
         ▼
┌──────────────────┐  ┌──────────────────────┐
│  couchdb          │  │  certbot (one-shot)   │
│  :5984 (internal) │  │  writes certs to vol  │
│  NOT on host      │  │  then exits           │
└──────────────────┘  └──────────────────────┘

Volumes:
  synapse_data    → /data inside synapse container (homeserver.yaml, media, sqlite/postgres)
  couchdb_data    → /opt/couchdb/data (existing)
  letsencrypt     → /etc/letsencrypt (certbot writes, nginx reads)
  acme_webroot    → /.well-known/acme-challenge (certbot writes, nginx serves)
```

---

## Component Responsibilities

| Component | Role | Modified vs New |
|-----------|------|-----------------|
| nginx (frontend) | TLS termination, Synapse reverse proxy, sheet-service proxy, SPA static serving | MODIFIED (nginx.conf rewrite, port 443 added) |
| synapse | Matrix homeserver | NEW to compose (was Podman-only) |
| sheet-service | Character sheet REST API | UNCHANGED (code) |
| couchdb | Sheet data persistence | UNCHANGED (code), secrets mechanism changes |
| certbot | One-shot certificate issuance + renewal cron | NEW service |
| synapse_data volume | Synapse config + media store | NEW volume |
| letsencrypt volume | TLS certificates | NEW volume |
| acme_webroot volume | ACME http-01 challenge files | NEW volume |

---

## docker-compose.yml: What Changes and How

### 1. Synapse Service (NEW)

```yaml
synapse:
  image: docker.io/matrixdotorg/synapse:latest
  container_name: shadowrun-synapse
  restart: unless-stopped
  volumes:
    - synapse_data:/data
    # homeserver.yaml lives inside the volume at /data/homeserver.yaml
    # it is committed to the repo as homeserver.yaml.prod.template and
    # copied into the volume on first deploy (see DEPLOY.md)
  environment:
    SYNAPSE_CONFIG_DIR: /data
    SYNAPSE_CONFIG_PATH: /data/homeserver.yaml
    # UID/GID defaults (991:991) are fine; synapse_data volume is owned by them
  networks:
    - default   # shadowrun-net — same network as all other services
  depends_on:
    - couchdb   # not a hard dep, but avoids confusing startup race in logs
  healthcheck:
    test: ["CMD", "curl", "-fSs", "http://localhost:8008/health"]
    interval: 30s
    timeout: 10s
    retries: 5
    start_period: 60s  # Synapse startup is slow (10-30s typical)
```

Key decisions:
- `image: matrixdotorg/synapse:latest` — same image as dev-server.sh; no custom build needed
- `/data` is the standard volume mount point for this image (per Docker Hub docs)
- homeserver.yaml goes inside the volume, not bind-mounted from repo root — avoids file ownership issues (the container runs as uid 991, which does not own host files)
- Synapse is NOT exposed to the host on any port — nginx on the same network proxies it internally

### 2. nginx Configuration (MODIFIED)

The `Containerfile` for the frontend already copies `nginx.conf` into the image at build time. The nginx.conf must be rewritten for production.

**nginx.conf (production):**

```nginx
# HTTP server: ACME challenge + redirect all other traffic to HTTPS
server {
    listen 80;
    server_name app.domain.com;  # templated — set per deployment

    # ACME http-01 challenge (certbot webroot)
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    # Redirect everything else to HTTPS
    location / {
        return 301 https://$host$request_uri;
    }
}

# HTTPS server: TLS termination + proxy + static
server {
    listen 443 ssl;
    server_name app.domain.com;

    ssl_certificate     /etc/letsencrypt/live/app.domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.domain.com/privkey.pem;

    # Synapse Matrix client-server + admin APIs
    # IMPORTANT: no trailing slash after proxy_pass port — nginx would
    # rewrite the URI and break Synapse's signature verification
    location ~ ^(/_matrix|/_synapse) {
        proxy_pass http://synapse:8008;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Host $host;
        proxy_http_version 1.1;
        # Match homeserver.yaml max_upload_size (50M recommended)
        client_max_body_size 50M;
    }

    # Sheet service API
    location /sheets/ {
        proxy_pass http://sheet-service:8080/sheets/;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Host $host;
    }

    # SPA static files with React Router fallback
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Gzip
    gzip on;
    gzip_types text/html text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1024;
}
```

**Nginx official warning (HIGH confidence, from Synapse docs):** Do NOT add a trailing slash or path after the port in `proxy_pass` for the `/_matrix` block. `proxy_pass http://synapse:8008/;` would cause nginx to rewrite the URI path and break Synapse's federation signature verification.

### 3. VITE_HOMESERVER_URL — Baked-at-Build-Time Constraint

The React SPA bakes `VITE_HOMESERVER_URL` into the JS bundle at Vite build time (Containerfile `ARG VITE_HOMESERVER_URL` → `ENV` → `npm run build`). There is no runtime substitution.

**Production resolution:** With nginx proxying `/_matrix/*` and `/_synapse/*` to Synapse on the same domain, `VITE_HOMESERVER_URL` becomes the same domain as the app. Set it to `https://app.domain.com` (no trailing slash) at build time.

```yaml
# docker-compose.yml frontend service build args
frontend:
  build:
    args:
      VITE_HOMESERVER_URL: ${VITE_HOMESERVER_URL}       # = https://app.domain.com
      VITE_SHEET_SERVICE_URL: ${VITE_SHEET_SERVICE_URL} # = https://app.domain.com
```

Both `VITE_HOMESERVER_URL` and `VITE_SHEET_SERVICE_URL` collapse to the same domain in production — the React app hits `https://app.domain.com/_matrix/*` for Matrix, and `https://app.domain.com/sheets/*` for the sheet service. nginx routes them to the correct backend container.

**Important:** The build happens during `docker compose build`. The `.env` file on the server must have these vars set before building. The built image is environment-specific — you cannot swap domains without rebuilding.

### 4. Let's Encrypt Certificate Management (certbot)

The webroot challenge pattern: certbot writes a challenge file, nginx serves it at `/.well-known/acme-challenge/`, Let's Encrypt verifies, certbot writes the cert.

**Shared volumes:**
- `acme_webroot` — certbot writes challenge files; nginx serves them via the HTTP server block
- `letsencrypt` — certbot writes the issued certificate and key; nginx reads them in the HTTPS block

**certbot service in compose:**

```yaml
certbot:
  image: certbot/certbot:latest
  volumes:
    - letsencrypt:/etc/letsencrypt
    - acme_webroot:/var/www/certbot
  # No command here — run manually for initial issuance and renewal
  # See DEPLOY.md for the certbot certonly command
  entrypoint: /bin/sh
  command: -c "trap exit TERM; while :; do certbot renew; sleep 12h & wait $${!}; done"
  restart: unless-stopped
```

The `certbot renew` loop pattern (sleep 12h) is the standard docker-compose certbot approach (MEDIUM confidence — widely used community pattern, confirmed by multiple 2024-2025 sources).

**Initial certificate issuance** cannot happen inside compose automatically — nginx needs the cert to start (port 443), but certbot needs nginx serving port 80 to issue the cert. The bootstrap sequence is:

1. Start nginx with port 443 block commented out (or with a self-signed cert)
2. Run certbot once: `docker compose run --rm certbot certbot certonly --webroot --webroot-path /var/www/certbot -d app.domain.com`
3. Uncomment the 443 block in nginx.conf, rebuild
4. `docker compose up -d`

See DEPLOY.md for the exact sequence.

**Volume mounts in frontend (nginx) service:**

```yaml
frontend:
  volumes:
    - letsencrypt:/etc/letsencrypt:ro
    - acme_webroot:/var/www/certbot:ro
```

### 5. CouchDB Secrets — File-Based, No Swarm Required

Current compose has `secrets: external: true` which requires pre-created Docker Swarm secrets. This silently fails on plain `docker compose` on a single VPS without swarm mode.

**Fix:** Switch to file-based secrets. Docker Compose (non-swarm) supports secrets via local files. The secret file is mounted read-only into the container at `/run/secrets/<name>`.

```yaml
secrets:
  couch_user:
    file: ./secrets/couch_user.txt   # contains just the username, no newline
  couch_pw:
    file: ./secrets/couch_pw.txt     # contains just the password, no newline
```

The `./secrets/` directory is gitignored. Created on the server during first deploy. The `sheet-service` already reads from `/run/secrets/couch_user` and `/run/secrets/couch_pw` via `COUCHDB_USER_FILE` and `COUCHDB_PASSWORD_FILE` env vars — those env vars remain unchanged.

**CouchDB itself** currently reads from plain env vars (`COUCHDB_USER`, `COUCHDB_PASSWORD` from `.env`). This is acceptable for the VPS deployment since the `.env` is not committed and the CouchDB port is not exposed. No change required for CouchDB's own credential handling.

### 6. Port Exposure Strategy

| Service | Internal port | Host exposure | Reason |
|---------|--------------|---------------|--------|
| nginx (frontend) | 80, 443 | `0.0.0.0:80:80`, `0.0.0.0:443:443` | Must be reachable from internet |
| synapse | 8008 | None (internal only) | nginx proxies it; no direct access needed |
| sheet-service | 8080 | None (internal only) | nginx proxies it; was 127.0.0.1:8080 in dev |
| couchdb | 5984 | None (internal only) | sheet-service accesses it by hostname on the network |

Remove host port bindings from `sheet-service` and `couchdb` in the production compose. Update `frontend` to expose both 80 and 443.

```yaml
frontend:
  ports:
    - "80:80"
    - "443:443"

sheet-service:
  # remove ports: entirely — internal only

couchdb:
  # remove ports: entirely — internal only
```

### 7. Dependency Chain and Build Order

```
Build order for docker compose up:

couchdb (no deps)
    │ healthcheck: curl :5984/
    ▼
sheet-service (depends_on couchdb: condition: service_healthy)
synapse (no hard deps — starts independently)
    │ healthcheck: curl :8008/health
    ▼
frontend/nginx (depends_on: sheet-service, synapse: condition: service_healthy)
certbot (depends_on: frontend)
```

**Compose build order** (separate from startup order):
1. `docker compose build frontend` — requires `.env` with `VITE_HOMESERVER_URL` and `VITE_SHEET_SERVICE_URL` set
2. All other services use pre-built images — no build step

**Why synapse has no depends_on couchdb:** Synapse does not talk to CouchDB. The only dependency Synapse has is on its own config (homeserver.yaml in the volume), which must be present before the container starts. This is handled in DEPLOY.md (config generation step), not in compose.

### 8. Synapse homeserver.yaml: Production Requirements

The production homeserver.yaml lives in the `synapse_data` volume (not committed as a file). A template `homeserver.yaml.template` is committed to the repo with placeholders. Key production settings that differ from dev:

| Setting | Dev value | Prod value |
|---------|-----------|------------|
| `server_name` | `localhost` | `app.domain.com` |
| `public_baseurl` | `http://localhost:8008` | `https://app.domain.com` |
| `enable_registration` | `true` | `false` (accounts pre-provisioned) |
| `enable_registration_without_verification` | `true` | absent/false |
| `registration_shared_secret` | dev secret | present (for admin user creation only) |
| `database` | SQLite (default) | SQLite is acceptable for 8 users (see scaling note below) |
| `media_store_path` | `/data/media_store` | `/data/media_store` (same, persisted in volume) |
| `rc_message.per_second` | raised for ICE candidates | keep raised (voice still needs it) |
| `listeners[].bind_addresses` | `['::']` | `['0.0.0.0']` (inside container, no IPv6 needed) |
| `trusted_key_servers` | default | default |

**SQLite vs PostgreSQL for 8 users:** SQLite is explicitly documented as unsuitable only for "production servers" with significant load. For a private group of 8 people with occasional activity, SQLite in the Docker volume is operationally simpler — no second database container, no pg backup procedure. The risk is WAL contention under simultaneous write load (very unlikely at this scale). Keeping SQLite is the correct call for v1.3.

### 9. sheet-service: SYNAPSE_INTERNAL_URL

The `dev-server.sh` passes `SYNAPSE_INTERNAL_URL=http://shadowrun-synapse:8008` to the sheet-service so it can verify Matrix Bearer tokens via `/account/whoami`. In the compose file, this must be set:

```yaml
sheet-service:
  environment:
    SYNAPSE_INTERNAL_URL: http://synapse:8008   # container hostname = service name
    COUCHDB_URL: http://couchdb:5984
    ALLOWED_ORIGIN: ${ALLOWED_ORIGIN}            # = https://app.domain.com
```

The service name in the compose file is `synapse`, so the hostname on `shadowrun-net` is `synapse`. Confirm this matches the environment variable name the sheet-service reads (current dev-server.sh uses `SYNAPSE_INTERNAL_URL`).

---

## Data Flow: Production Request Paths

### Matrix client API call (React app → Synapse)

```
Browser → https://app.domain.com/_matrix/client/v3/sync
    → nginx (443): location ~ ^(/_matrix|/_synapse)
    → proxy_pass http://synapse:8008/_matrix/client/v3/sync
    → Synapse responds
    → nginx returns to browser
```

### Sheet API call (React app → sheet-service)

```
Browser → https://app.domain.com/sheets/userId
    → nginx (443): location /sheets/
    → proxy_pass http://sheet-service:8080/sheets/userId
    → sheet-service calls http://synapse:8008/_matrix/client/v3/account/whoami
    → sheet-service reads/writes http://couchdb:5984/sheets/...
    → sheet-service responds
    → nginx returns to browser
```

### ACME challenge (certbot renewal)

```
Let's Encrypt → http://app.domain.com/.well-known/acme-challenge/token
    → nginx (80): location /.well-known/acme-challenge/
    → serves file from /var/www/certbot/
    → Let's Encrypt validates
    → certbot writes new cert to /etc/letsencrypt/live/app.domain.com/
    → nginx picks up on next reload (certbot can call nginx -s reload via shared socket or compose restart)
```

---

## Modified vs New Files Inventory

### Modified Files

| File | What Changes |
|------|-------------|
| `docker-compose.yml` | Add `synapse` service, add `certbot` service, remove host port bindings from `sheet-service` and `couchdb`, add `443` port to `frontend`, add `letsencrypt` and `acme_webroot` volumes, add `synapse_data` volume, switch secrets from `external: true` to `file:` |
| `nginx.conf` | Full rewrite: add HTTP→HTTPS redirect block, add HTTPS server block with TLS, add `/_matrix` and `/_synapse` proxy_pass, add `/sheets/` proxy_pass, keep SPA fallback |
| `.env.example` | Update `VITE_HOMESERVER_URL` example to `https://app.domain.com`, add `SYNAPSE_INTERNAL_URL` comment |

### New Files

| File | Purpose |
|------|---------|
| `homeserver.yaml.template` | Production Synapse config template with `{{ PLACEHOLDER }}` vars, committed to repo |
| `secrets/.gitkeep` | Gitignored directory marker; actual secret files created on server only |
| `DEPLOY.md` | Step-by-step first-deploy guide: DNS, secrets setup, certbot bootstrap, config generation |

### Unchanged Files

All `src/` React code, `sheet-service/` Node code, `sheet-service/Containerfile`, `Containerfile` (frontend build), `dev-server.sh` (dev workflow unaffected), all Zustand stores, all lib/matrix/* files.

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Bind-Mounting homeserver.yaml from Repo Root

**What looks easy:** `volumes: - ./homeserver.yaml:/data/homeserver.yaml`

**Why it's wrong:** The synapse image runs as uid 991. A host file owned by your deploy user will cause read permission errors, OR requires chmod 644 on a file that contains secrets (media_secret, registration_shared_secret). The image's `generate` command also writes to `/data`, which won't work on a read-only bind mount.

**Do this instead:** homeserver.yaml lives inside the named `synapse_data` volume. Generate it once with `docker compose run --rm synapse generate`, then patch it, then start Synapse. The volume persists across restarts. Commit only a `homeserver.yaml.template` (without secrets) to the repo for reference.

### Anti-Pattern 2: Trailing Slash in proxy_pass for Synapse

**What looks reasonable:** `proxy_pass http://synapse:8008/;`

**Why it's wrong:** nginx strips the matched location prefix and appends the remainder to the proxy_pass URL. For regex locations (`location ~ ^(/_matrix|/_synapse)`), this causes URI rewriting that breaks Synapse's request signature verification, leading to 403 errors on Matrix federation.

**Do this instead:** `proxy_pass http://synapse:8008;` — no trailing slash, no path after the port. nginx passes the full original URI to Synapse unchanged. This is the officially documented correct form in Synapse's reverse proxy documentation.

### Anti-Pattern 3: Exposing Synapse Port 8008 to the Host

**What seems convenient:** Map `:8008:8008` on the host so you can curl Synapse directly.

**Why it's wrong:** Synapse is then accessible without TLS on the open internet. The Matrix client-server API carries Bearer tokens — unencrypted exposure is a credential leak vector.

**Do this instead:** No host port mapping for Synapse. All access goes through nginx on 443. For debugging, `docker compose exec synapse curl http://localhost:8008/health` works inside the container.

### Anti-Pattern 4: Using `external: true` Secrets Without Swarm Mode

**What the current compose does:** `secrets: couch_user: external: true` — this requires Docker Swarm secrets to exist, which they don't on a plain VPS with `docker compose` (not `docker stack deploy`).

**Why it fails:** `docker compose up` on a non-swarm host will error: "secret couch_user: not found". The secrets block with `external: true` is a Swarm-only feature.

**Do this instead:** `secrets: couch_user: file: ./secrets/couch_user.txt`. Plain compose secrets are implemented as bind mounts of the file into `/run/secrets/<name>`. No encryption, but no Swarm dependency. The `./secrets/` directory is gitignored and created on the server during deploy.

### Anti-Pattern 5: Building the Frontend Image Before Certbot Issues the Certificate

**The chicken-and-egg problem:** nginx needs the cert path to serve 443, but certbot needs nginx serving port 80 to issue the cert.

**Why building once and hoping works:** If you include the `ssl_certificate` directive in nginx.conf and the cert file doesn't exist yet, nginx fails to start. The ACME challenge never gets served. certbot can't issue the cert.

**Do this instead:** Two-stage bootstrap (documented in DEPLOY.md):
1. Start with an HTTP-only nginx.conf (no 443 block)
2. Issue the cert via `docker compose run --rm certbot certbot certonly ...`
3. Switch nginx.conf to the full HTTPS version
4. `docker compose restart frontend`

Alternatively, include a self-signed cert as the initial state — nginx starts, serves the ACME challenge on port 80, certbot replaces the self-signed cert, nginx reloads. This is the approach used by the `letsencrypt-docker-compose` project.

---

## Integration Points

### nginx → Synapse

| Detail | Value |
|--------|-------|
| Proxy target | `http://synapse:8008` (container hostname = compose service name) |
| Matched paths | `~ ^(/_matrix|/_synapse)` |
| Required headers | `X-Forwarded-For`, `X-Forwarded-Proto`, `Host` |
| Required settings | `proxy_http_version 1.1`, `client_max_body_size 50M` |
| Critical gotcha | No trailing slash after port in proxy_pass |

### nginx → sheet-service

| Detail | Value |
|--------|-------|
| Proxy target | `http://sheet-service:8080/sheets/` |
| Matched path | `/sheets/` |
| Note | ALLOWED_ORIGIN in sheet-service must match the production domain |

### nginx ← certbot (shared volumes)

| Volume | nginx mounts as | certbot mounts as |
|--------|-----------------|-------------------|
| `letsencrypt` | `/etc/letsencrypt:ro` | `/etc/letsencrypt:rw` |
| `acme_webroot` | `/var/www/certbot:ro` | `/var/www/certbot:rw` |

### sheet-service → synapse (internal token verification)

| Detail | Value |
|--------|-------|
| Env var | `SYNAPSE_INTERNAL_URL=http://synapse:8008` |
| Endpoint called | `GET /_matrix/client/v3/account/whoami` |
| Network | `shadowrun-net` (compose default network) |

### sheet-service → couchdb

| Detail | Value |
|--------|-------|
| Env var | `COUCHDB_URL=http://couchdb:5984` |
| Credentials | Via `/run/secrets/couch_user` + `/run/secrets/couch_pw` files |
| Network | `shadowrun-net` |

---

## Scaling Considerations

This deployment is sized for a private group of ~8 users. The Hetzner CX22 has 2 vCPU, 4GB RAM — well within range.

| Concern | At 8 users (this project) | Notes |
|---------|--------------------------|-------|
| Synapse SQLite | Fine | SQLite WAL handles concurrent reads well; ~8 users produce negligible write contention |
| Synapse memory | ~400MB typical idle | CX22 4GB RAM is comfortable |
| nginx | Trivial | Static files + proxy; no load concern |
| CouchDB | Trivial | ~8 character sheets, minimal write frequency |
| Let's Encrypt renewal | Automated | 90-day certs, certbot renewal loop handles it |

If the group ever grew beyond ~50 concurrent users, the first action would be migrating Synapse to PostgreSQL. At 8 users this is unnecessary complexity.

---

## Confidence Assessment

| Area | Confidence | Source |
|------|------------|--------|
| Synapse nginx proxy config (regex location, proxy_pass, no trailing slash) | HIGH | Official Synapse reverse proxy documentation |
| Synapse docker image volumes (/data), env vars | HIGH | Docker Hub matrixdotorg/synapse, confirmed by dev-server.sh usage |
| certbot webroot volume pattern | MEDIUM | Multiple 2024-2025 community guides; widely used and consistent |
| docker compose file-based secrets | HIGH | Docker Compose documentation; confirmed by compose issue tracker |
| VITE_HOMESERVER_URL baked-at-build constraint | HIGH | Direct Containerfile inspection — ARG → ENV → npm run build is irreversible at runtime |
| SQLite acceptable for 8 users | MEDIUM | Synapse docs say "not for production" generally, but this is a private 8-person group; risk is low |
| Port exposure strategy | HIGH | Direct compose inspection + networking conventions |
| sheet-service SYNAPSE_INTERNAL_URL env var name | MEDIUM | Inferred from dev-server.sh; should be verified against sheet-service/src/index.js |

---

## Sources

- Synapse reverse proxy documentation (official): https://matrix-org.github.io/synapse/latest/reverse_proxy.html
- Synapse Docker image documentation: https://hub.docker.com/r/matrixdotorg/synapse
- Docker Compose file-based secrets: https://docs.docker.com/compose/how-tos/use-secrets/
- certbot webroot Docker Compose pattern: https://blog.jarrousse.org/2022/04/09/an-elegant-way-to-use-docker-compose-to-obtain-and-renew-a-lets-encrypt-ssl-certificate-with-certbot-and-configure-the-nginx-service-to-use-it/
- nginx-proxy/acme-companion (reference implementation): https://github.com/nginx-proxy/acme-companion
- Direct codebase inspection: `docker-compose.yml`, `nginx.conf`, `Containerfile`, `dev-server.sh`, `sheet-service/Containerfile` (March 2026)

---

*Architecture research for: ShadowrunMatrixClient v1.3 — Production VPS Deployment*
*Researched: 2026-03-09*

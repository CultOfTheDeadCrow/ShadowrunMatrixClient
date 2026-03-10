# Project Research Summary

**Project:** ShadowrunMatrixClient — v1.3 Production Deployment
**Domain:** Single-VPS infrastructure deployment (Matrix homeserver + React SPA on Hetzner CX22)
**Researched:** 2026-03-09
**Confidence:** HIGH

## Executive Summary

ShadowrunMatrixClient v1.2 is a fully feature-complete Matrix-based chat app for a private 8-person tabletop RPG group, including character sheets, dice rolling, and WebRTC voice. The v1.3 milestone is exclusively infrastructure: moving the app from a local dev setup to a production Hetzner CX22 VPS with HTTPS, a properly containerized Synapse homeserver, TLS termination via Let's Encrypt, and a documented first-deploy procedure. No application code changes are needed. All four research files converge on the same small, well-understood stack: nginx reverse proxy handling TLS and Matrix API routing, Synapse in docker-compose, certbot for certificate lifecycle, and file-based compose secrets to replace the broken Swarm-style `external: true` pattern in the current compose file.

The recommended approach is deliberate and sequential: fix the compose secrets bug first (blocking), add Synapse to compose second, then layer in nginx TLS configuration and cert bootstrap. The certbot chicken-and-egg problem (nginx needs certs to start; certbot needs nginx to issue certs) is the trickiest sequencing challenge and must be solved with a two-phase nginx config or self-signed bootstrap cert. The frontend React SPA bakes `VITE_HOMESERVER_URL` at build time, so the production image must be built against the final domain — this is well-understood and just requires documentation.

The single meaningful risk is the SQLite vs PostgreSQL decision, where STACK.md, FEATURES.md, and ARCHITECTURE.md recommend SQLite as acceptable for 8 users, while PITFALLS.md argues PostgreSQL is mandatory from day one due to concurrent write contention. This conflict is surfaced explicitly below with a recommendation. All other pitfalls are well-documented with clear prevention steps and verified against official Synapse documentation.

---

## Key Findings

### Recommended Stack

The existing stack (React/Vite frontend, matrix-js-sdk, CouchDB, Node/Express sheet-service, docker-compose.yml with nginx) is already built and validated. v1.3 adds exactly four things: Synapse as a compose service, nginx reconfigured for TLS + Matrix proxy, Let's Encrypt certificates via certbot, and fixed compose secrets. Docker Engine 27 on the Hetzner host replaces Podman for production (the compose file already uses Docker conventions). Synapse should be pinned to `matrixdotorg/synapse:v1.146.0` — the version already required by the app's authenticated media feature.

**Core technologies added for v1.3:**
- `matrixdotorg/synapse:v1.146.0` — Matrix homeserver, added to docker-compose.yml (was dev-only via Podman)
- `nginx:1.27-alpine` (existing, modified) — extended for TLS termination, HTTP→HTTPS redirect, and `/_matrix`/`/_synapse` proxy_pass to Synapse on internal port 8008
- `certbot/certbot` (new) — Let's Encrypt certificate issuance and 12-hour renewal loop via shared Docker volumes
- Docker Compose v2 file-based secrets — replaces broken `external: true` Swarm-only pattern in current compose file
- Hetzner Cloud Firewall — preferred over UFW because Docker bypasses UFW iptables chains; allow only ports 22, 80, 443

### Expected Features

All items below are infrastructure/operational features. User-visible product features are already complete in v1.2.

**Must have — blocking launch (P1):**
- HTTPS on port 443 with TLS 1.2/1.3; HTTP→HTTPS redirect on port 80
- nginx `location ~ ^(/_matrix|/_synapse)` proxy block to Synapse on internal port 8008 (no trailing slash)
- `client_max_body_size 50M` in nginx (default 1M blocks all image/file uploads)
- `X-Forwarded-For`, `X-Forwarded-Proto`, `Host` headers passed to Synapse
- `proxy_http_version 1.1` with WebSocket upgrade headers for Matrix long-poll sync
- Synapse service in docker-compose.yml with persistent named volume `synapse_data`
- `enable_registration: false` in homeserver.yaml (private server, accounts pre-provisioned)
- `public_baseurl: https://your-domain.tld` in homeserver.yaml (set before first start — permanent)
- `x_forwarded: true` in homeserver.yaml listener (without this, all clients appear as the nginx container IP, breaking per-user rate limiting)
- `rc_message` rate limits raised (`per_second: 100, burst_count: 500`) — WebRTC ICE candidate bursts break voice at defaults
- `max_upload_size: 50M` in homeserver.yaml, matching nginx
- `/.well-known/matrix/client` and `/.well-known/matrix/server` served by nginx
- Let's Encrypt cert issuance (bootstrap) and automated renewal with nginx reload deploy-hook
- `DEPLOY.md` — step-by-step guide from fresh CX22 to running app; mandatory for disaster recovery
- `.env.example` documenting all required variables

**Should have — operational quality (P2):**
- `/.well-known/matrix/client` with `"m.identity_server": {}` to suppress alternate-client warnings
- `suppress_key_server_warning: true` in homeserver.yaml (log noise reduction)
- Synapse healthcheck in docker-compose (`/_matrix/client/versions`)
- Backup documentation in DEPLOY.md (Hetzner automated backups + manual snapshot before upgrades)

**Defer to post-launch:**
- PostgreSQL migration — only if SQLite shows locking issues under real load (see conflict note below)
- TURN server — only when cross-network voice failures are reported
- Prometheus/Grafana — overkill for 8 users on 4GB RAM
- Synapse workers — not relevant below ~1000 concurrent users

### Architecture Approach

The target architecture has a single nginx container as the only internet-facing service, handling TLS termination on port 443 and routing all traffic to internal compose services on the `shadowrun-net` Docker network. Synapse, sheet-service, and CouchDB have no host port bindings in production — all access goes through nginx. Two shared Docker volumes connect certbot to nginx: `letsencrypt` (certbot writes certs; nginx reads them) and `acme_webroot` (certbot writes challenge files; nginx serves them on port 80). The React SPA's `VITE_HOMESERVER_URL` and `VITE_SHEET_SERVICE_URL` both resolve to the same production domain — nginx routes `/_matrix/*` and `/_synapse/*` to Synapse, and `/sheets/*` to sheet-service.

**Major components and changes:**
1. **nginx (MODIFIED)** — full nginx.conf rewrite: HTTP-only bootstrap config then full TLS + proxy config; ports 80 and 443; Matrix proxy location; sheet-service proxy; `client_max_body_size 50M`; WebSocket headers; `.well-known` endpoints
2. **synapse (NEW to compose)** — `matrixdotorg/synapse:v1.146.0`; persistent `synapse_data` volume; no host port binding; healthcheck on `/_matrix/client/versions`
3. **certbot (NEW)** — `certbot/certbot` with shared volumes; 12-hour renewal loop; initial cert issuance is a manual one-shot command
4. **docker-compose.yml (MODIFIED)** — secrets changed from `external: true` to `file:`; sheet-service and CouchDB ports removed from host; frontend gets port 443; new volumes added; `SYNAPSE_INTERNAL_URL` env var added to sheet-service
5. **homeserver.yaml.template (NEW)** — production config template committed to repo; actual homeserver.yaml lives in the `synapse_data` volume (not the repo) to avoid UID 991 permission issues
6. **DEPLOY.md (NEW)** — DNS setup, firewall config, two-phase cert bootstrap sequence, secrets creation, compose up order, verification checklist
7. **sheet-service, CouchDB, React src** — no code changes

### Critical Pitfalls

1. **nginx proxy_pass trailing slash** — `proxy_pass http://synapse:8008;` with no slash, no path, ever. A trailing slash causes nginx to rewrite the URI, breaking Matrix federation signature verification and the admin API path. Official Synapse docs are explicit about this.

2. **nginx location block must cover all of `/_synapse`** — use `location ~ ^(/_matrix|/_synapse)`, not the minimal `/_synapse/client` from Synapse's example. The app's admin dashboard calls `/_synapse/admin/v1/*` which is silently 404'd by the minimal pattern.

3. **Let's Encrypt bootstrap deadlock** — nginx will not start if cert files are missing; certbot cannot issue certs without nginx serving port 80. Resolution: two-phase deploy — HTTP-only nginx first, issue cert, then switch to full TLS config. This sequence must be the centerpiece of DEPLOY.md.

4. **`external: true` Docker secrets require Swarm mode** — the current compose file will fail with "secret not found" on plain `docker compose up`. Replace with `file: ./secrets/name.txt`. This is a blocking bug, not a nicety.

5. **`server_name` in homeserver.yaml is permanent** — must be set to the final production domain before the very first `docker compose up`. Changing it later requires wiping all data and reprovisioning every account. The generate command must be run with `SYNAPSE_SERVER_NAME=your-domain.com` explicitly set.

6. **`x_forwarded: true` missing in homeserver.yaml listener** — without this, Synapse sees all clients as a single nginx IP, collapsing per-user rate limiting into a shared bucket. One user's burst locks out everyone.

7. **WebRTC ICE candidate rate limiting** — default `rc_message` (0.2/s, burst 10) is too low for ICE candidate exchange during voice setup. Must explicitly include raised limits in the production homeserver.yaml template, not just in dev config.

---

## CONFLICT: SQLite vs PostgreSQL for Synapse

**This is the only genuine disagreement across the four research files. A decision is required before writing DEPLOY.md and homeserver.yaml.template.**

| Position | Sources | Argument |
|----------|---------|----------|
| SQLite is acceptable | STACK.md, FEATURES.md, ARCHITECTURE.md | 8 concurrent users, private server, no federation, negligible write contention. PostgreSQL adds ~250MB RAM on a 4GB machine already running Synapse + CouchDB + nginx + sheet-service. Migration path exists via `synapse_port_db` if issues appear. |
| PostgreSQL is mandatory | PITFALLS.md | SQLite WAL locking causes "database is locked" errors under concurrent writes. Matrix generates many concurrent writes (message sends, read receipts, presence, sync polling from 8 clients simultaneously). Recovery cost from SQLite corruption is HIGH (likely data loss). |

**Recommendation: Use PostgreSQL from day one.**

The PITFALLS.md position is technically more correct. SQLite's WAL mode handles concurrent reads well but writes still serialize via a file lock. Matrix's event model generates more concurrent writes than a typical SQLite use case — 8 clients all long-polling sync plus sending events is meaningfully different from a low-write workload. The recovery cost if SQLite corrupts is HIGH. The setup cost of PostgreSQL is LOW (one compose service, ~15 lines of homeserver.yaml).

**Critical PostgreSQL setup requirement:** The database MUST be created with `LC_COLLATE=C LC_CTYPE=C ENCODING=UTF8`. Synapse refuses to start without this. Set via `POSTGRES_INITDB_ARGS` in the postgres compose service.

**If the team chooses SQLite anyway:** Monitor Synapse logs for "database is locked". Have the `synapse_port_db` migration plan ready. Take Hetzner snapshots before any Synapse upgrade. Accept the risk consciously, not by default.

---

## Implications for Roadmap

Based on combined research, suggested phase structure:

### Phase 1: Compose Foundation Fix
**Rationale:** The existing `docker-compose.yml` has a blocking bug (`external: true` secrets) that prevents `docker compose up` from working at all on a non-Swarm host. Fix this before anything else is attempted on the VPS.
**Delivers:** Working compose file; `secrets/` directory structure; `.env.example`; CouchDB credentials working via file-based secrets
**Addresses:** FEATURES.md `.env.example`; STACK.md file-based secrets
**Avoids:** Pitfall 5 (external secrets breaking compose)
**Research flag:** None — well-documented Docker Compose pattern, official docs confirmed.

### Phase 2: Synapse in docker-compose + homeserver.yaml
**Rationale:** Synapse must join compose before nginx can proxy to it. The homeserver.yaml template must be written before first deploy — `server_name` and `public_baseurl` cannot change after first start. This phase also includes the database decision (PostgreSQL or SQLite).
**Delivers:** Synapse service in compose with persistent volume; `homeserver.yaml.template` committed to repo; `SYNAPSE_INTERNAL_URL` env var in sheet-service compose entry; Synapse healthcheck; PostgreSQL service (if chosen)
**Addresses:** All Synapse homeserver.yaml P1 features from FEATURES.md
**Avoids:** Pitfall 7 (wrong server_name), Pitfall 3 (x_forwarded missing), Pitfall 9 (registration enabled), Pitfall 12 (rate limits break voice), Pitfall 10 (volume permissions), Pitfall 11 (SQLite corruption — if PostgreSQL chosen)
**Research flag:** None for compose structure. If PostgreSQL: verify `POSTGRES_INITDB_ARGS` locale requirement is in checklist (documented in PITFALLS.md).

### Phase 3: nginx TLS + Matrix Proxy Config
**Rationale:** nginx reconfiguration depends on Synapse being in compose (Phase 2). Two nginx.conf files needed: HTTP-only for cert bootstrap, then full TLS. The Matrix proxy location block has specific requirements that are easy to get subtly wrong.
**Delivers:** nginx.conf full rewrite (HTTP→HTTPS redirect, TLS, Matrix proxy, sheet-service proxy, `client_max_body_size 50M`, WebSocket headers, `.well-known` endpoints); two-config bootstrap pattern
**Addresses:** All P1 nginx features from FEATURES.md; `VITE_HOMESERVER_URL` build arg documentation
**Avoids:** Pitfall 1 (trailing slash), Pitfall 2 (admin API 404), Pitfall 8 (1M upload limit)
**Research flag:** None — official Synapse reverse proxy docs are authoritative and explicit for every directive needed.

### Phase 4: Let's Encrypt Bootstrap + Renewal
**Rationale:** The cert bootstrap sequence must be executed after the HTTP-only nginx is confirmed running. This is the most operationally finicky phase — use `--staging` flag until the full sequence is confirmed working to avoid hitting Let's Encrypt rate limits (5 certs/domain/week).
**Delivers:** Let's Encrypt cert issued and stored in `letsencrypt` volume; certbot renewal loop in compose; nginx reload deploy-hook; renewal verified with `--dry-run`
**Addresses:** FEATURES.md cert issuance (MEDIUM complexity) and automated renewal
**Avoids:** Pitfall 4 (bootstrap deadlock), performance trap (Let's Encrypt rate limit via staging flag)
**Research flag:** None — two-phase bootstrap pattern is consistent across multiple community sources (MEDIUM confidence is sufficient).

### Phase 5: DEPLOY.md + Verification Checklist
**Rationale:** The deploy guide documents the exact sequence all prior phases must follow on a fresh VPS. It is the deliverable that makes the deployment reproducible and recoverable. The "looks done but isn't" verification checklist from PITFALLS.md should be incorporated directly.
**Delivers:** DEPLOY.md with DNS setup, Hetzner Cloud Firewall rules (ports 22/80/443), two-phase cert bootstrap sequence, secrets creation steps, compose up order, full verification checklist; Hetzner automated backups enabled
**Addresses:** FEATURES.md DEPLOY.md (P1), backup documentation (P2)
**Avoids:** All pitfalls — the checklist directly verifies each one
**Research flag:** None — content is synthesis of prior phases.

### Phase Ordering Rationale

- Phase 1 before everything: the secrets bug is blocking; nothing can run until it is fixed
- Phase 2 before Phase 3: nginx needs a working proxy target; writing homeserver.yaml.template early prevents the permanent server_name trap
- Phase 3 before Phase 4: certbot bootstrap needs the nginx ACME challenge location block to exist in the HTTP-only config
- Phase 4 before Phase 5: DEPLOY.md must document the bootstrap sequence after it is confirmed working
- All phases before first real `docker compose up` on prod: `public_baseurl` and `server_name` are permanent

### Research Flags

No phase in this roadmap requires a `/gsd:research-phase` invocation. Every component has authoritative official documentation and the domain is well-understood infrastructure deployment.

- **Phase 1** — Docker official docs, established pattern, no gaps
- **Phase 2** — Synapse Docker Hub docs + dev-server.sh provides working reference; verify `SYNAPSE_INTERNAL_URL` env var name against `sheet-service/src/index.js`
- **Phase 3** — Official Synapse reverse proxy docs are authoritative and explicit
- **Phase 4** — Community certbot pattern is MEDIUM confidence but consistent; no further research needed
- **Phase 5** — Documentation synthesis, no research needed

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All additions are well-documented official tools; Synapse version pinned from GitHub releases; Docker Compose secrets from official docs |
| Features | HIGH | Matrix spec and Synapse docs are authoritative; feature list derived from app's existing code requirements; nginx patterns well-established |
| Architecture | HIGH | nginx proxy config verified against official Synapse reverse proxy docs; direct codebase inspection confirmed current state; VITE build-time constraint from Vite official docs |
| Pitfalls | HIGH | Most pitfalls sourced from official Synapse docs and confirmed GitHub issues; certbot community patterns are MEDIUM confidence but consistent across multiple sources |

**Overall confidence: HIGH**

### Gaps to Address

- **SQLite vs PostgreSQL:** Explicit team decision required before writing homeserver.yaml.template. Recommendation is PostgreSQL; see conflict section. This is the only architectural decision with meaningful trade-offs.
- **`sheet-service` `SYNAPSE_INTERNAL_URL` env var name:** ARCHITECTURE.md flags MEDIUM confidence — verify against `sheet-service/src/index.js` before writing the compose file. The name is inferred from dev-server.sh.
- **Synapse UID 991 volume permissions:** Named volumes handle this automatically in most cases, but the DEPLOY.md first-deploy sequence should include a verification step after the generate command.
- **`public_baseurl` permanence:** Must be the first checklist item in DEPLOY.md. If the domain changes before any user data is created, wipe and regenerate is the only path.
- **Let's Encrypt rate limits:** Use `--staging` for all DEPLOY.md testing. Only run production cert issuance when the full sequence is confirmed working (5 certs/domain/week hard limit).

---

## Sources

### Primary (HIGH confidence)
- Synapse reverse proxy documentation (official) — nginx proxy_pass pattern, trailing slash warning, `x_forwarded` setting, `client_max_body_size` requirement
- Synapse configuration manual (official) — homeserver.yaml settings, rate limits, `enable_registration`, `public_baseurl`, `max_upload_size`
- Docker Compose secrets documentation (official) — file-based secrets, `/run/secrets/` mount behavior, non-Swarm pattern
- Synapse Docker Hub README — container volumes, UID 991, generate command, environment variables
- Vite env variables and modes (official) — build-time baking of `VITE_*` variables, no runtime override
- Hetzner Cloud documentation — CX22 specs (2 vCPU, 4GB RAM, 40GB disk), firewall, automated backups, snapshot pricing
- element-hq/synapse GitHub releases — v1.146.0 confirmed as latest stable March 2026

### Secondary (MEDIUM confidence)
- Synapse GitHub issue #3294 — trailing slash in proxy_pass causes signature verification errors
- Synapse GitHub issue #12064 — admin API 404 with minimal location block (`/_synapse/client` only)
- Synapse GitHub issue #15202 — volume permission denied (UID 991)
- certbot webroot + Docker Compose community patterns (multiple 2024-2025 guides, consistent across sources)
- Docker UFW bypass (Docker GitHub issues + multiple corroborating sources)
- certbot vs acme.sh comparison 2026 — certbot better integrated on Ubuntu

### Tertiary (LOW confidence)
- SQLite acceptability for 8 users — Synapse docs say "not for production" generally; scale-based exception is inference, not official guidance. This is why PostgreSQL is recommended over the STACK/FEATURES/ARCHITECTURE consensus.

---
*Research completed: 2026-03-09*
*Ready for roadmap: yes*

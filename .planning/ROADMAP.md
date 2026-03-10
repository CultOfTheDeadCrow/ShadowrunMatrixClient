# Roadmap: ShadowrunMatrixClient

## Milestones

- ✅ **[v1.0 MVP](milestones/v1.0-ROADMAP.md)** — Phases 1–6 (shipped 2026-02-22)
- ✅ **[v1.1 Content, Profiles & Admin](milestones/v1.1-ROADMAP.md)** — Phases 7–10 (shipped 2026-02-24)
- ✅ **[v1.2 Runner Sheets & Dice](milestones/v1.2-ROADMAP.md)** — Phases 11–15 (shipped 2026-03-09)
- 🚧 **v1.3 Production Ready** — Phases 16–20 (in progress)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–6) — SHIPPED 2026-02-22</summary>

- [x] **Phase 1: Foundation & Authentication** — Matrix SDK integration, login, session persistence, room list (3/3 plans, completed 2026-02-21)
- [x] **Phase 2: Text Chat Core** — Real-time messaging, timeline rendering, message composer (3/3 plans, completed 2026-02-21)
- [x] **Phase 3: Chat Polish & Presence** — Member list, presence indicators, status control (2/2 plans, completed 2026-02-22)
- [x] **Phase 4: Forum Threading** — Thread list view, thread creation, threaded replies (5/5 plans, completed 2026-02-22)
- [x] **Phase 5: Voice Chat** — WebRTC mesh, voice UI, peer connections, audio controls (5/5 plans, completed 2026-02-22)
- [x] **Phase 6: Cyberpunk Aesthetic** — CRT effects, theatrical login, terminal styling (5/5 plans, completed 2026-02-22)

</details>

<details>
<summary>✅ v1.1 Content, Profiles & Admin (Phases 7–10) — SHIPPED 2026-02-24</summary>

- [x] **Phase 7: Media Foundation** — Upload and display images and files in chat; authenticated MXC URL utility (4/4 plans, completed 2026-02-23)
- [x] **Phase 8: Message Management** — Inline editing with (edited) label; tombstone deletion; admin delete (4/4 plans, completed 2026-02-24)
- [x] **Phase 9: Runner Dossier** — Display name, avatar, and custom in-world profile fields; dossier panel (3/3 plans, completed 2026-02-24)
- [x] **Phase 10: Admin Dashboard** — `/admin` route with auth guard; room and user management via Synapse API (4/4 plans, completed 2026-02-24)

</details>

<details>
<summary>✅ v1.2 Runner Sheets & Dice (Phases 11–15) — SHIPPED 2026-03-09</summary>

- [x] **Phase 11: Sheet Backend Service** — CouchDB + Node middleware with Matrix token auth, REST API for character sheet CRUD, containerized alongside Synapse (3/3 plans, completed 2026-03-07)
- [x] **Phase 12: Character Sheet Panel** — In-app panel for own sheet: SR attributes, skills, derived values, gear; editable for own, read-only for others (3/3 plans, completed 2026-03-07)
- [x] **Phase 13: Cross-User Viewing & GM Access** — Party members view any sheet read-only; GM designation per room grants full edit access to all sheets (2/2 plans, completed 2026-03-07)
- [x] **Phase 14: Dice Roll System** — Click skill → pool builder + modifiers → SR5 math (hits, glitch, crit glitch, limit) → result posted to active chat room (3/3 plans, completed 2026-03-07)
- [x] **Phase 15: v1.2 Cleanup** — Fix isGm reload flash, remove orphaned GET /sheets/ endpoint, clean stale comment, patch missing SUMMARY frontmatter (1/1 plan, completed 2026-03-07)

</details>

<details open>
<summary>🚧 v1.3 Production Ready (Phases 16–20) — IN PROGRESS</summary>

- [x] **Phase 16: Compose Foundation Fix** — Migrate secrets to file-based, add secrets/ directory and placeholder files, document all env vars in .env.example (completed 2026-03-10)
- [x] **Phase 17: Synapse & PostgreSQL in Compose** — Add Synapse and PostgreSQL services to docker-compose.yml, commit homeserver.yaml.template with production settings, wire SYNAPSE_INTERNAL_URL to sheet-service (completed 2026-03-10)
- [x] **Phase 18: nginx TLS + Matrix Proxy Config** — Full nginx.conf rewrite: HTTP→HTTPS redirect, TLS, Matrix/admin proxy location, sheet-service proxy, upload size limit, WebSocket headers, .well-known endpoints (completed 2026-03-10)
- [x] **Phase 19: Let's Encrypt Bootstrap + Renewal** — certbot service in compose, two-phase cert bootstrap sequence, automated 12-hour renewal loop, renewal dry-run verified (completed 2026-03-10)
- [x] **Phase 20: User Provisioning + DEPLOY.md** — provision-users.sh script, DEPLOY.md first-deploy guide with verification checklist and backup documentation (completed 2026-03-10)

</details>

## Phase Details

### Phase 16: Compose Foundation Fix
**Goal**: The docker-compose.yml runs on a plain Docker host without Swarm mode, and all credentials are mounted securely via file-based secrets
**Depends on**: Nothing (prerequisite for all v1.3 phases)
**Requirements**: STACK-01, STACK-02, STACK-03
**Success Criteria** (what must be TRUE):
  1. `docker compose config` completes without error on a host with no Docker Swarm initialized
  2. `secrets/couch_user.txt`, `secrets/couch_pw.txt`, and `secrets/pg_password.txt` placeholder files exist in repo (gitignored real values); compose mounts them to containers correctly
  3. `.env.example` lists every required environment variable with a description, so a new deployer knows exactly what to set
**Plans**: 2 plans
Plans:
- [ ] 16-01-PLAN.md — Fix compose secrets block, custom CouchDB entrypoint, secrets/ placeholder files, .gitignore
- [ ] 16-02-PLAN.md — Rewrite .env.example as commented deployment template

### Phase 17: Synapse & PostgreSQL in Compose
**Goal**: Synapse and PostgreSQL are running as compose services, the homeserver.yaml.template captures all production settings before first deploy, and the sheet-service can reach Synapse internally
**Depends on**: Phase 16
**Requirements**: SYN-01, SYN-02, SYN-03, SYN-04, SYN-05
**Success Criteria** (what must be TRUE):
  1. `docker compose up` starts Synapse and PostgreSQL without errors; Synapse healthcheck (`/_matrix/client/versions`) passes
  2. `homeserver.yaml.template` in repo contains `server_name`, `public_baseurl`, `enable_registration: false`, `x_forwarded: true`, PostgreSQL database config, raised `rc_message` rate limits, and `max_upload_size: 50M`
  3. PostgreSQL is created with correct `LC_COLLATE=C LC_CTYPE=C ENCODING=UTF8` — Synapse starts without locale errors
  4. Sheet-service container has `SYNAPSE_INTERNAL_URL` env var pointing to the Synapse service, enabling backend Matrix token validation
**Plans**: 2 plans
Plans:
- [ ] 17-01-PLAN.md — Add postgres + synapse services to docker-compose.yml, create synapse/homeserver.yaml.template
- [ ] 17-02-PLAN.md — Wire SYNAPSE_INTERNAL_URL to sheet-service

### Phase 18: nginx TLS + Matrix Proxy Config
**Goal**: nginx correctly routes all traffic — Matrix API to Synapse, sheet API to sheet-service, React app from static files — with proper upload size and WebSocket support
**Depends on**: Phase 17
**Requirements**: PROXY-01, PROXY-02, PROXY-03, PROXY-04, PROXY-05
**Success Criteria** (what must be TRUE):
  1. Requests to `/_matrix/*` and `/_synapse/*` reach Synapse on internal port 8008 with no URI rewriting (no trailing slash in proxy_pass)
  2. Requests to `/sheets/*` reach sheet-service on its internal port
  3. `/.well-known/matrix/client` and `/.well-known/matrix/server` return correct JSON from nginx
  4. File and image uploads up to 50MB succeed (nginx `client_max_body_size 50M` in effect)
  5. Matrix long-poll sync connections hold open (WebSocket upgrade headers `Connection: upgrade`, `Upgrade: $http_upgrade` configured)
**Plans**: 1 plan
Plans:
- [ ] 18-01-PLAN.md — Rewrite nginx.conf with full proxy config: Matrix proxy, sheet-service proxy, well-known endpoints, upload limit, WebSocket headers

### Phase 19: Let's Encrypt Bootstrap + Renewal
**Goal**: The server has a valid Let's Encrypt TLS certificate, HTTPS is served on port 443, HTTP redirects to HTTPS, and renewal runs automatically without manual intervention
**Depends on**: Phase 18
**Requirements**: TLS-01, TLS-02, TLS-03
**Success Criteria** (what must be TRUE):
  1. Browser reaches the app on HTTPS port 443 with a valid (non-self-signed) Let's Encrypt certificate; no browser security warning
  2. HTTP requests to port 80 (except `/.well-known/acme-challenge/`) redirect to HTTPS with 301
  3. certbot service in compose runs a 12-hour renewal loop; `certbot renew --dry-run` succeeds without errors
**Plans**: 1 plan
Plans:
- [ ] 19-01-PLAN.md — certbot service + volumes in compose, nginx.conf two-block TLS rewrite, Containerfile EXPOSE 443 + autoreload script

### Phase 20: User Provisioning + DEPLOY.md
**Goal**: A first-time deployer can take a fresh Hetzner CX22 from zero to a running production instance by following DEPLOY.md, and bulk user provisioning is scripted
**Depends on**: Phase 19
**Requirements**: USER-01, DOCS-01, DOCS-02
**Success Criteria** (what must be TRUE):
  1. `scripts/provision-users.sh` successfully creates Matrix accounts in bulk when given a populated `scripts/users.txt`; `scripts/users.example.txt` shows the expected format
  2. DEPLOY.md covers the full sequence: Hetzner Cloud Firewall setup, Docker Engine install, DNS A record, secrets population, two-phase cert bootstrap, `docker compose build` with env vars, `docker compose up`, user provisioning, and a verification checklist
  3. DEPLOY.md includes backup documentation: enabling Hetzner automated backups and the manual snapshot procedure before upgrades
**Plans**: 2 plans
Plans:
- [ ] 20-01-PLAN.md — provision-users.sh POSIX sh script and users.example.txt template
- [ ] 20-02-PLAN.md — DEPLOY.md complete first-deploy guide with verification checklist and backup documentation

## Progress

| Milestone | Phases | Plans | Status | Shipped |
|-----------|--------|-------|--------|---------|
| v1.0 MVP | 6 | 23/23 | Complete | 2026-02-22 |
| v1.1 Content, Profiles & Admin | 4 | 15/15 | Complete | 2026-02-24 |
| v1.2 Runner Sheets & Dice | 5 | 12/12 | Complete | 2026-03-09 |
| v1.3 Production Ready | 5 | 0/TBD | In progress | — |

---
*Roadmap created: 2026-02-21*
*Last updated: 2026-03-10 — Phase 20 planned (2 plans)*

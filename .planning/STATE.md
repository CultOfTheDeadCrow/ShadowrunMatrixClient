---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: Roadmap created, awaiting plan-phase
stopped_at: Completed quick-260402-dn8 (fixed 9 Dependabot security alerts via npm overrides — flatted, undici, picomatch)
last_updated: "2026-04-02T07:52:01.469Z"
last_activity: "2026-03-13 - Completed quick task 7: fix synapse-admin nginx routing (prefix location, 301 redirect, depends_on)"
progress:
  total_phases: 10
  completed_phases: 10
  total_plans: 38
  completed_plans: 38
  percent: 0
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-09)

**Core value:** Real-time communication that feels like jacking into a dystopian megacorp's internal network — text, threads, and voice in one immersive interface that makes the RPG group's out-of-game coordination feel in-world.
**Current focus:** Milestone v1.3 — Production Ready (roadmap created, ready to plan Phase 16)

## Current Position

Phase: 16 (not yet planned)
Plan: —
Status: Roadmap created, awaiting plan-phase
Last activity: 2026-05-08 — Completed quick task 260508-bsy: Hetzner server update + docker restart script

Progress: [░░░░░░░░░░] 0% (v1.3)

## Performance Metrics

**Velocity (v1.0 baseline):**

- Total plans completed: 23
- Average duration: 141 sec
- Total execution time: 0.59 hours

**By Phase (v1.0):**

| Phase | Plans | Total    | Avg/Plan |
|-------|-------|----------|----------|
| 01    | 3     | 877 sec  | 292 sec  |
| 02    | 3     | 1230 sec | 410 sec  |
| 03    | 2     | 278 sec  | 139 sec  |
| 04    | 5     | 872 sec  | 174 sec  |
| 05    | 5     | 334 sec  | 67 sec   |
| 06    | 2     | 240 sec  | 120 sec  |

**Recent Executions (v1.2):**

| Plan         | Duration | Tasks | Files |
|--------------|----------|-------|-------|
| Phase 11-sheet-backend-service P01 | 107 sec  | 2     | 8     |
| Phase 11-sheet-backend-service P02 | 70 sec   | 1     | 1     |
| Phase 11-sheet-backend-service P03 | 240 sec  | 2     | 2     |
| Phase 12-sheet-panel P01 | 77 sec   | 2     | 2     |
| Phase 12-sheet-panel P02 | 104 sec  | 2     | 2     |
| Phase 12-sheet-panel P03 | 50 sec   | 2     | 2     |
| Phase 13-cross-user-gm-access P01 | 78 sec   | 2     | 3     |
| Phase 13-cross-user-gm-access P02 | 52 sec   | 1     | 1     |
| Phase 14-dice-roll-system P01 | 71 sec   | 2     | 2     |
| Phase 14-dice-roll-system P02 | 31 sec   | 2     | 2     |
| Phase 15-v1.2-cleanup P01 | 136 sec  | 3     | 5     |
| Phase 16-compose-foundation-fix P02 | 31 | 1 tasks | 1 files |
| Phase 16-compose-foundation-fix P01 | 99 | 2 tasks | 6 files |
| Phase 17 P01 | 86 | 2 tasks | 2 files |
| Phase 17 P02 | 28 | 1 tasks | 1 files |
| Phase 18-nginx-tls-matrix-proxy-config P01 | 3 | 2 tasks | 1 files |
| Phase 19-lets-encrypt-bootstrap-renewal P01 | 101 | 2 tasks | 4 files |
| Phase 20-user-provisioning-deploy-md P01 | 38 | 1 tasks | 3 files |
| Phase 20-user-provisioning-deploy-md P02 | 180 | 1 tasks | 1 files |
| Phase quick P260330-i5u | 298 | 2 tasks | 6 files |
| Phase quick-260402-dn8 P01 | 37 | 1 tasks | 2 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- PostgreSQL chosen over SQLite for Synapse — concurrent write contention risk under 8-client Matrix workload; `POSTGRES_INITDB_ARGS: "--encoding=UTF8 --lc-collate=C --lc-ctype=C"` required or Synapse refuses to start
- nginx proxy_pass must have no trailing slash — trailing slash causes URI rewriting that breaks Matrix federation signature verification and admin API paths
- nginx location block must cover `^(/_matrix|/_synapse)` — minimal `/_synapse/client` pattern silently 404s the admin dashboard's `/_synapse/admin/v1/*` calls
- Hetzner Cloud Firewall preferred over UFW — Docker bypasses UFW iptables chains; only ports 22, 80, 443 open
- Two-phase cert bootstrap required — nginx won't start without certs; certbot can't issue certs without nginx on port 80; solve with HTTP-only nginx first, then switch to full TLS config
- `x_forwarded: true` in homeserver.yaml listener is mandatory — without it all clients appear as the nginx container IP, collapsing per-user rate limiting
- `server_name` and `public_baseurl` in homeserver.yaml are permanent — must be set before first `docker compose up`; changing them later requires full data wipe
- `enable_registration: false` in homeserver.yaml — private server, all accounts pre-provisioned via script
- File-based compose secrets (`file: ./secrets/name.txt`) replace broken `external: true` Swarm-only pattern
- [Phase 16-compose-foundation-fix]: COUCHDB_USER and COUCHDB_PASSWORD removed from .env.example — they live exclusively in secrets/ files read by the custom entrypoint
- [Phase 16-compose-foundation-fix]: File-based secrets (file: ./secrets/name.txt) replace external: true — works on plain Podman host without secret store pre-registration
- [Phase 16-compose-foundation-fix]: Custom CouchDB entrypoint script bridges file-based secrets to env vars since CouchDB 3.x lacks native _FILE convention support
- [Phase 16-compose-foundation-fix]: pg_password secret pre-provisioned in Phase 16 so Phase 17 PostgreSQL wiring requires no further compose-level secrets changes
- [Phase 17]: No host port bindings on synapse or postgres — internal only; nginx proxies in Phase 18
- [Phase 17]: Static homeserver.yaml.template with YOUR_* placeholders — deployer fills once before first start; no runtime substitution complexity
- [Phase 17]: SYNAPSE_INTERNAL_URL uses compose service name http://synapse:8008 — localhost fallback in auth.js does not resolve inside container
- [Phase 18-nginx-tls-matrix-proxy-config]: proxy_pass http://synapse:8008; — no trailing slash; trailing slash causes URI rewriting breaking Matrix federation
- [Phase 18-nginx-tls-matrix-proxy-config]: location ~ ^(/_matrix|/_synapse) regex covers both Matrix API and full Synapse admin namespace
- [Phase 18-nginx-tls-matrix-proxy-config]: ACME challenge location block included in HTTP-only Phase 18 so Phase 19 adds TLS without re-editing proxy logic
- [Phase 19-lets-encrypt-bootstrap-renewal]: No ssl_stapling — Let's Encrypt discontinued OCSP 2025; directive produces warnings with no benefit
- [Phase 19-lets-encrypt-bootstrap-renewal]: certbot depends_on frontend — certbot renewal requires nginx serving ACME challenge on port 80
- [Phase 19-lets-encrypt-bootstrap-renewal]: 99-autoreload.sh backgrounded loop (trailing &) so script exits immediately — nginx:alpine entrypoint.d hooks must exit for nginx to start
- [Phase 20-user-provisioning-deploy-md]: scripts/users.txt gitignored — real credentials must never be committed; users.example.txt is the committed template
- [Phase 20-user-provisioning-deploy-md]: POSIX sh (not bash) for provision-users.sh — broadest compatibility on production host
- [Phase 20-user-provisioning-deploy-md]: --no-admin flag used for regular Matrix users; operator removes it for the first admin account
- [Phase 20-user-provisioning-deploy-md]: No ssl_stapling in nginx — Let's Encrypt discontinued OCSP in 2025; directive produces warnings with no benefit
- [Phase 20-user-provisioning-deploy-md]: [Phase 20-02]: staging flag mandatory for test cert runs — 5 real certs/domain/week LE limit documented as WARNING in DEPLOY.md
- [Phase 20-user-provisioning-deploy-md]: [Phase 20-02]: homeserver.yaml copy-to-volume includes docker volume create before copy — ensures volume exists before first start
- [Phase quick-260330-i5u]: coturn uses network_mode: host — Docker bridge NATs relay addresses; host mode required for correct relay binding
- [Phase quick-260330-i5u]: TURN credentials cached in cachedIceServers module variable — valid for turn_user_lifetime (24h); re-fetched on next joinVoice

### v1.3 Phase Ordering Rationale

- Phase 16 before everything: `external: true` secrets bug is blocking; compose fails without this fix
- Phase 17 before Phase 18: nginx needs a running Synapse proxy target; homeserver.yaml.template must be written before first start (server_name permanent)
- Phase 18 before Phase 19: certbot ACME challenge location block must exist in the HTTP-only nginx config before cert bootstrap
- Phase 19 before Phase 20: DEPLOY.md must document the bootstrap sequence after it is confirmed working

### Critical Pitfalls for v1.3

1. `proxy_pass http://synapse:8008;` — no trailing slash, no path appended, ever
2. Location block `~ ^(/_matrix|/_synapse)` — not the minimal `/_synapse/client` pattern
3. Let's Encrypt bootstrap deadlock — two-phase deploy sequence must be exact
4. `POSTGRES_INITDB_ARGS` locale — Synapse hard-fails without `LC_COLLATE=C LC_CTYPE=C`
5. `server_name` permanence — must match final production domain on very first start
6. `x_forwarded: true` — missing it collapses all per-user rate limiting to one IP bucket
7. `rc_message` rate limits — default (0.2/s burst 10) blocks WebRTC ICE candidate exchange during voice setup
8. Let's Encrypt rate limit — use `--staging` for all test runs (5 real certs/domain/week hard limit)

### Pending Todos

None.

### Blockers/Concerns

None.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 2 | check deployment for docker specific steps and replace them with podman | 2026-03-10 | 58753ac | [2-check-deployment-for-docker-specific-ste](./quick/2-check-deployment-for-docker-specific-ste/) |
| 3 | full test suite for all components | 2026-03-10 | 2bee5e2 | [3-i-want-a-full-test-suite-for-all-compone](./quick/3-i-want-a-full-test-suite-for-all-compone/) |
| 4 | fix both gaps — podman in provision-users.sh, nginx.conf path in DEPLOY.md, .env.example placeholder, homeserver.yaml gitignored | 2026-03-10 | a9df71b | [4-fix-both-gaps](./quick/4-fix-both-gaps/) |
| 5 | create compose stack integration test — CouchDB + PostgreSQL + sheet-service, 6 assertions, trap cleanup | 2026-03-11 | 7dbd754 | [5-create-a-full-integration-test-which-sta](./quick/5-create-a-full-integration-test-which-sta/) |
| 6 | certbot dry-run integration test — verifies volume wiring and entrypoint, 2 assertions, no real cert issued | 2026-03-12 | 1f4c038 | [6-create-a-test-which-checks-if-the-certbo](./quick/6-create-a-test-which-checks-if-the-certbo/) |
| 7 | fix synapse-admin nginx routing — prefix location /admin/, 301 redirect, trailing-slash proxy_pass, depends_on synapse | 2026-03-13 | 502e2ee | [7-i-added-synapse-admin-to-the-docker-comp](./quick/7-i-added-synapse-admin-to-the-docker-comp/) |
| 260330-i5u | fix voice chat by adding coturn TURN server — coturn compose service, turnserver.conf, homeserver.yaml.template TURN config, WebRTC TURN credential fetch from Synapse | 2026-03-30 | 7d30de2 | [260330-i5u-fix-voice-chat-by-adding-coturn-turn-ser](./quick/260330-i5u-fix-voice-chat-by-adding-coturn-turn-ser/) |
| 260402-c7k | dependency updates — 11 packages updated atomically (4 major: vite 8, TypeScript 6, jsdom 29, @vitejs/plugin-react 6); all 150 tests green | 2026-04-02 | 514a02f | [260402-c7k-dependency-updates-step-by-step-with-tes](./quick/260402-c7k-dependency-updates-step-by-step-with-tes/) |
| 260402-dn8 | fix 9 Dependabot security alerts via npm overrides — flatted 3.4.2, undici 7.24.7, picomatch 4.0.4; 0 vulnerabilities, 150 tests green | 2026-04-02 | 55eca70 | [260402-dn8-fix-dependabot-security-alerts-via-npm-o](./quick/260402-dn8-fix-dependabot-security-alerts-via-npm-o/) |
| 260508-bsy | Hetzner server update + docker restart script | 2026-05-08 | 14654a3 | [260508-bsy-i-need-a-script-for-my-hetzner-server-wh](./quick/260508-bsy-i-need-a-script-for-my-hetzner-server-wh/) |

## Session Continuity

Last session: 2026-05-08
Stopped at: Session resumed — all milestones complete, added Hetzner update script (quick-260508-bsy)
Resume file: None
Next action: `/gsd-new-milestone` to start v1.4, or continue ad-hoc quick tasks

---
*Last updated: 2026-04-02 - Completed quick task 260402-dn8: fix 9 Dependabot security alerts via npm overrides (flatted, undici, picomatch)*

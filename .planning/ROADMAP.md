# Roadmap: ShadowrunMatrixClient

## Milestones

- ✅ **[v1.0 MVP](milestones/v1.0-ROADMAP.md)** — Phases 1–6 (shipped 2026-02-22)
- ✅ **[v1.1 Content, Profiles & Admin](milestones/v1.1-ROADMAP.md)** — Phases 7–10 (shipped 2026-02-24)
- ✅ **[v1.2 Runner Sheets & Dice](milestones/v1.2-ROADMAP.md)** — Phases 11–15 (shipped 2026-03-09)
- ✅ **[v1.3 Production Ready](milestones/v1.3-ROADMAP.md)** — Phases 16–20 (shipped 2026-03-10)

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

<details>
<summary>✅ v1.3 Production Ready (Phases 16–20) — SHIPPED 2026-03-10</summary>

- [x] **Phase 16: Compose Foundation Fix** — Migrate secrets to file-based, add secrets/ directory and placeholder files, document all env vars in .env.example (2/2 plans, completed 2026-03-10)
- [x] **Phase 17: Synapse & PostgreSQL in Compose** — Add Synapse and PostgreSQL services to docker-compose.yml, commit homeserver.yaml.template with production settings, wire SYNAPSE_INTERNAL_URL to sheet-service (2/2 plans, completed 2026-03-10)
- [x] **Phase 18: nginx TLS + Matrix Proxy Config** — Full nginx.conf rewrite: HTTP→HTTPS redirect, TLS, Matrix/admin proxy location, sheet-service proxy, upload size limit, WebSocket headers, .well-known endpoints (1/1 plan, completed 2026-03-10)
- [x] **Phase 19: Let's Encrypt Bootstrap + Renewal** — certbot service in compose, two-phase cert bootstrap sequence, automated 12-hour renewal loop (1/1 plan, completed 2026-03-10)
- [x] **Phase 20: User Provisioning + DEPLOY.md** — provision-users.sh script, DEPLOY.md first-deploy guide with verification checklist and backup documentation (2/2 plans, completed 2026-03-10)

</details>

## Progress

| Milestone | Phases | Plans | Status | Shipped |
|-----------|--------|-------|--------|---------|
| v1.0 MVP | 6 | 23/23 | Complete | 2026-02-22 |
| v1.1 Content, Profiles & Admin | 4 | 15/15 | Complete | 2026-02-24 |
| v1.2 Runner Sheets & Dice | 5 | 12/12 | Complete | 2026-03-09 |
| v1.3 Production Ready | 5 | 8/8 | Complete | 2026-03-10 |

---
*Roadmap created: 2026-02-21*
*Last updated: 2026-03-10 — v1.3 Production Ready shipped*

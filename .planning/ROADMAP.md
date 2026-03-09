# Roadmap: ShadowrunMatrixClient

## Milestones

- ✅ **[v1.0 MVP](milestones/v1.0-ROADMAP.md)** — Phases 1–6 (shipped 2026-02-22)
- ✅ **[v1.1 Content, Profiles & Admin](milestones/v1.1-ROADMAP.md)** — Phases 7–10 (shipped 2026-02-24)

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

## v1.2 Runner Sheets & Dice

- [x] **Phase 11: Sheet Backend Service** — CouchDB + Node middleware with Matrix token auth, REST API for character sheet CRUD, containerized alongside Synapse (completed 2026-03-07)
- [x] **Phase 12: Character Sheet Panel** — In-app panel for own sheet: SR attributes, skills, derived values, gear; editable for own, read-only for others (completed 2026-03-07)
- [x] **Phase 13: Cross-User Viewing & GM Access** — Party members view any sheet read-only; GM designation per room grants full edit access to all sheets (completed 2026-03-07)
- [x] **Phase 14: Dice Roll System** — Click skill → pool builder + modifiers → SR5 math (hits, glitch, crit glitch, limit) → result posted to active chat room (completed 2026-03-07)
- [x] **Phase 15: v1.2 Cleanup** — Fix isGm reload flash, remove orphaned GET /sheets/ endpoint, clean stale comment, patch missing SUMMARY frontmatter (completed 2026-03-07)

### Phase 11: Sheet Backend Service

**Goal:** CouchDB + Node middleware with Matrix token auth, REST API for character sheet CRUD, containerized alongside Synapse
**Depends on:** Phase 10
**Plans:** 3/3 plans complete

Plans:
- [ ] 11-01-PLAN.md — Node service source files (Express + nano + auth cache) + test.sh (Wave 1)
- [ ] 11-02-PLAN.md — dev-server.sh extended for three-container Podman stack (Wave 2)
- [ ] 11-03-PLAN.md — React client module src/lib/sheets/api.ts + env var (Wave 2, parallel)

---

### Phase 12: Character Sheet Panel

**Goal:** In-app panel for own sheet: SR attributes, skills, derived values, gear; editable for own, read-only for others
**Depends on:** Phase 11
**Plans:** 3/3 plans complete

Plans:
- [ ] 12-01-PLAN.md — Zustand sheet-store + sheet.css foundation (Wave 1)
- [ ] 12-02-PLAN.md — SheetPanel component (full view/edit) + AppLayout wiring (Wave 2)
- [ ] 12-03-PLAN.md — [SHEET] access buttons in MemberPanel + StatusBar (Wave 3)

---

### Phase 13: Cross-User Viewing & GM Access

**Goal:** Party members view any sheet read-only; GM designation per room grants full edit access to all sheets
**Depends on:** Phase 12
**Plans:** 2/2 plans complete

Plans:
- [ ] 13-01-PLAN.md — isGm in auth-store + checkGm wiring in App.tsx + SheetPanel edit gate expansion (Wave 1)
- [ ] 13-02-PLAN.md — Backend PUT handler: isRequesterGm() helper with 30s cache + GM enforcement (Wave 1, parallel)

---

### Phase 14: Dice Roll System

**Goal:** Click skill → pool builder + modifiers → SR5 math (hits, glitch, crit glitch, limit) → result posted to active chat room
**Depends on:** Phase 12
**Plans:** 3/3 plans complete

Plans:
- [ ] 14-01-PLAN.md — SR5 pure math library (sr5.ts) + deriveStats extracted from SheetPanel (Wave 1)
- [ ] 14-02-PLAN.md — DiceRollDialog portal component + dice.css (Wave 2)
- [ ] 14-03-PLAN.md — SheetPanel skill row click wiring + end-to-end human verify (Wave 3)

---

### Phase 15: v1.2 Cleanup

**Goal:** Address accumulated tech debt from v1.2 audit — fix isGm reload flash, remove orphaned GET /sheets/ endpoint, clean stale backend comment, patch missing SUMMARY frontmatter
**Depends on:** Phase 14
**Gap Closure:** Closes tech debt items from v1.2 audit

Plans:
- [ ] 15-01-PLAN.md — All 4 cleanup tasks (Wave 1)

---

## Progress

| Milestone | Phases | Plans | Status | Shipped |
|-----------|--------|-------|--------|---------|
| v1.0 MVP | 6 | 23/23 | Complete | 2026-02-22 |
| v1.1 Content, Profiles & Admin | 4 | 15/15 | Complete | 2026-02-24 |
| v1.2 Runner Sheets & Dice | 5 | 0/? | In Progress | — |

---
*Roadmap created: 2026-02-21*
*Last updated: 2026-03-07 — Phase 15 added (gap closure, 1 plan)*

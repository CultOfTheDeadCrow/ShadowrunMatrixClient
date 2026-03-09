# Architecture Research

**Domain:** Cyberpunk Matrix Chat Client — v1.2 Runner Sheets & Dice Integration
**Researched:** 2026-03-06
**Confidence:** HIGH (based on direct codebase inspection of all src/ files + existing v1.1 architecture patterns)

---

## Scope Note

This document supersedes the v1.1 architecture document (which covered media, profiles, and admin dashboard). v1.0 and v1.1 are shipped. This document addresses v1.2: where the new backend service and UI components integrate with the existing architecture, the exact data flow from "click skill" to "roll posted in chat," the new vs modified file inventory, and the suggested build order.

v1.2 adds:
1. **CouchDB + Node/Express middleware service** — new backend, one container each, character sheet storage
2. **Matrix token auth in middleware** — verify Bearer token via Synapse `/account/whoami` before CouchDB read/write
3. **Character sheet panel** — slide-in panel (not a new route), same pattern as `MemberPanel`
4. **Dice roll dialog** — modal portal (same pattern as `DossierModal`), build pool from sheet, post result to Matrix chat
5. **GM designation per room** — stored in CouchDB; GM can edit any sheet in the room

---

## Existing Architecture (v1.1 shipped)

Verified by direct source inspection, March 2026.

```
App.tsx (react-router v7)
    │
    ├─ Route /admin  → AdminLayout (admin auth guard, Synapse Admin API)
    └─ Route /*      → conditional flow:
                       TabBlockedScreen | LoginScreen | SyncScreen | AppLayout

AppLayout.tsx (authenticated + synced)
    │
    ├─ <aside> RoomList (sidebar + logout button)
    ├─ <main> ChatView | ForumView (based on room type)
    ├─ VoicePeerPanel (voice session only)
    ├─ VoiceBar (always mounted, hidden via CSS)
    ├─ StatusBar
    ├─ ConnectionOverlay
    └─ DossierModal portal (z-index 10001, conditional render)

ChatView.tsx (per active room)
    │
    ├─ MessageList
    ├─ MessageComposer (file attach + paste)
    ├─ TypingIndicator
    ├─ NewMessagesIndicator
    ├─ SystemMessage (presence events)
    └─ MemberPanel (slide-in aside, toggle via presenceStore.isMemberPanelVisible)

State Layer (Zustand stores):
  auth-store     → accessToken, userId, deviceId, homeserverUrl, isAuthenticated, isAdmin [PERSISTED]
  connection-store → isInitialSync, syncState
  room-store     → rooms[], activeRoomId, unreadRooms
  message-store  → messagesByRoom{}, sentEventIds
  forum-store    → forum thread state
  voice-store    → peer connections, session state
  presence-store → ownPresence, isMemberPanelVisible
  dossier-store  → isOpen, targetUserId (open/close DossierModal)

Lib Layer:
  src/lib/matrix/auth.ts       → login, logout
  src/lib/matrix/client.ts     → MatrixClient singleton (getMatrixClient)
  src/lib/matrix/messaging.ts  → sendTextMessage, sendEditMessage, sendRedaction, isRoomAdmin
  src/lib/matrix/media.ts      → uploadContent, mxcToHttp, useAuthenticatedBlobUrl
  src/lib/matrix/profile.ts    → getRunnerDossier, setRunnerDossier, setDisplayName, setAvatarUrl
  src/lib/matrix/presence.ts   → getUserPresence, getRoomMembersWithPresence
  src/lib/matrix/sync.ts       → sync loop
  src/lib/matrix/threading.ts  → forum thread logic
  src/admin/adminApi.ts        → synapseAdminFetch() (raw fetch + Bearer)

Z-Index Hierarchy (existing):
  glitch-flash (9999) > CRT scanlines (9998) > vignette (9997)
  > Lightbox portal (10000) > DossierModal portal (10001) > Admin modals (10002)
```

**Established architectural invariants:**
- `getMatrixClient()` singleton — lib functions, not components, call the SDK
- Zustand stores are source of truth for UI state; SDK objects never serialized into Zustand
- All Matrix API calls go through `src/lib/matrix/` — never directly from components
- Raw `fetch()` with Bearer token for non-SDK-wrapped APIs (admin, account data writes)
- CSS Modules only — no Tailwind, no CSS-in-JS
- ReactDOM portals for modals: `ReactDOM.createPortal(modal, document.body)`
- `DossierModal` rendered from `AppLayout` conditioned on `dossierStore.isOpen`
- `MemberPanel` rendered inside `ChatView` as a slide-in `<aside>`, toggled via `presenceStore.isMemberPanelVisible`

---

## System Overview: v1.2 with Backend Service

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Browser (SPA)                               │
│                                                                      │
│  AppLayout                                                           │
│  ├─ ChatView ──── MessageComposer (sends m.text to Matrix)          │
│  ├─ SheetPanel (NEW: slide-in aside, same pattern as MemberPanel)   │
│  └─ DiceRollDialog (NEW: modal portal, z-index 10003)               │
│                                                                      │
│  State:                                                              │
│  ├─ auth-store (accessToken — used for Matrix AND middleware auth)  │
│  ├─ sheet-store (NEW: sheetData, gmDesignation, loading state)      │
│  └─ existing stores unchanged                                        │
│                                                                      │
│  Lib:                                                                │
│  ├─ src/lib/sheet/sheetApi.ts (NEW: fetch wrapper → middleware)     │
│  ├─ src/lib/sheet/diceRoller.ts (NEW: pure SR math, no I/O)        │
│  └─ existing lib/matrix/* unchanged                                  │
└──────────────┬─────────────────────────────┬────────────────────────┘
               │  Matrix Client-Server API    │  Sheet API (new)
               │  (existing, unchanged)       │  Bearer = Matrix token
               ▼                             ▼
┌──────────────────────┐       ┌──────────────────────────────────┐
│   Synapse Homeserver  │       │   Node/Express Middleware        │
│   (existing Podman    │       │   (NEW Podman container)         │
│    container)         │◄──────│   POST /api/auth/whoami →       │
│                       │       │   verifies Bearer token          │
│  /_matrix/client/v3/  │       │   GET/PUT /api/sheets/:userId   │
│  account/whoami       │       │   GET/PUT /api/rooms/:roomId/gm │
└──────────────────────┘       └──────────────┬───────────────────┘
                                               │  CouchDB HTTP API
                                               ▼
                                ┌──────────────────────────────────┐
                                │   CouchDB                        │
                                │   (NEW Podman container)         │
                                │   DB: sheets                     │
                                │   DB: gm_designations            │
                                └──────────────────────────────────┘
```

### Container Networking

All three containers (Synapse, Middleware, CouchDB) run under Podman. Containers on the same Podman network can reach each other by container name. The middleware does NOT need to be reachable from the internet — only from the browser's origin and from itself to Synapse/CouchDB.

```
Podman network: shadowrun-net (shared)
  shadowrun-synapse    → port 8008 (existing, exposed to host)
  shadowrun-middleware → port 3001 (NEW, exposed to host for browser access)
  shadowrun-couchdb    → port 5984 (NEW, NOT exposed to host — internal only)

Browser → http://localhost:3001 (middleware, via VITE_SHEET_API_URL env var)
Middleware → http://shadowrun-synapse:8008/_matrix/client/v3/account/whoami
Middleware → http://shadowrun-couchdb:5984/{db}/{doc}

CouchDB port 5984 is NOT exposed to the host. Only the middleware container
talks to CouchDB. This is the security boundary.
```

`dev-server.sh` needs a new block to start/stop the two additional containers and create the shared network.

---

## New vs Modified File Inventory

### New Files

| File | Category | Purpose |
|------|----------|---------|
| `src/lib/sheet/sheetApi.ts` | Lib | HTTP client for middleware — GET/PUT sheets, GET/PUT GM designation. Uses `auth-store.accessToken` as Bearer. |
| `src/lib/sheet/diceRoller.ts` | Lib | Pure SR5/SR6 dice math — no I/O, no side effects. `rollPool(dice, limit?)`, `formatRollResult(result)` for chat output. |
| `src/stores/sheet-store.ts` | Store | Zustand store: sheet data cache by userId, GM designation by roomId, loading/saving states, open/close sheet panel. |
| `src/components/sheet/SheetPanel.tsx` | Component | Slide-in aside, same structural pattern as `MemberPanel`. Shows attributes, skills, derived values. Own sheet editable; others read-only; GM can edit any. |
| `src/components/sheet/SheetSection.tsx` | Component | Collapsible section within SheetPanel (Attributes, Skills, Derived, Gear). Each skill row has a roll button. |
| `src/components/sheet/DiceRollDialog.tsx` | Component | Modal portal (z-index 10003). Shows pool preview + modifiers. Posts formatted result to Matrix on confirm. |
| `src/styles/sheet.css` | Style | SheetPanel, SheetSection, skill rows, roll button, dice dialog — terminal aesthetic. |
| `middleware/index.js` | Backend | Express app entry point: auth middleware, route handlers, CouchDB client calls. |
| `middleware/package.json` | Backend | Node dependencies: express, node-fetch (or built-in fetch in Node 18+). |
| `middleware/Dockerfile` | Backend | Container build — Node 18 Alpine, COPY, npm ci, CMD node index.js. |
| `couchdb/Dockerfile` (optional) | Backend | Trivial: FROM couchdb:3, COPY local.ini /etc/couchdb/local.ini. Only needed if custom config required; may use stock image directly. |

### Modified Files

| File | What Changes |
|------|-------------|
| `src/components/layout/AppLayout.tsx` | Add `<SheetPanel>` and `<DiceRollDialog>` conditional renders. Add sheet panel toggle button. |
| `src/components/chat/ChatView.tsx` | No structural change needed — sheet panel is in AppLayout, not per-chat. |
| `src/components/chat/MemberPanel.tsx` | Add "SHEET" button per member row to open SheetPanel for that user. |
| `dev-server.sh` | Add `shadowrun-middleware` and `shadowrun-couchdb` container start/stop/network setup. |
| `.env` (and `.env.example`) | Add `VITE_SHEET_API_URL=http://localhost:3001` |
| `vite.config.ts` | Possibly add dev proxy for `/api` → middleware to avoid CORS in dev. |
| `src/lib/utils/env.ts` | Expose `SHEET_API_URL` constant. |

### Unchanged Files (confirmed)

`src/lib/matrix/*`, `src/stores/auth-store.ts`, `src/stores/message-store.ts`, `src/stores/room-store.ts`, `src/components/chat/MessageComposer.tsx`, `src/admin/*`, `src/types/matrix.d.ts` — none of these need modification for v1.2.

---

## Data Flow: "Click Skill" to "Roll Posted in Chat"

This is the primary end-to-end flow in v1.2.

```
1. USER CLICKS ROLL on a skill row in SheetPanel
   │
   SheetSection.tsx: onClick handler reads skill name + base pool
   │  → calls sheet-store.openDiceDialog({ skill, basePool, limit })
   ▼

2. DICE ROLL DIALOG OPENS (modal portal)
   │
   DiceRollDialog.tsx renders:
   │  - Skill name and base pool (from sheet-store.diceDialogState)
   │  - Modifier input (+/- number, e.g. edge bonus or environmental penalty)
   │  - Final pool display: base + modifier = N dice
   │  - [ROLL] button and [CANCEL] button
   ▼

3. USER CLICKS [ROLL]
   │
   DiceRollDialog.tsx:
   │  const pool = basePool + modifier
   │  const result = diceRoller.rollPool(pool, limit)
   │    → result: { dice: number[], hits: number, ones: number,
   │                isGlitch: boolean, isCritGlitch: boolean,
   │                limit: number | null, edition: 'SR5' | 'SR6' }
   │
   │  const formatted = diceRoller.formatRollResult(result)
   │    → "[ROLL] Hacking 11d: 4 HITS | dice: 6 5 5 4 1 3 ... | limit 9 | no glitch"
   ▼

4. POST RESULT TO MATRIX CHAT
   │
   DiceRollDialog.tsx calls:
   │  sendTextMessage(activeRoomId, formatted)
   │    → src/lib/matrix/messaging.ts (existing function, no changes needed)
   │    → client.sendEvent(roomId, 'm.room.message', {
   │        body: formatted,
   │        msgtype: 'm.text'
   │      })
   ▼

5. MATRIX SYNC DELIVERS THE EVENT
   │
   useRoomTimeline fires RoomEvent.Timeline
   │  → message-store.addMessage(roomId, message)
   │  → MessageList re-renders with the roll result as a regular m.text message
   ▼

6. DIALOG CLOSES
   │
   sheet-store.closeDiceDialog()
```

Key insight: **dice roll results post as ordinary `m.text` events via the existing `sendTextMessage()` function**. No new Matrix event types. No modifications to `useRoomTimeline`, `message-store`, or `MessageItem`. The roll output is a pre-formatted string that all Matrix clients can read.

---

## Data Flow: Sheet API (Load / Save)

```
LOAD SHEET (on SheetPanel open):
   │
   SheetPanel.tsx mounts with userId prop
   │  → sheet-store.loadSheet(userId)
   │     → sheetApi.getSheet(userId)
   │        → fetch(`${SHEET_API_URL}/api/sheets/${encodeURIComponent(userId)}`, {
   │            headers: { Authorization: `Bearer ${authStore.accessToken}` }
   │          })
   │     → Middleware receives request:
   │        1. Extract Bearer token from Authorization header
   │        2. GET Synapse: /_matrix/client/v3/account/whoami
   │           → { user_id: "@requester:server" }
   │        3. If whoami fails or mismatches → 401
   │        4. GET CouchDB: /sheets/${encodeURIComponent(userId)}
   │        5. Return sheet document (or 404 if no sheet yet)
   │     → sheet-store.sheetsByUserId[userId] = sheetData
   ▼

SAVE SHEET (on edit + submit):
   │
   SheetPanel.tsx:
   │  → sheet-store.saveSheet(userId, sheetData)
   │     → sheetApi.putSheet(userId, sheetData)
   │        → fetch(`${SHEET_API_URL}/api/sheets/${encodeURIComponent(userId)}`, {
   │            method: 'PUT',
   │            headers: { Authorization: `Bearer ${authStore.accessToken}`,
   │                        'Content-Type': 'application/json' },
   │            body: JSON.stringify(sheetData)
   │          })
   │     → Middleware:
   │        1. Verify Bearer token → whoami → requesterId
   │        2. Check edit permission:
   │           a. requesterId === userId → owner, allow
   │           b. Is requester the GM of active room? → check CouchDB /gm_designations/roomId → allow
   │           c. Otherwise → 403
   │        3. PUT CouchDB /sheets/${encodeURIComponent(userId)}
   │           (CouchDB PUT requires _rev for updates — middleware manages this)
   │        4. Return updated sheet
   │     → sheet-store.sheetsByUserId[userId] = updated
   ▼
```

---

## Data Flow: GM Designation

```
GM DESIGNATION (admin or current GM sets GM for a room):
   │
   (UI: button in SheetPanel header or MemberPanel — "SET AS GM")
   │  → sheet-store.setGm(roomId, gmUserId)
   │     → sheetApi.putGm(roomId, gmUserId)
   │        → fetch(`${SHEET_API_URL}/api/rooms/${encodeURIComponent(roomId)}/gm`, {
   │            method: 'PUT',
   │            headers: { Authorization: `Bearer ${authStore.accessToken}` },
   │            body: JSON.stringify({ gmUserId })
   │          })
   │     → Middleware:
   │        1. Verify Bearer → whoami → requesterId
   │        2. Only Matrix room admins (power level >= 100) can set GM designation
   │           → GET Synapse /_matrix/client/v3/rooms/{roomId}/state/m.room.power_levels/
   │           → check requester's power level
   │        3. PUT CouchDB /gm_designations/${roomId}
   │     → sheet-store.gmByRoomId[roomId] = gmUserId
   ▼

GM CHECK (for edit permission in SheetPanel):
   │
   SheetPanel.tsx mount:
   │  → sheet-store.loadGm(activeRoomId)
   │     → sheetApi.getGm(activeRoomId)
   │     → sheet-store.gmByRoomId[activeRoomId] = gmUserId
   │
   const canEdit = (viewingUserId === authStore.userId) ||
                   (sheet-store.gmByRoomId[activeRoomId] === authStore.userId)
   ▼
```

---

## Middleware API Contract

The middleware exposes a thin REST API. All routes require `Authorization: Bearer <matrix_token>`.

| Method | Path | Auth check | Action |
|--------|------|-----------|--------|
| GET | `/api/sheets/:userId` | Any authenticated Matrix user | Return sheet doc for userId (or 404) |
| PUT | `/api/sheets/:userId` | Owner OR GM of active room | Upsert sheet doc in CouchDB |
| GET | `/api/rooms/:roomId/gm` | Any authenticated Matrix user | Return GM userId for room (or 404) |
| PUT | `/api/rooms/:roomId/gm` | Matrix room admin (power level >= 100) | Set GM designation for room |

**Token verification:** Every request calls Synapse `GET /_matrix/client/v3/account/whoami` with the forwarded Bearer token. This is the authoritative identity check — no JWT, no session state in middleware, no shared secret between frontend and middleware.

**CouchDB document shapes:**

```
Sheet document (DB: sheets, ID: urlencoded Matrix userId):
{
  "_id": "%40runner%3Aserver",
  "_rev": "...",      // CouchDB internal, middleware manages
  "userId": "@runner:server",
  "edition": "SR5",   // or "SR6"
  "attributes": {
    "body": 4, "agility": 6, "reaction": 5, "strength": 3,
    "willpower": 4, "logic": 5, "intuition": 5, "charisma": 3,
    "edge": 3, "magic": null, "resonance": null
  },
  "skills": [
    { "name": "Hacking", "rating": 9, "linked": "logic", "limit": "matrix" },
    ...
  ],
  "derived": {
    "initiative": "10 + 1d6",
    "composure": 7,
    "judgeIntentions": 8,
    "memory": 9,
    "liftCarry": 7
  },
  "gear": [],
  "augmentations": []
}

GM designation document (DB: gm_designations, ID: roomId):
{
  "_id": "!roomId:server",
  "_rev": "...",
  "roomId": "!roomId:server",
  "gmUserId": "@gm:server"
}
```

---

## Component Placement and Panel Pattern

### SheetPanel: Same Pattern as MemberPanel

`MemberPanel` is a `<aside>` rendered inside `ChatView`, toggled via `presenceStore.isMemberPanelVisible`. The sheet panel uses the same structural pattern but lives in `AppLayout` (not per-room `ChatView`) because sheet data is user-scoped, not room-scoped.

`AppLayout.tsx` currently renders:
- `MemberPanel` is inside `ChatView` (room-scoped)
- `DossierModal` as a portal from `AppLayout` (user-scoped, triggered from any context)

**SheetPanel placement: inside AppLayout alongside DossierModal.** Toggle via `sheet-store.isSheetPanelOpen` + `sheet-store.sheetPanelUserId`. The panel is a `<aside>` with a fixed-position right sidebar layout, visible as an overlay above the main content. CSS class `sheet-panel--visible` controls slide-in animation, same approach as `member-panel--visible`.

```
AppLayout.tsx additions:
  ├─ <SheetPanel /> (conditional on sheet-store.isSheetPanelOpen)
  └─ {isDiceDialogOpen && <DiceRollDialog />}  (portal, z-index 10003)
```

### DiceRollDialog: Same Pattern as DossierModal

`DossierModal` uses `ReactDOM.createPortal(modal, document.body)` at z-index 10001. `DiceRollDialog` follows the same pattern at z-index 10003 (above admin modals at 10002).

Updated Z-index hierarchy:
```
glitch-flash (9999) > CRT scanlines (9998) > vignette (9997)
> Lightbox portal (10000) > DossierModal portal (10001)
> Admin modals (10002) > DiceRollDialog portal (10003)
```

### Triggering Dice Roll from SheetPanel

Skill rows in `SheetSection` have a `[ROLL]` button. Clicking it:
1. Calls `sheet-store.openDiceDialog({ skill, basePool, limit })`
2. `AppLayout` detects `isDiceDialogOpen === true` and renders `<DiceRollDialog />`
3. DiceRollDialog reads dialog state from sheet-store, not props (same pattern as DossierModal reading from dossier-store)

---

## Sheet Store Shape

```typescript
// src/stores/sheet-store.ts
interface SheetState {
  // Panel state
  isSheetPanelOpen: boolean
  sheetPanelUserId: string | null

  // Sheet data cache (keyed by Matrix userId)
  sheetsByUserId: Record<string, SheetData>
  loadingByUserId: Record<string, boolean>
  savingByUserId: Record<string, boolean>
  errorByUserId: Record<string, string | null>

  // GM designation cache (keyed by Matrix roomId)
  gmByRoomId: Record<string, string | null>

  // Dice dialog state
  isDiceDialogOpen: boolean
  diceDialogContext: {
    skill: string
    basePool: number
    limit: number | null
    edition: 'SR5' | 'SR6'
  } | null

  // Actions
  openSheetPanel: (userId: string) => void
  closeSheetPanel: () => void
  loadSheet: (userId: string) => Promise<void>
  saveSheet: (userId: string, data: SheetData) => Promise<void>
  loadGm: (roomId: string) => Promise<void>
  setGm: (roomId: string, gmUserId: string) => Promise<void>
  openDiceDialog: (context: DiceDialogContext) => void
  closeDiceDialog: () => void
}
```

No persistence needed in sheet-store — sheet data is server-side in CouchDB. The store is a runtime cache.

---

## SheetApi Client Pattern

`src/lib/sheet/sheetApi.ts` follows the same pattern as `src/admin/adminApi.ts`: raw `fetch()` with Bearer token from auth-store, base URL from env.

```typescript
// Pattern — consistent with existing synapseAdminFetch() in adminApi.ts
function sheetApiFetch<T>(
  path: string,
  method: string = 'GET',
  body?: unknown
): Promise<T> {
  const { accessToken, homeserverUrl: _ } = useAuthStore.getState()
  const baseUrl = import.meta.env.VITE_SHEET_API_URL
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error ?? `Sheet API error: ${res.status}`)
    }
    return res.json()
  })
}
```

Key: `useAuthStore.getState()` (Zustand outside-React access) — the same pattern used in `adminApi.ts`. No React hook needed in lib functions.

---

## Dice Math Module

`src/lib/sheet/diceRoller.ts` is a pure module — no I/O, no React, no SDK. Testable in isolation.

SR5 rules (default):
- Roll N d6
- Hits: dice showing 5 or 6
- Glitch: more than half the dice show 1
- Critical glitch: glitch AND zero hits
- Limit: cap hits at limit value (SR5 only)

SR6 rules (configurable per group):
- No limits — edge points replace limit mechanic
- Glitch threshold same (>half dice show 1)

```typescript
interface RollResult {
  dice: number[]        // individual die values
  hits: number          // count of 5s and 6s
  ones: number          // count of 1s (for glitch detection)
  isGlitch: boolean     // ones > Math.floor(pool / 2)
  isCritGlitch: boolean // isGlitch && hits === 0
  limit: number | null  // applied limit (SR5) or null (SR6)
  effectiveHits: number // min(hits, limit) for SR5, hits for SR6
  edition: 'SR5' | 'SR6'
}

function rollPool(pool: number, limit: number | null, edition: 'SR5' | 'SR6'): RollResult
function formatRollResult(result: RollResult, skillName: string, modifier: number): string
```

`formatRollResult` returns a single string ready to post. Example:
```
[ROLL] Hacking +2: 4 HITS (limit 9) — dice: 6 5 5 4 1 3 2 4 6 1 — no glitch
```
```
[ROLL] Stealth -1: 0 HITS — dice: 1 1 1 2 3 — CRITICAL GLITCH
```

The format string is styled but plain text — rendered by `MessageItem` through react-markdown without special handling. Other group members see it as a normal chat message.

---

## Suggested Build Order

Dependencies drive the order. The middleware and CouchDB backend must exist before any sheet UI can function. The dice roller is pure logic that can be written and tested first.

```
Phase A: Backend Infrastructure (prerequisite for all sheet UI)
  ├─ A1: CouchDB container + schema design
  ├─ A2: Node/Express middleware (auth verify, CouchDB client, sheet routes)
  └─ A3: dev-server.sh updated (network, new containers)

Phase B: Frontend Foundation (can begin in parallel with A2-A3)
  ├─ B1: diceRoller.ts (pure logic, no backend needed)
  ├─ B2: sheetApi.ts (lib client — can be stubbed until A2 is done)
  └─ B3: sheet-store.ts (Zustand store — can be fully written before backend)

Phase C: Sheet Panel (requires A2+A3 running, B2+B3 done)
  ├─ C1: SheetPanel.tsx + SheetSection.tsx (view mode, read-only)
  ├─ C2: Own sheet edit mode in SheetPanel
  └─ C3: MemberPanel "SHEET" button integration

Phase D: Dice Roll Dialog (requires B1+B3+C1)
  ├─ D1: DiceRollDialog.tsx (pool preview + modifier input)
  └─ D2: Roll result → sendTextMessage() → chat post

Phase E: GM Features (requires C1+D1)
  ├─ E1: GM designation API routes (middleware) + sheetApi.getGm/putGm
  ├─ E2: sheet-store.gmByRoomId + loadGm/setGm actions
  └─ E3: GM edit permissions in SheetPanel + "SET GM" UI
```

| Phase | What to Build | Dependency | Why This Order |
|-------|--------------|------------|----------------|
| A1 | CouchDB container + document schema | None | Data layer first — everything reads/writes here |
| A2 | Express middleware + token auth | A1, running Synapse | Auth verification + CRUD routes before any frontend calls |
| A3 | dev-server.sh updates (network, containers) | A1, A2 | Can't test end-to-end without dev infra |
| B1 | diceRoller.ts | None | Pure logic — testable immediately, no backend needed |
| B2 | sheetApi.ts | A2 (or stub) | API client shape can be written to spec before backend runs |
| B3 | sheet-store.ts | B2 | Store shape drives component props |
| C1 | SheetPanel + SheetSection (read-only) | A2+A3, B2+B3 | Read before write — verify data loads before enabling edit |
| C2 | Own sheet edit mode | C1 | Write path requires read path to be working |
| C3 | MemberPanel "SHEET" trigger | C1 | Link existing UI to new panel after panel is built |
| D1 | DiceRollDialog (pool preview, modifier) | B1+B3, C1 | Dialog reads sheet data; needs store + dice logic |
| D2 | Roll → sendTextMessage | D1 | Post to chat after dialog UI is confirmed |
| E1 | GM API routes in middleware | A2 | Extend middleware before client code |
| E2 | sheet-store GM actions | E1, B3 | Client-side GM state after server routes exist |
| E3 | GM edit permissions + SET GM UI | E2, C2 | Permissions layer after basic edit works |

**Critical ordering constraints:**
- Backend (A-phases) must be running before any frontend network calls can be tested end-to-end. Build and verify A1-A3 as a unit first.
- `diceRoller.ts` (B1) is the only piece that can be written and verified in complete isolation — no backend, no React. Write and unit-test it early.
- C1 (sheet view) must precede C2 (sheet edit) and D1 (dice dialog) — both depend on sheet data being loadable.
- D2 (post to chat) reuses `sendTextMessage()` unchanged — this is a zero-modification integration of new with existing.
- E-phases (GM) can be deferred to after C and D phases are functional. The group can use the app without GM designation initially.

---

## Modified Component: AppLayout.tsx

Current structure (AppLayout.tsx lines 59-106):
```
<div className="app-layout">
  <aside> RoomList + logout </aside>
  <main> ChatView | ForumView </main>
  {isInSession && <VoicePeerPanel />}
  <VoiceBar />
  <StatusBar />
  <ConnectionOverlay />
  {isDossierOpen && <DossierModal ... />}
</div>
```

v1.2 additions:
```
<div className="app-layout">
  <aside> RoomList + logout </aside>
  <main> ChatView | ForumView </main>
  {isInSession && <VoicePeerPanel />}
  <VoiceBar />
  <StatusBar />
  <ConnectionOverlay />
  {isDossierOpen && <DossierModal ... />}
  {isSheetPanelOpen && sheetPanelUserId && (  // NEW
    <SheetPanel userId={sheetPanelUserId} onClose={closeSheetPanel} />
  )}
  {isDiceDialogOpen && diceDialogContext && (  // NEW
    <DiceRollDialog context={diceDialogContext} roomId={activeRoomId} />
  )}
</div>
```

`SheetPanel` and `DiceRollDialog` are read from `sheet-store` the same way `DossierModal` reads from `dossier-store`.

---

## Modified Component: MemberPanel.tsx

Current: member rows call `openDossier(member.userId)` on click.

v1.2 addition: add a `[SHEET]` button per member row. Calls `sheet-store.openSheetPanel(member.userId)`. The button sits alongside the existing `PresenceGlow` display name, consistent with the terminal-button pattern used elsewhere (`[MEMBERS]`, `[DISCONNECT]`).

The "SHEET" trigger could also live in DossierModal (a `[SHEET]` button in the footer when viewing another runner), but MemberPanel is simpler and more direct.

---

## Container Networking: Concrete Configuration

### Development (dev-server.sh additions)

```bash
NETWORK_NAME="shadowrun-net"
COUCHDB_CONTAINER="shadowrun-couchdb"
MIDDLEWARE_CONTAINER="shadowrun-middleware"
MIDDLEWARE_PORT=3001

# Create shared network (idempotent)
podman network exists "$NETWORK_NAME" || podman network create "$NETWORK_NAME"

# Start Synapse on the network (add --network flag to existing start command)
podman run -d \
  --name "$CONTAINER_NAME" \
  --network "$NETWORK_NAME" \
  -v "$VOLUME_NAME:/data:Z" \
  -p "$PORT:8008" \
  "$IMAGE"

# Start CouchDB (no host port exposure — internal only)
podman run -d \
  --name "$COUCHDB_CONTAINER" \
  --network "$NETWORK_NAME" \
  -e COUCHDB_USER=admin \
  -e COUCHDB_PASSWORD=shadowrun-dev \
  docker.io/couchdb:3

# Start middleware
podman run -d \
  --name "$MIDDLEWARE_CONTAINER" \
  --network "$NETWORK_NAME" \
  -p "$MIDDLEWARE_PORT:3001" \
  -e SYNAPSE_URL="http://shadowrun-synapse:8008" \
  -e COUCHDB_URL="http://admin:shadowrun-dev@shadowrun-couchdb:5984" \
  shadowrun-middleware:latest
```

### Environment Variables

```
# .env (frontend)
VITE_HOMESERVER_URL=http://localhost:8008   # existing
VITE_SHEET_API_URL=http://localhost:3001    # NEW

# middleware environment (set via podman run -e)
SYNAPSE_URL=http://shadowrun-synapse:8008
COUCHDB_URL=http://admin:password@shadowrun-couchdb:5984
PORT=3001
```

### CORS

The middleware must respond to browser requests from the Vite dev server origin (typically `http://localhost:5173`). Express `cors()` middleware configured to allow the frontend origin, with `Authorization` header in `allowedHeaders`.

In production (if ever deployed), a reverse proxy (nginx) in front of both Synapse and the middleware eliminates CORS by serving both from the same origin.

---

## Architectural Patterns to Follow

### Pattern 1: Auth Token Forwarded, Not Stored

The frontend's Matrix Bearer token is forwarded as-is to the middleware on every request. The middleware verifies it against Synapse `/account/whoami` on every call. No separate session, no JWT, no shared secret.

This mirrors how `synapseAdminFetch()` in `adminApi.ts` uses the same token for Synapse Admin API calls. Consistent pattern — one credential, verified at the authoritative source.

### Pattern 2: Store Opens Panel, Component Reads Store

`dossier-store` has `open(userId)` / `close()` actions. `AppLayout` renders `DossierModal` conditioned on `isOpen`. `DossierModal` reads `targetUserId` from the store, not props.

`sheet-store` follows exactly this pattern: `openSheetPanel(userId)` / `closeSheetPanel()`. `AppLayout` conditions on `isSheetPanelOpen`. `SheetPanel` reads `sheetPanelUserId` from the store.

Do not pass userId as a prop through intermediate components — use the store's open/close actions as the API surface.

### Pattern 3: MXC URIs Stored, HTTP URLs Resolved at Render Time

Applied in v1.1 for media. Not directly relevant to sheet data, but the principle of storing stable identifiers and resolving display representations at render time applies to sheet data too: store raw CouchDB document data in the sheet-store, derive display values (e.g., initiative formula, derived stat calculations) at render time in the component.

### Pattern 4: Pure Logic Module for Domain Math

`diceRoller.ts` is a pure module: same inputs always produce outputs in the same distribution (randomness is the only non-determinism), no side effects, no React, no SDK imports. This makes it unit-testable and keeps SR dice math isolated from UI concerns.

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Exposing CouchDB Directly to the Browser

**What might seem easier:** Run CouchDB with CORS enabled and call it directly from the frontend with the Matrix token as auth.

**Why it's wrong:** CouchDB does not understand Matrix tokens. You'd need to either (a) disable CouchDB auth entirely (dangerous) or (b) store a CouchDB credential in the frontend (leaks on inspection). The middleware layer is not optional.

**Do this instead:** All browser requests go to the middleware. CouchDB is only accessible within the container network.

### Anti-Pattern 2: New Matrix Event Type for Dice Rolls

**What might seem appealing:** Create a `net.shadowrun.dice_roll` Matrix event type, render it specially in `MessageItem`.

**Why it's wrong:** Adds a new Matrix event type, a new branch in `useRoomTimeline`, a new render path in `MessageItem`, and breaks display in any other Matrix client (Element, etc.) the group might use to check the room. None of this adds user value.

**Do this instead:** Post roll results as plain `m.text` via existing `sendTextMessage()`. The formatted string is readable by everyone and all clients. If rich roll rendering is ever needed in the future, it can be added then.

### Anti-Pattern 3: Sheet Panel as a New Route

**What might seem logical:** Add a `/sheet/:userId` route for character sheets.

**Why it's wrong:** The sheet is an in-context panel, not a separate destination. The user is using the chat while the sheet is visible. Navigating away from the chat to a sheet URL breaks the "panel alongside chat" mental model. It also requires a router change and complicates back-navigation.

**Do this instead:** `SheetPanel` as a slide-in `<aside>` in `AppLayout`, same pattern as `MemberPanel`. Fixed-position overlay on the right, toggled by store state.

### Anti-Pattern 4: Storing CouchDB `_rev` in the Frontend

**What CouchDB requires:** Every PUT/POST to update an existing document must include the current `_rev` field. Forgetting it causes a 409 conflict.

**Why the frontend should not manage `_rev`:** It creates a stale-cache problem — if another client updates the document, the frontend's cached `_rev` is wrong.

**Do this instead:** The middleware reads the current `_rev` from CouchDB before every PUT, then writes with the correct `_rev`. The frontend sends the sheet data contents only; the middleware handles CouchDB's optimistic concurrency internally. The frontend never sees or stores `_rev`.

### Anti-Pattern 5: Dice Modifier State in the Sheet Store

**What seems convenient:** Store the modifier value in `sheet-store.diceDialogContext` so it persists between rolls.

**Why it's wrong:** Modifiers are transient per-roll state. A stale modifier from a previous roll appearing as the default for the next roll will cause incorrect dice pools without the user noticing.

**Do this instead:** Modifier is local state in `DiceRollDialog` component, initialized to 0 on each open. `diceDialogContext` in sheet-store carries only the skill-derived values (base pool, limit, edition) that are pre-populated from the sheet.

---

## Integration Points Summary

### Files that Open New Components

| Trigger Location | Opens | Via |
|-----------------|-------|-----|
| `MemberPanel.tsx` [SHEET] button | `SheetPanel` | `sheet-store.openSheetPanel(userId)` |
| `SheetSection.tsx` [ROLL] button | `DiceRollDialog` | `sheet-store.openDiceDialog(context)` |
| `MemberPanel.tsx` member row click | `DossierModal` | `dossier-store.open(userId)` (unchanged) |

### Files that Make Network Calls to Middleware

| File | Calls | Purpose |
|------|-------|---------|
| `src/lib/sheet/sheetApi.ts` | `GET /api/sheets/:userId` | Load sheet data |
| `src/lib/sheet/sheetApi.ts` | `PUT /api/sheets/:userId` | Save sheet data |
| `src/lib/sheet/sheetApi.ts` | `GET /api/rooms/:roomId/gm` | Load GM designation |
| `src/lib/sheet/sheetApi.ts` | `PUT /api/rooms/:roomId/gm` | Set GM designation |

### Files That Use Existing sendTextMessage (Unchanged)

| File | What It Does |
|------|-------------|
| `src/components/sheet/DiceRollDialog.tsx` | Calls `sendTextMessage(roomId, formattedResult)` — same function, no changes needed |

### Existing Files NOT Modified by v1.2

- `src/lib/matrix/messaging.ts` — no new functions needed; `sendTextMessage` used as-is
- `src/hooks/useRoomTimeline.ts` — no new event types; roll results are `m.text`
- `src/stores/message-store.ts` — no changes; roll results processed through normal timeline path
- `src/components/chat/MessageItem.tsx` — no changes; roll results render as standard text
- `src/components/chat/MessageComposer.tsx` — no changes
- `src/types/matrix.d.ts` — no new types needed for roll results
- `src/admin/*` — unchanged
- All other stores, hooks, lib files — unchanged

---

## Confidence Assessment

| Area | Confidence | Source |
|------|------------|--------|
| Existing component structure | HIGH | Direct source inspection of all src/ files |
| DossierModal + dossier-store pattern (template for dice dialog) | HIGH | Direct source inspection — DossierModal.tsx, dossier-store.ts |
| MemberPanel pattern (template for SheetPanel) | HIGH | Direct source inspection — MemberPanel.tsx, ChatView.tsx |
| AppLayout conditional render pattern | HIGH | Direct source inspection — AppLayout.tsx |
| sendTextMessage reuse for roll output | HIGH | Direct source inspection — messaging.ts shows standard m.text send |
| auth-store.accessToken available outside React (getState()) | HIGH | Direct source inspection — adminApi.ts uses this pattern |
| SR5 dice math (hits = 5+, glitch = >half 1s, crit glitch) | HIGH | SR5 core rulebook rules, stable and well-known |
| SR6 rules differences (no limits, edge mechanic) | MEDIUM | SR6 rules — limit removal confirmed, edge mechanic details need verification against specific edition rules |
| CouchDB _rev management pattern | HIGH | CouchDB documentation — optimistic concurrency via _rev is core to CouchDB |
| Podman container networking via shared network | HIGH | Podman documentation — container-name DNS resolution on shared network |
| Synapse /account/whoami for token verification | HIGH | Matrix spec — standard endpoint for Bearer token identity |
| Middleware power level check for GM designation | MEDIUM | Requires Synapse state event read; endpoint pattern established in existing admin code |

---

## Sources

- Direct codebase inspection: all files in `src/` (March 2026) — HIGH confidence
- `src/components/dossier/DossierModal.tsx` — portal pattern for DiceRollDialog
- `src/stores/dossier-store.ts` — open/close store pattern for sheet-store
- `src/components/chat/MemberPanel.tsx` — slide-in panel pattern for SheetPanel
- `src/components/layout/AppLayout.tsx` — where new panels integrate
- `src/admin/adminApi.ts` — `useAuthStore.getState()` pattern for sheetApi.ts
- `src/lib/matrix/messaging.ts` — `sendTextMessage()` reused unchanged for roll output
- Matrix Client-Server API — `/account/whoami`: https://spec.matrix.org/v1.11/client-server-api/#get_matrixclientv3accountwhoami
- CouchDB HTTP API (_rev, upsert pattern): https://docs.couchdb.org/en/stable/api/document/common.html
- Podman network documentation: https://docs.podman.io/en/latest/markdown/podman-network.1.html
- SR5 Core Rulebook — dice pool mechanics (hits = 5+, glitch = >half 1s)

---

*Architecture research for: ShadowrunMatrixClient v1.2 — Runner Sheets & Dice*
*Researched: 2026-03-06*

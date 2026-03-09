# Phase 11: Sheet Backend Service - Context

**Gathered:** 2026-03-07
**Status:** Ready for planning

<domain>
## Phase Boundary

A standalone backend service — CouchDB + Node.js middleware — that the React client calls for all character sheet data. Matrix Bearer token auth gates every request. Containerized alongside the existing Synapse Podman setup. No UI in this phase — only the service, its API, and dev infrastructure.

</domain>

<decisions>
## Implementation Decisions

### Container topology
- Separate containers joined to a named Podman network (not same pod/namespace)
- CouchDB runs as its own container using the official image; data persists in a named volume
- Node sheet service is a separate container on the same named network
- Extend `dev-server.sh` — one command starts everything (Synapse + CouchDB + sheet service)

### Auth
- Validate Matrix Bearer tokens via `/_matrix/client/v3/account/whoami` on Synapse
- Short-lived in-memory cache (~60s) per token → userId mapping; reduces Synapse load
- Node communicates with Synapse via internal Podman network (e.g. `http://synapse:8008`) — not the public URL
- Invalid/expired token → 401 with `{error: 'M_UNKNOWN_TOKEN'}`; React client detects 401 and boots user to login screen (same pattern as Matrix session expiry)
- Sheet service exposes port **8080**

### Sheet data schema (SR5 only — no SR6 support)
- Single document per user in CouchDB, keyed by Matrix userId
- Attributes stored as flat object with numeric values:
  - Physical: BOD, AGI, REA, STR
  - Mental: WIL, LOG, INT, CHA
  - Special: EDG, ESS, MAG (or RES for technomancers)
- Derived values (Initiative = REA+INT, Composure = WIL+CHA, etc.) are NOT stored — computed client-side at render time
- Skills: array of `{ name: string, rating: number, linked_attr: string }` — flexible list, any skill at any rating; `linked_attr` drives dice pool calculation in the roll dialog
- Gear and augmentations: free-form array of `{ name: string, notes: string }` — no rigid categorization

### API surface
- React client discovers service via `VITE_SHEET_SERVICE_URL` env var (e.g. `http://localhost:8080`) — consistent with `VITE_MATRIX_BASE_URL` pattern
- Endpoints:
  - `GET  /sheets/:userId` — fetch sheet (auth required; any authenticated user can read any sheet)
  - `PUT  /sheets/:userId` — save/replace sheet (auth required; userId must match token owner, except GM — Phase 13)
  - `GET  /sheets` — list all sheets (GM/admin only — Phase 13)
- No sheet yet → GET returns 404; client shows empty sheet UI. First PUT creates the document — no auto-creation on GET
- Node validates PUTs: required fields present, attributes are numbers, skills is array of correct shape — rejects with 400 on malformed data

### Claude's Discretion
- CouchDB admin credentials and database initialization details
- Node framework choice (Express vs Fastify or similar)
- Exact cache eviction strategy (TTL, max size)
- Error response body format beyond the 401 case
- Docker/Podman image tags and build approach for Node service

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `useAuthStore` (Zustand): holds `accessToken` and `userId` — sheet API calls on the React side will read token from here, same as `synapseAdminFetch()`
- `synapseAdminFetch()` pattern in `src/lib/matrix/admin.ts`: raw `fetch()` with `Authorization: Bearer` header — sheet service client calls will follow this exact pattern

### Established Patterns
- `VITE_MATRIX_BASE_URL` in `.env`: same pattern for `VITE_SHEET_SERVICE_URL`
- Raw `fetch()` for non-Matrix API calls (Admin API precedent) — sheet service calls follow the same approach
- `useAuthStore.getState()` to read auth state outside React render cycle — sheet API utility function should use this

### Integration Points
- `dev-server.sh`: add CouchDB + Node service container startup here
- `.env` / `.env.example`: add `VITE_SHEET_SERVICE_URL`
- New `src/lib/sheets/` module: sheet API client (GET/PUT), analogous to `src/lib/matrix/admin.ts`

</code_context>

<specifics>
## Specific Ideas

- No specific references — open to standard approaches for the Node service

</specifics>

<deferred>
## Deferred Ideas

- SR6 edition support — explicitly out of scope; SR5 only for v1.2
- GM authorization on `PUT /sheets/:userId` (editing others' sheets) — Phase 13
- `GET /sheets` list-all endpoint authorization (GM/admin gate) — Phase 13

</deferred>

---

*Phase: 11-sheet-backend-service*
*Context gathered: 2026-03-07*

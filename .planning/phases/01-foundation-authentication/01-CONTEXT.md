# Phase 1: Foundation & Authentication - Context

**Gathered:** 2026-02-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Matrix SDK integration, login flow with session persistence, and room list sidebar. Users can authenticate, see their joined rooms grouped by type, switch between rooms, and log out. The boot-sequence animation is Phase 6 (aesthetic), but the login form itself is scoped here.

</domain>

<decisions>
## Implementation Decisions

### Login form design
- Sequential terminal-style prompts, not a traditional form — `USERNAME > _` then `PASSWORD > _`
- Homeserver URL pre-filled from .env, hidden behind an "Advanced" toggle
- ASCII art banner displayed above the login prompts (project name/logo)
- Login failure: screen glitch flash effect, then red-glow error text 'ACCESS DENIED: Invalid credentials', re-prompt
- No registration flow — login only

### Room list layout
- Section headers for room type groups: `// TEXT CHANNELS`, `// FORUMS` with rooms listed under each
- Each room also has a type glyph/icon prefix alongside the section headers
- Room entries show name only — minimal, clean
- Active room indicated by left border glow in phosphor green
- Sidebar width: Claude's discretion (fixed width preferred for terminal feel)

### Connection states
- Initial sync: terminal boot log with status lines typing out character by character ('Establishing uplink...', 'Syncing room data...')
- After sync completes: snap cut to main app — no fade, instant terminal switch
- Connection drop mid-session: full overlay dims the UI with centered reconnection message, blocks interaction until reconnected
- Overlay shows auto-retry status with countdown

### Session edge cases
- Expired token: display 'SESSION EXPIRED // Re-authenticate to continue' then show login prompts
- Multiple tabs: detect and block duplicate sessions — show 'Session active in another tab'
- Homeserver unreachable at login: auto-retry loop with countdown ('UPLINK FAILED // Retrying in 5s...')
- Status bar after login: small text showing 'CONNECTED: matrix.example.com' for awareness/debugging

### Claude's Discretion
- Sidebar fixed width value
- Exact boot log message content and timing between lines
- Connection overlay visual design
- Tab detection mechanism (BroadcastChannel API or similar)
- Error message exact wording and styling details

</decisions>

<specifics>
## Specific Ideas

- Login flow should feel like typing commands into a terminal — sequential prompts, not a form grid
- ASCII art banner sets the tone before the user even types anything
- The glitch flash on login failure is a key immersion moment — screen briefly corrupts, then error appears
- "Snap cut" after sync mirrors how a terminal clears and presents a new screen — no smooth transitions
- Status bar showing homeserver URL keeps the "connected to network" illusion alive

</specifics>

<deferred>
## Deferred Ideas

- Electron/desktop app wrapper — user prefers desktop app over browser, but Electron is out of scope for MVP. Revisit post-MVP.

</deferred>

---

*Phase: 01-foundation-authentication*
*Context gathered: 2026-02-21*

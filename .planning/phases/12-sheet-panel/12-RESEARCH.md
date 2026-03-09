# Phase 12: Character Sheet Panel - Research

**Researched:** 2026-03-07
**Domain:** React panel UI + Zustand store + SR5 dice math (pure TypeScript)
**Confidence:** HIGH (direct codebase inspection + established project patterns)

---

## Summary

Phase 12 is a pure frontend phase. The backend (sheet service at `:8080`, `fetchSheet`/`saveSheet` in `src/lib/sheets/api.ts`) was fully built in Phase 11. Phase 12 builds the in-app panel UI that calls that API, stores the result in a new Zustand store, and renders an editable form for the owner and a read-only view for others.

The key architectural insight: everything in this phase follows patterns already established in this codebase. `SheetPanel` mirrors `MemberPanel` (slide-in aside, toggled via store state). The sheet Zustand store mirrors `dossier-store` (open/close + userId target). The "editable for own, read-only for others" logic mirrors `DossierModal` (isSelf check drives mode). There is no novel UI architecture to design — the project already has the patterns; this phase implements them for sheet data.

The data contract is already locked by Phase 11: `CharacterSheet` has `attributes` (BOD/AGI/REA/STR/WIL/LOG/INT/CHA/EDG/ESS + optional MAG/RES), `skills[]` (name/rating/linked_attr), and `gear[]` (name/notes). The `fetchSheet`/`saveSheet` functions in `src/lib/sheets/api.ts` are ready to call. No backend changes needed.

**Primary recommendation:** Build `sheet-store.ts` first (drives component props), then `SheetPanel.tsx` in read-only mode (verify data loads), then add edit mode for own sheet, then wire the `[SHEET]` button into `MemberPanel`. Keep the panel as a fixed-position right-side overlay (same as `VoicePeerPanel` pattern), not a route change.

---

## Standard Stack

### Core (all already installed — no new packages needed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | ^19.2.4 | Component rendering | Already installed |
| Zustand | ^5.0.11 | Sheet panel state (open/close, cached data, loading) | Already installed; `dossier-store` is the template |
| TypeScript | ^5.9.3 | Type-safe sheet data interfaces | Already installed |

### No New npm Packages

`src/lib/sheets/api.ts` (Phase 11) uses native `fetch`. The sheet store uses Zustand (installed). The panel uses React (installed). CSS uses the project's existing terminal aesthetic.

**No additional `npm install` needed for Phase 12.**

### Supporting
| Addition | Purpose |
|---------|---------|
| `src/stores/sheet-store.ts` | New Zustand store (no new package — Zustand already installed) |
| `src/styles/sheet.css` | New CSS file following existing patterns in `dossier.css` / `voice.css` |

---

## Architecture Patterns

### Recommended File Structure

```
src/
├── stores/
│   └── sheet-store.ts          # NEW: Zustand store for sheet panel state + data cache
├── components/
│   └── sheet/
│       ├── SheetPanel.tsx       # NEW: slide-in aside panel (owner editable, others read-only)
│       └── SheetSection.tsx     # NEW: collapsible section (Attributes, Skills, Gear)
├── styles/
│   └── sheet.css               # NEW: panel layout, section styles, field rows
└── lib/
    └── sheets/
        └── api.ts              # EXISTING (Phase 11) — fetchSheet, saveSheet, CharacterSheet
```

**Modified files:**
- `src/components/layout/AppLayout.tsx` — add `<SheetPanel>` conditional render + import sheet-store
- `src/components/chat/MemberPanel.tsx` — add `[SHEET]` button per member row

### Pattern 1: Sheet Store (mirrors dossier-store)

**Template:** `src/stores/dossier-store.ts` (13 lines, open/close/targetUserId)

**What:** Zustand store with open/close actions, target userId, cached sheet data, and loading state.

**No persistence** — sheet data lives in CouchDB; the store is a runtime cache only.

```typescript
// src/stores/sheet-store.ts
import { create } from 'zustand'
import { fetchSheet, saveSheet, CharacterSheet } from '@/lib/sheets/api'

interface SheetState {
  // Panel open/close (mirrors dossier-store pattern)
  isOpen: boolean
  targetUserId: string | null
  open: (userId: string) => void
  close: () => void

  // Sheet data cache (keyed by userId — avoid re-fetching)
  sheetsByUserId: Record<string, CharacterSheet | null>
  loadingByUserId: Record<string, boolean>
  errorByUserId: Record<string, string | null>

  // Actions
  loadSheet: (userId: string) => Promise<void>
  saveSheet: (userId: string, data: CharacterSheet) => Promise<void>
}

export const useSheetStore = create<SheetState>((set, get) => ({
  isOpen: false,
  targetUserId: null,
  sheetsByUserId: {},
  loadingByUserId: {},
  errorByUserId: {},

  open: (userId) => {
    set({ isOpen: true, targetUserId: userId })
    // Auto-load on open if not cached
    if (get().sheetsByUserId[userId] === undefined) {
      void get().loadSheet(userId)
    }
  },
  close: () => set({ isOpen: false, targetUserId: null }),

  loadSheet: async (userId) => {
    set((s) => ({ loadingByUserId: { ...s.loadingByUserId, [userId]: true } }))
    try {
      const sheet = await fetchSheet(userId)
      set((s) => ({
        sheetsByUserId: { ...s.sheetsByUserId, [userId]: sheet },
        errorByUserId: { ...s.errorByUserId, [userId]: null },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Load failed'
      set((s) => ({
        errorByUserId: { ...s.errorByUserId, [userId]: msg },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
    }
  },

  saveSheet: async (userId, data) => {
    set((s) => ({ loadingByUserId: { ...s.loadingByUserId, [userId]: true } }))
    try {
      await saveSheet(userId, data)
      // Update cache with saved data
      set((s) => ({
        sheetsByUserId: { ...s.sheetsByUserId, [userId]: data },
        errorByUserId: { ...s.errorByUserId, [userId]: null },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      set((s) => ({
        errorByUserId: { ...s.errorByUserId, [userId]: msg },
        loadingByUserId: { ...s.loadingByUserId, [userId]: false },
      }))
      throw err // re-throw so component can show inline error
    }
  },
}))
```

### Pattern 2: SheetPanel (mirrors DossierModal structure, side-panel layout)

**Template:** `src/components/dossier/DossierModal.tsx` for view/edit mode logic; `src/components/voice/VoicePeerPanel` for right-side fixed overlay positioning.

**What:** A `<aside>` with fixed-position right-side layout. Not a portal — it renders directly in the component tree like `MemberPanel`. Conditionally rendered from `AppLayout` when `isOpen === true`.

**Ownership check:** `getMatrixClient()?.getUserId() === targetUserId` — same pattern as `DossierModal`'s `isSelf` check.

```typescript
// src/components/sheet/SheetPanel.tsx (sketch)
import { getMatrixClient } from '@/lib/matrix/client'
import { useSheetStore } from '@/stores/sheet-store'

export function SheetPanel({ userId, onClose }: { userId: string; onClose: () => void }) {
  const selfId = getMatrixClient()?.getUserId() ?? null
  const isOwn = userId === selfId

  const sheet = useSheetStore((s) => s.sheetsByUserId[userId])
  const isLoading = useSheetStore((s) => s.loadingByUserId[userId] ?? false)
  const error = useSheetStore((s) => s.errorByUserId[userId] ?? null)
  const saveSheetAction = useSheetStore((s) => s.saveSheet)
  const loadSheetAction = useSheetStore((s) => s.loadSheet)

  // Edit mode local state — only relevant for owner
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [editData, setEditData] = useState<CharacterSheet | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Load on mount if not cached
  useEffect(() => {
    if (sheet === undefined) {
      void loadSheetAction(userId)
    }
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Escape closes panel
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])
  // ...
}
```

**Key prop to AppLayout:**
```typescript
// AppLayout.tsx addition:
const { isOpen: isSheetOpen, targetUserId: sheetUserId, close: closeSheet } = useSheetStore()

// In JSX:
{isSheetOpen && sheetUserId && (
  <SheetPanel userId={sheetUserId} onClose={closeSheet} />
)}
```

### Pattern 3: MemberPanel [SHEET] Button

**What:** Each member row in `MemberPanel` gets a `[SHEET]` button that calls `sheet-store.open(userId)`. Positioned alongside the existing click-to-open-dossier behavior.

**Current pattern (MemberPanel.tsx line 134):** Member row click opens dossier. The [SHEET] button must be a separate element with `e.stopPropagation()` so it doesn't also trigger the dossier.

```typescript
// MemberPanel.tsx member row addition
import { useSheetStore } from '@/stores/sheet-store'

const { open: openSheet } = useSheetStore()

// In the member row render:
<div key={member.userId} className="member-item member-item--clickable"
  onClick={() => openDossier(member.userId)} style={{ cursor: 'pointer' }}>
  <PresenceGlow presence={member.presence}>{member.displayName}</PresenceGlow>
  {getRoleLabel(member.powerLevel) && (
    <span className="member-role">{getRoleLabel(member.powerLevel)}</span>
  )}
  <button
    className="member-sheet-btn"
    onClick={(e) => { e.stopPropagation(); openSheet(member.userId) }}
  >
    [SHEET]
  </button>
</div>
```

### Pattern 4: SR5 Sheet Data Display

**Attribute abbreviations** (from `src/lib/sheets/api.ts`): BOD, AGI, REA, STR, WIL, LOG, INT, CHA, EDG, ESS, MAG (optional), RES (optional).

**Skills**: each has `name`, `rating`, `linked_attr`. Display as `SkillName (Rating) [ATTR]`.

**Derived values** (SR5 formulas — computed at render time, not stored):
- Composure: WIL + CHA
- Judge Intentions: INT + CHA
- Memory: LOG + WIL
- Lift/Carry: BOD + STR
- Initiative: REA + INT (display as "REA + INT + 1d6" — the +1d6 is rolled, not computed statically)
- Physical Limit: `floor((STR * 2 + BOD + REA) / 3)` (SR5 p. 50)
- Mental Limit: `floor((LOG * 2 + INT + WIL) / 3)` (SR5 p. 50)
- Social Limit: `floor((CHA * 2 + WIL + Essence) / 3)` (SR5 p. 50)

These derived values are computed in the component from raw attributes — no stored derived values needed (same principle as "derive display from stored data at render time").

### Pattern 5: Edit Mode for Own Sheet

**Pattern:** Local state `editData` initialized from `sheet` on edit-mode entry. Save calls `saveSheetAction(userId, editData)`. Cancel resets `editData` to current `sheet`. Mirrors the `DossierModal` edit/save/cancel/error cycle exactly.

**Inline attribute editing:** `<input type="number" min="1" max="12">` for each attribute. Skills are more complex — the edit flow should support add/remove/edit rows. For MVP: edit existing skill ratings (not add/remove — that can be Phase 13 enhancement).

### Anti-Patterns to Avoid

- **SheetPanel as a route:** The sheet is a panel alongside chat, not a navigation destination. Adding `/sheet/:userId` would break the in-context mental model. Use the `isOpen` Zustand toggle pattern.
- **Storing derived stats in the API payload:** Composure, limits, etc. are computed from raw attributes. Don't store them — compute them at render time. The `CharacterSheet` interface (Phase 11) already excludes derived values from the schema.
- **Fetching sheet on every render:** Cache in `sheetsByUserId` by userId. Only fetch if `sheetsByUserId[userId] === undefined`. Avoid re-fetching when the panel closes and reopens for the same user.
- **Using `null` as "not fetched":** Use `undefined` to mean "not yet fetched" and `null` to mean "fetched, no sheet exists (404)". This distinction enables the "create first sheet" state vs "loading" state.
- **Edit state in Zustand:** Unsaved edits are transient. Keep `editData` as local component state (`useState`) not in the store. Only committed saves go to the store cache.
- **Single useGlitchHover for multiple buttons:** Phase 08 decision — per-button `useGlitchHover(350)` instances avoid the combined-textContent glitch artifact. Apply this to [EDIT], [SAVE], [CANCEL], and [SHEET] buttons.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SR5 Physical/Mental/Social limits | Custom formula in ad-hoc locations | Compute in `SheetPanel.tsx` from raw attributes (formula below) | Simple math, no library — but keep it in one place, not scattered |
| Sheet API calls | New fetch logic | `fetchSheet` / `saveSheet` from `src/lib/sheets/api.ts` | Phase 11 already built and tested this |
| Store open/close | Custom React context | Zustand `useSheetStore` with `open`/`close` | Matches existing `dossier-store` / `room-store` patterns |
| Slide-in CSS animation | JS-driven animation | CSS class toggle `.sheet-panel--visible` + `transform: translateX` | Same as `member-panel--visible` in `presence.css` |

**Key insight:** SR5 limit formulas appear complex but are single-expression math. The "hard" part of this phase is the edit form UX (attribute inputs, skill list management) and getting the panel/store wiring right. The math itself is trivial.

---

## Common Pitfalls

### Pitfall 1: undefined vs null for missing sheet
**What goes wrong:** Component treats a 404 (no sheet created yet) as a loading error. Or re-fetches on every panel open because the cache never distinguishes "fetched, no result" from "never fetched."
**Why it happens:** TypeScript `Record<string, CharacterSheet | null>` with `undefined` as the unset sentinel is not obvious.
**How to avoid:** Use `sheetsByUserId[userId] === undefined` as "not yet fetched," `null` as "sheet does not exist (404)," and `CharacterSheet` object as "loaded." The `loadSheet` action always sets a value (null or data) after fetching — it never leaves the key `undefined` after a completed load.
**Warning signs:** Panel shows loading spinner on second open for the same user; or 404 response renders as error state.

### Pitfall 2: Edit state reset not happening on userId change
**What goes wrong:** User opens sheet for Player A (edit mode), closes, opens for Player B — edit state from Player A still shows.
**Why it happens:** `editData` local state persists in component memory if `SheetPanel` is not unmounted/remounted.
**How to avoid:** `AppLayout` renders `<SheetPanel userId={sheetUserId}>` — when `sheetUserId` changes, it's a new render of the same component. Add `useEffect(() => { setMode('view'); setEditData(null) }, [userId])` to reset edit state on userId change.
**Warning signs:** Wrong player's data appearing in edit fields.

### Pitfall 3: [SHEET] button click propagating to dossier open
**What goes wrong:** Clicking `[SHEET]` button in `MemberPanel` opens BOTH the sheet panel and the dossier modal.
**Why it happens:** `MemberPanel` member row has `onClick={() => openDossier(member.userId)}`. The `[SHEET]` button is a child element — its click event bubbles to the row's onClick.
**How to avoid:** `e.stopPropagation()` in the `[SHEET]` button's onClick handler.
**Warning signs:** Both panels appear simultaneously.

### Pitfall 4: Saving empty arrays causing 400 from sheet service
**What goes wrong:** User opens their sheet for the first time (null), enters edit mode which creates an empty `editData`, saves immediately — the service returns 400 because `skills` or `gear` is not an array.
**Why it happens:** The edit form initializes `editData` from the loaded sheet. If sheet is null (no sheet yet), `editData` starts as a partial object or undefined arrays.
**How to avoid:** Initialize `editData` with empty arrays when `sheet` is null:
```typescript
const defaultSheet: CharacterSheet = {
  attributes: { BOD: 1, AGI: 1, REA: 1, STR: 1, WIL: 1, LOG: 1, INT: 1, CHA: 1, EDG: 1, ESS: 6 },
  skills: [],
  gear: [],
}
const handleEditClick = () => {
  setEditData(sheet ?? defaultSheet)
  setMode('edit')
}
```
**Warning signs:** 400 response from save; console shows validation error from service.

### Pitfall 5: Panel z-index below CRT scanlines
**What goes wrong:** Sheet panel appears but CRT scanlines (z-index 9998) render on top, making the panel text difficult to read or invisible.
**Why it happens:** Forgetting to set z-index on the panel. The existing z-index hierarchy requires explicit placement.
**How to avoid:** `SheetPanel` as a fixed-position element must have `z-index: 9999` or higher. Based on existing hierarchy, use `z-index: 10002` (above DossierModal at 10001, glitch-flash at 9999). Add to `sheet.css`.
**Warning signs:** Panel visible but scanlines appear over it; text has scan artifact overlay.

### Pitfall 6: Attribute input allows non-numeric or out-of-range values
**What goes wrong:** User types "abc" into an attribute field, saves — service validates and returns 400 but component doesn't show a useful error.
**Why it happens:** `<input type="number">` in browsers allows clearing the field (NaN value) or entering values outside min/max.
**How to avoid:** Clamp on change: `Math.max(1, Math.min(12, Number(e.target.value) || 1))`. Add local validation before calling `saveSheetAction` — check all attributes are numbers 1-12, skills have valid ratings.
**Warning signs:** NaN appearing in attributes object sent to API.

---

## Code Examples

Verified patterns from direct codebase inspection:

### AppLayout.tsx pattern for adding SheetPanel

```typescript
// Add to AppLayout.tsx imports:
import { SheetPanel } from '@/components/sheet/SheetPanel'
import { useSheetStore } from '@/stores/sheet-store'

// Add to AppLayout component body (alongside existing dossier destructure):
const { isOpen: isSheetOpen, targetUserId: sheetUserId, close: closeSheet } = useSheetStore()

// Add to JSX after the DossierModal conditional (line 101-103 in current AppLayout.tsx):
{isSheetOpen && sheetUserId && (
  <SheetPanel userId={sheetUserId} onClose={closeSheet} />
)}
```

### SR5 Derived Value Formulas (SR5 Core Rulebook, p. 50)

```typescript
// Computed at render time in SheetPanel.tsx — NOT stored in CouchDB
function deriveStats(attrs: SheetAttributes) {
  const { BOD, AGI, REA, STR, WIL, LOG, INT, CHA, EDG, ESS } = attrs
  return {
    composure:        WIL + CHA,
    judgeIntentions:  INT + CHA,
    memory:           LOG + WIL,
    liftCarry:        BOD + STR,
    initiative:       `${REA + INT} + 1d6`,   // display string; dice rolled in Phase 14
    physicalLimit:    Math.floor((STR * 2 + BOD + REA) / 3),
    mentalLimit:      Math.floor((LOG * 2 + INT + WIL) / 3),
    socialLimit:      Math.floor((CHA * 2 + WIL + Math.floor(ESS)) / 3),
    physicalMonitor:  Math.ceil(BOD / 2) + 8,   // SR5 p. 169
    stunMonitor:      Math.ceil(WIL / 2) + 8,   // SR5 p. 169
  }
}
```

### Sheet CSS Panel Positioning (follows voice.css VoicePeerPanel pattern)

```css
/* src/styles/sheet.css */

/* z-index: above DossierModal (10001) */
.sheet-panel {
  position: fixed;
  top: 0;
  right: 0;
  width: 360px;
  height: 100vh;
  background: #0d0d0d;
  border-left: 1px solid rgba(0, 255, 65, 0.3);
  color: #00ff41;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  z-index: 10002;
  overflow-y: auto;
  transform: translateX(100%);
  transition: transform 0.2s ease;
  display: flex;
  flex-direction: column;
}

.sheet-panel--visible {
  transform: translateX(0);
}
```

**Note:** `SheetPanel` renders in-tree (not a portal) and uses CSS transform for slide-in. `DossierModal` uses a portal with a backdrop overlay. The difference: sheet panel is non-blocking (user can still click other UI), modal is blocking. This is intentional — users should be able to reference their sheet while chatting.

### Zustand selector pattern (matches existing stores)

```typescript
// In SheetPanel component — granular selectors avoid unnecessary re-renders
const sheet    = useSheetStore((s) => s.sheetsByUserId[userId])
const isLoading = useSheetStore((s) => s.loadingByUserId[userId] ?? false)
const error    = useSheetStore((s) => s.errorByUserId[userId] ?? null)
const loadFn   = useSheetStore((s) => s.loadSheet)
const saveFn   = useSheetStore((s) => s.saveSheet)
```

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| Global sheet state reloaded on every panel open | Cache by userId in store — load once, reuse | Avoids redundant API calls during a session |
| Sheet as a separate route | Sheet as slide-in panel (no navigation) | Keeps chat visible while reviewing sheet |
| Derived stats stored in API | Derived stats computed at render from raw attrs | Single source of truth; no stale derived values |

**Existing project patterns that apply directly:**
- `DossierModal` view/edit mode toggle with save/cancel — copy this pattern for own-sheet edit
- `MemberPanel` slide-in aside with CSS class toggle — copy this layout approach for SheetPanel
- `dossier-store` open/close/targetUserId — copy this shape for `sheet-store`
- Per-button `useGlitchHover(350)` — required for any terminal-style buttons (Phase 08 decision)

---

## Validation Architecture

The config has `nyquist_validation` absent (treated as enabled). No existing test framework detected for the React frontend — the project uses manual smoke testing. Verification is end-to-end via the running dev environment.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None — manual smoke testing is the established pattern for frontend phases |
| Config file | N/A |
| Quick run command | `./dev-server.sh start` then open `http://localhost:5173` |
| Full suite command | Manual verification checklist against running environment |

### Phase Requirements — Test Map

| Behavior | Test Type | Verification Method |
|----------|-----------|-------------------|
| `[SHEET]` button in MemberPanel opens SheetPanel | smoke | Click [SHEET] next to a member; panel slides in from right |
| Own sheet loads from service (authenticated GET) | smoke | Open own sheet; attributes/skills render with real data |
| Others' sheets load read-only | smoke | Open another user's sheet; no edit button visible |
| 404 (no sheet yet) shows empty state with create prompt | smoke | Open sheet for user with no sheet; shows "No sheet yet" + [CREATE] button |
| Edit own sheet: change attribute, save | smoke | Click [EDIT] on own sheet, change BOD from 3 to 4, [SAVE]; reload panel, verify BOD=4 |
| Edit save sends valid PUT to service | smoke | Browser devtools network tab; confirm PUT `/sheets/:userId` returns 200 |
| Invalid attribute value (e.g. negative) clamped or rejected | smoke | Type -1 in attribute field; verify it clamps to 1 |
| Panel closes on Escape key | smoke | Open panel, press Escape; panel closes |
| Panel closes on [CLOSE] button | smoke | Click header [×] button; panel closes |
| Derived values (limits, monitors) computed correctly | smoke | Check that displayed Physical Limit matches manual SR5 formula calculation |
| Sheet panel does not break chat/forum | smoke | Open sheet panel, send a message in chat; both work simultaneously |

### Wave 0 Gaps

- [ ] `src/stores/sheet-store.ts` — does not exist yet (first deliverable of Phase 12)
- [ ] `src/components/sheet/SheetPanel.tsx` — does not exist yet
- [ ] `src/components/sheet/SheetSection.tsx` — does not exist yet
- [ ] `src/styles/sheet.css` — does not exist yet

*(Primary verification is manual smoke testing against `./dev-server.sh start` + Vite dev server. The sheet service API contract from Phase 11 is already verified via `test.sh`.)*

---

## Open Questions

1. **Skill list edit in MVP**
   - What we know: `skills[]` is an array of `{ name, rating, linked_attr }`. Editing ratings is straightforward. Adding/removing skills requires dynamic row management.
   - What's unclear: Is add/remove skill in scope for Phase 12 (own sheet edit)?
   - Recommendation: For Phase 12, support editing skill ratings only (no add/remove). Adding skills is a "create new row" interaction that adds surface area; defer to Phase 13 or a later enhancement. Phase 12's goal is "editable for own, read-only for others" — basic rating edits satisfy this.

2. **Empty state for new sheet (no sheet yet)**
   - What we know: `fetchSheet` returns `null` for 404. The panel must handle this gracefully.
   - What's unclear: Does "create first sheet" pre-populate with SR5 defaults or start completely blank?
   - Recommendation: Pre-populate attributes with rating 1, empty skills and gear arrays. The user can immediately go into edit mode and set their values. This is less confusing than a blank form.

3. **Panel width on mobile/narrow screens**
   - What we know: The app has no responsive design currently (desktop-only RPG coordination tool).
   - What's unclear: Whether 360px fixed panel width breaks the layout on small screens.
   - Recommendation: Accept potential narrow-screen issues — not a current concern for this group. Use `width: min(360px, 100vw)` as a simple guard without full responsive design.

4. **Gear section edit mode**
   - What we know: `gear[]` is `{ name: string, notes: string }[]`. Editing a list of items requires add/remove row UI.
   - What's unclear: Whether gear edit is in scope for Phase 12.
   - Recommendation: Same as skills — for Phase 12 MVP, display gear read-only even for own sheet. Add gear management in Phase 13 or later. The core Phase 12 goal is attributes + skill ratings.

---

## Sources

### Primary (HIGH confidence)
- Direct source inspection of all relevant files (2026-03-07):
  - `src/lib/sheets/api.ts` — confirmed `CharacterSheet` interface, `fetchSheet`, `saveSheet` signatures
  - `src/stores/dossier-store.ts` — template for `sheet-store` (open/close/targetUserId pattern)
  - `src/components/layout/AppLayout.tsx` — confirmed where `SheetPanel` and `DossierModal` integrate
  - `src/components/chat/MemberPanel.tsx` — confirmed member row structure for [SHEET] button placement
  - `src/components/dossier/DossierModal.tsx` — template for view/edit mode, isSelf check, save/cancel pattern
  - `src/styles/dossier.css` — CSS patterns for terminal-style panel (colors, inputs, buttons)
  - `sheet-service/src/validate.js` — confirmed attributes/skills/gear schema enforced server-side
  - `sheet-service/src/routes/sheets.js` — confirmed 403 for non-owner PUT (GM access deferred to Phase 13)
  - `dev-server.sh` — confirmed sheet service runs on `:8080`, accessible from Vite dev server
- SR5 Core Rulebook derived stat formulas (limits, monitors, initiative) — stable game rules

### Secondary (MEDIUM confidence)
- `.planning/research/ARCHITECTURE.md` — v1.2 architecture planning (March 2026) — SheetPanel placement in AppLayout, store shape, component hierarchy
- `.planning/phases/11-sheet-backend-service/11-RESEARCH.md` — confirmed Phase 11 data contract

### Tertiary
- None — all findings based on direct source inspection

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; all from direct source inspection
- Architecture patterns: HIGH — DossierModal and MemberPanel are the exact templates; source-verified
- SR5 formulas: HIGH — Physical/Mental/Social limits and damage track formulas are stable SR5 core rules
- Pitfalls: HIGH — derived from actual code patterns and phase 08-09 decisions already logged in STATE.md

**Research date:** 2026-03-07
**Valid until:** 2026-04-07 (stable frontend stack; no fast-moving dependencies)

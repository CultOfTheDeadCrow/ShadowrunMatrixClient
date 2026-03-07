# Phase 12: Character Sheet Panel - Context

**Gathered:** 2026-03-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the in-app slide-in panel that displays SR5 character sheets. Own sheet is editable (full attribute/skill/gear management); others' sheets are read-only. Opened from the member panel per-user and from the status bar for own sheet. No backend changes — the sheet service API from Phase 11 is the data layer.

</domain>

<decisions>
## Implementation Decisions

### Panel layout
- Flat scroll — all sections stacked vertically, no tabs or collapsible sections
- Section order: Attributes → Derived Values → Skills → Gear
- Panel header (left-to-right): Matrix avatar thumbnail + display name + userId on second line + [EDIT] button + [×] close
- In edit mode, header changes to: avatar + display name + userId + [SAVE][CANCEL][×]
- Per-button `useGlitchHover(350)` on all interactive buttons (established Phase 08 decision)

### Attributes display
- 3-across grid: `BOD  AGI  REA` / `STR  WIL  LOG` / `INT  CHA  EDG` / `ESS  MAG` (MAG/RES shown only if present)
- In edit mode: each attribute becomes a number input, clamped 1–12 (ESS: 0–6 for cyberware)

### Skill edit scope
- Full add/remove/edit in own-sheet edit mode
- Inline add row: `[─────────] [1] [BOD ▼] [+]` — text name input, number rating, dropdown of SR5 attributes
- Linked attr dropdown values: BOD / AGI / REA / STR / WIL / LOG / INT / CHA / EDG / ESS (static list)
- Each existing skill row shows `[−]` remove button in edit mode
- Existing skill rows: name text input, rating number input, linked_attr dropdown

### Gear edit scope
- Full add/remove/edit in own-sheet edit mode
- Gear rows: name text input + notes text input + [−] remove button
- [+ ADD GEAR] appends inline blank row

### Save behavior
- Single [SAVE] for whole sheet — all changes held in local state, one PUT on confirm
- [CANCEL] resets local state to last saved/loaded sheet
- No auto-save per field

### Empty sheet state (own)
- Pre-populate with SR5 minimum defaults: all attributes = 1, ESS = 6.0, empty skills array, empty gear array
- Show [EDIT] button immediately — runner goes straight into edit to customize
- No "create sheet" intermediary screen

### Empty sheet state (others)
- Show "NO SHEET ON FILE." in terminal-style text
- Just the [×] close button; no actions available

### Own sheet access
- Primary: [SHEET] button per member row in MemberPanel (with `e.stopPropagation()` to avoid also triggering dossier open)
- Fallback: [SHEET] button in StatusBar next to existing [DOSSIER] button — opens own sheet regardless of active room

### Claude's Discretion
- Exact CSS for attribute grid cell sizing and spacing
- Derived values layout (can group as Limits / Composure+Social / Monitors / Initiative)
- Error state styling for failed saves (inline in header or below it)
- Avatar thumbnail size in header (suggest 40×40px to match dossier)
- Width guard: `width: min(360px, 100vw)` for narrow screens

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/stores/dossier-store.ts`: Template for `sheet-store` — open/close/targetUserId pattern (13 lines)
- `src/components/dossier/DossierModal.tsx`: Template for view/edit mode, isSelf check, save/cancel/error cycle
- `src/components/chat/MemberPanel.tsx`: Integration point for [SHEET] button per member row
- `src/components/layout/StatusBar.tsx`: Integration point for own-sheet [SHEET] button (next to [DOSSIER])
- `src/components/layout/AppLayout.tsx`: Where `<SheetPanel>` conditionally renders (line ~101, after DossierModal)
- `useGlitchHover(350)`: Required per-button hook for all terminal-style buttons
- `useAuthenticatedBlobUrl` / `mxcToHttp`: Already built in Phase 07 — use for avatar display in sheet header
- `src/lib/sheets/api.ts`: `fetchSheet`, `saveSheet`, `CharacterSheet` interface — Phase 11 deliverable, ready to call
- `getUserColor` from `src/lib/utils/`: Fallback for users with no avatar (initials display)

### Established Patterns
- Zustand store shape: `isOpen`, `targetUserId`, `open(userId)`, `close()` — mirrors dossier-store
- View/edit toggle: local `mode` state + `editData` useState initialized on edit entry — do NOT put edit state in Zustand
- CSS slide-in: `.sheet-panel--visible` class toggle with `transform: translateX(0)` transition
- `undefined` = not yet fetched, `null` = fetched + 404, `CharacterSheet` = loaded data
- Per-button `useGlitchHover(350)`: separate instances per button to avoid combined-textContent glitch artifact
- z-index: 10002 (above DossierModal at 10001)

### Integration Points
- `AppLayout.tsx`: Add `useSheetStore` destructure + conditional `<SheetPanel>` render
- `MemberPanel.tsx`: Add `[SHEET]` button per member row with `e.stopPropagation()`
- `StatusBar.tsx`: Add `[SHEET]` button that calls `useSheetStore().open(localUserId)`
- `src/styles/sheet.css`: New CSS file, imported in `SheetPanel.tsx` (component-local, like `dossier.css`)

</code_context>

<specifics>
## Specific Ideas

- Header mockup confirmed by user: avatar (40px) | display name | [EDIT][×] on right; userId on second line below name
- Attributes exactly 3-across per row as visual grid
- Skill add row: inline expand at bottom of skills list (not a modal or separate form)
- Status bar layout: `Ghost_v2  [DOSSIER]  [SHEET]` — [SHEET] next to existing [DOSSIER]

</specifics>

<deferred>
## Deferred Ideas

- None — discussion stayed within phase scope

</deferred>

---

*Phase: 12-sheet-panel*
*Context gathered: 2026-03-07*

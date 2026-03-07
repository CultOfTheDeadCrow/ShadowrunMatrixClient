# Phase 14: Dice Roll System - Context

**Gathered:** 2026-03-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Add a dice roll dialog triggered from the character sheet. Clicking a skill row in SheetPanel view mode opens a pool builder pre-filled with that skill's pool (skill rating + linked attribute). Runner adjusts a +N/−N modifier, sees the applicable SR5 limit, hits [ROLL], and a compact result line posts to the currently active room as a normal Matrix chat message.

No new backend. No SR6. No per-character edition config.

</domain>

<decisions>
## Implementation Decisions

### Roll trigger
- Click a skill row in SheetPanel view mode opens the dice dialog
- Dialog is pre-filled: skill name, linked attribute, base pool = `skill.rating + attributes[linked_attr]`, auto-calculated
- Works on any viewed sheet — own or another runner's — roll is posted under the clicker's display name
- Only available in view mode (not during edit mode)

### Pool builder scope
- Simple single +N/−N modifier spinner — no named modifier rows
- Dialog layout: skill name + linked attr → base pool → modifier field → total dice (dynamic)
- Applicable SR5 limit shown read-only below total (physical / mental / social — from `deriveStats()`)
- [CANCEL] and [ROLL] buttons at the bottom
- SR5 only — no edition toggle, no SR6 implementation

### SR5 dice math
- Pool = base pool + modifier (floored at 1 die minimum)
- Hit = die showing 5 or 6
- Glitch = more than half the pool dice show 1s (e.g., 4+ ones in a 7-die pool)
- Critical glitch = glitch AND zero hits
- Limit cap: hits capped at the applicable SR5 limit (physical/mental/social)

### Limit type inference from linked attribute
- Physical limit applies to: BOD, AGI, REA, STR
- Mental limit applies to: LOG, INT, WIL
- Social limit applies to: CHA
- EDG / ESS: no limit cap (or use the highest available limit — Claude's discretion)

### Chat result format
- Compact one-liner posted as a normal `m.room.message` event:
  `Ghost_v2 » Pistols (AGI): 9 dice → 4 hits [no glitch] Limit 5`
- Critical glitch gets distinct marker: `[CRITICAL GLITCH]` instead of `[no glitch]`
- Regular glitch: `[GLITCH — 2 hits]` (hits still shown; glitch is a side effect)
- Zero hits, no glitch: `[0 hits]`
- Posted to whatever room is currently active (text, voice, or forum room — any type accepted)
- If no active room: [ROLL] button disabled, label changes to `[NO ACTIVE CHANNEL]`

### Claude's Discretion
- Exact CSS styling for the dice dialog modal
- Whether EDG/ESS-linked skills get a limit cap or not
- Limit type label shown in dialog (e.g., "Phys 5" vs "Physical Limit: 5")
- Whether dialog is a portal (ReactDOM.createPortal) or inline — portal preferred for z-index consistency
- Minimum pool guard (if modifier reduces pool below 1, roll 2 dice take worst — standard SR5 rule for negative pools — or just floor at 1)

</decisions>

<specifics>
## Specific Ideas

- User confirmed one-liner format: `Ghost_v2 » Pistols (AGI): 9 dice → 4 hits [no glitch] Limit 5`
- Voice room is a valid posting target — post to active room regardless of room type
- SR6 explicitly deferred — "we only do v5 for now"

</specifics>

<code_context>
## Existing Code Insights

### Reusable Assets
- `SheetPanel.tsx` `deriveStats(attrs)`: Already computes `physicalLimit`, `mentalLimit`, `socialLimit` — import and reuse directly in dice logic
- `SR5_LINKED_ATTRS` constant in `SheetPanel.tsx`: Canonical attribute list for the linked attr dropdown
- `src/stores/room-store.ts`: Has `activeRoomId` — read via `useRoomStore` to know where to post
- `getMatrixClient()`: Use `client.sendMessage(roomId, { msgtype: 'm.text', body: resultLine })` to post roll result
- `useGlitchHover(350)`: Apply to [ROLL] and [CANCEL] buttons — separate instances required
- `useAuthStore`: `userId` for the posting user; `getMatrixClient().getUser(userId)?.displayName` for display name in result line
- DossierModal portal pattern: `ReactDOM.createPortal(<dialog />, document.body)` at z-index 10003

### Established Patterns
- Modal portal: `ReactDOM.createPortal` to `document.body` — matches Lightbox (10000) and DossierModal (10001) pattern; dice dialog at z-index 10003
- Local state for transient dialogs — dice dialog is ephemeral, no Zustand store needed
- Per-button `useGlitchHover(350)`: separate hook instances for [ROLL] and [CANCEL]
- Escape key handler on modal open: `document.addEventListener('keydown', h)` with cleanup
- CSS backdrop: `position: fixed; inset: 0; background: rgba(0,0,0,0.7)` — same as DossierModal

### Integration Points
- `SheetPanel.tsx`: Add `onClick` to each skill row `div` in view mode; pass skill + attrs to dice dialog
- New `src/components/dice/DiceRollDialog.tsx`: Modal portal with pool builder + [ROLL]
- New `src/lib/dice/sr5.ts`: Pure functions — `rollPool(n)`, `countHits(dice)`, `isGlitch(dice, pool)`, `isCritGlitch(hits, glitch)`, `applyLimit(hits, limit)`
- New `src/styles/dice.css`: Dialog styling, imported in `DiceRollDialog.tsx` (component-local)
- `src/stores/room-store.ts`: Read `activeRoomId` — no changes needed to store itself

</code_context>

<deferred>
## Deferred Ideas

- SR6 edition — explicitly out of scope; implement later if group switches rulesets
- Per-character edition preference — not needed while SR5-only
- Dice sound effect — sound stubs already exist from Phase 6; wire up later
- Roll history log — could show last N rolls; new capability, separate phase

</deferred>

---

*Phase: 14-dice-roll-system*
*Context gathered: 2026-03-07*

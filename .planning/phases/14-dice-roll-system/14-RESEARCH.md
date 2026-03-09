# Phase 14: Dice Roll System - Research

**Researched:** 2026-03-07
**Domain:** SR5 dice math + React modal integration + Matrix message posting
**Confidence:** HIGH (all findings verified against live codebase)

---

## Summary

Phase 14 adds a dice roll dialog triggered by clicking skill rows in SheetPanel view mode. The implementation is entirely frontend — pure TypeScript dice math, a React portal modal, and a single `client.sendEvent()` call to post results. No new backend, no new stores, no SDK beyond what already runs.

The existing codebase provides every building block needed: `deriveStats()` for limits, `sendTextMessage()` / `client.sendEvent()` for posting, `useGlitchHover()` for button effects, and the DossierModal portal pattern (ReactDOM.createPortal) for modal structure. The largest non-trivial work is the SR5 math library — especially glitch detection edge cases — and the SheetPanel wiring (adding clickable skill rows in view mode without coupling sheet editing logic to dice logic).

**Primary recommendation:** Build `src/lib/dice/sr5.ts` as pure functions first (easily reasoned about and later testable), then build `DiceRollDialog.tsx` as a self-contained portal modal that receives skill + attrs as props, and finally add an `onClick` callback prop to SheetPanel skill rows. No Zustand store needed for the dialog — it is ephemeral local state.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Roll trigger:**
- Click a skill row in SheetPanel view mode opens the dice dialog
- Dialog is pre-filled: skill name, linked attribute, base pool = `skill.rating + attributes[linked_attr]`, auto-calculated
- Works on any viewed sheet — own or another runner's — roll is posted under the clicker's display name
- Only available in view mode (not during edit mode)

**Pool builder scope:**
- Simple single +N/−N modifier spinner — no named modifier rows
- Dialog layout: skill name + linked attr → base pool → modifier field → total dice (dynamic)
- Applicable SR5 limit shown read-only below total (physical / mental / social — from `deriveStats()`)
- [CANCEL] and [ROLL] buttons at the bottom
- SR5 only — no edition toggle, no SR6 implementation

**SR5 dice math:**
- Pool = base pool + modifier (floored at 1 die minimum)
- Hit = die showing 5 or 6
- Glitch = more than half the pool dice show 1s (e.g., 4+ ones in a 7-die pool)
- Critical glitch = glitch AND zero hits
- Limit cap: hits capped at the applicable SR5 limit (physical/mental/social)

**Limit type inference from linked attribute:**
- Physical limit: BOD, AGI, REA, STR
- Mental limit: LOG, INT, WIL
- Social limit: CHA
- EDG / ESS: no limit cap (or use highest available limit — Claude's discretion)

**Chat result format:**
- `Ghost_v2 » Pistols (AGI): 9 dice → 4 hits [no glitch] Limit 5`
- Critical glitch: `[CRITICAL GLITCH]` instead of `[no glitch]`
- Regular glitch: `[GLITCH — 2 hits]`
- Zero hits, no glitch: `[0 hits]`
- Posted to whatever room is currently active (any room type accepted)
- If no active room: [ROLL] button disabled, label `[NO ACTIVE CHANNEL]`

### Claude's Discretion
- Exact CSS styling for the dice dialog modal
- Whether EDG/ESS-linked skills get a limit cap or not
- Limit type label shown in dialog (e.g., "Phys 5" vs "Physical Limit: 5")
- Whether dialog is a portal (ReactDOM.createPortal) or inline — portal preferred for z-index consistency
- Minimum pool guard (if modifier reduces pool below 1, roll 2 dice take worst — standard SR5 rule for negative pools — or just floor at 1)

### Deferred Ideas (OUT OF SCOPE)
- SR6 edition
- Per-character edition preference
- Dice sound effects (stubs exist from Phase 6, wire up later)
- Roll history log
</user_constraints>

---

## Standard Stack

### Core (all already installed — no new dependencies)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 18.x | Portal modal, local state | Already in project |
| ReactDOM | 18.x | `createPortal` for z-index isolation | Already in project — used by DossierModal |
| TypeScript | 5.x | Pure dice math library, strict types | Already in project |
| matrix-js-sdk | installed | `client.sendEvent()` to post roll result | Already in project |
| Zustand | 4.x | `useRoomStore` for `activeRoomId`, `useAuthStore` for `userId` | Already in project — read-only, no new store |

### No new packages required
This phase has zero new npm dependencies. All runtime and tooling needs are satisfied by the existing stack.

---

## Architecture Patterns

### Recommended File Structure (new files only)
```
src/
├── lib/
│   └── dice/
│       └── sr5.ts              # Pure functions — rollPool, countHits, isGlitch, etc.
├── components/
│   └── dice/
│       └── DiceRollDialog.tsx  # Portal modal with pool builder + [ROLL]
└── styles/
    └── dice.css                # Dialog styling, imported component-local in DiceRollDialog.tsx
```

**Modified files:**
- `src/components/sheet/SheetPanel.tsx` — add `onClick` to skill rows in view mode; open dialog via local state

### Pattern 1: Pure Dice Math Library (sr5.ts)
**What:** All SR5 dice logic as exported pure functions with no React or DOM dependencies.
**When to use:** Any roll calculation — test isolation, future reuse.
**Key insight:** Pure functions are trivially unit-testable in isolation without a DOM.

```typescript
// src/lib/dice/sr5.ts

/** Roll n six-sided dice. Returns array of die values (1–6). */
export function rollPool(n: number): number[] {
  return Array.from({ length: n }, () => Math.floor(Math.random() * 6) + 1)
}

/** Count hits: dice showing 5 or 6. */
export function countHits(dice: number[]): number {
  return dice.filter((d) => d >= 5).length
}

/** Glitch: more than half the pool shows 1s.
 *  "More than half" = strictly greater than pool/2.
 *  Example: 4-die pool → glitch at 3+ ones (not 2+).
 */
export function isGlitch(dice: number[], pool: number): boolean {
  const ones = dice.filter((d) => d === 1).length
  return ones > Math.floor(pool / 2)
}

/** Critical glitch: glitch AND zero hits. */
export function isCritGlitch(hits: number, glitch: boolean): boolean {
  return glitch && hits === 0
}

/** Apply limit: cap hits at limit value. If limit is null (no cap), return hits as-is. */
export function applyLimit(hits: number, limit: number | null): number {
  if (limit === null) return hits
  return Math.min(hits, limit)
}

export type LimitType = 'physical' | 'mental' | 'social' | null

/** Map linked attribute to limit type. Returns null for EDG, ESS (no applicable limit). */
export function limitTypeForAttr(linkedAttr: string): LimitType {
  const physical = ['BOD', 'AGI', 'REA', 'STR']
  const mental   = ['LOG', 'INT', 'WIL']
  const social   = ['CHA']
  if (physical.includes(linkedAttr)) return 'physical'
  if (mental.includes(linkedAttr))   return 'mental'
  if (social.includes(linkedAttr))   return 'social'
  return null  // EDG, ESS, MAG, RES — no limit cap
}
```

### Pattern 2: Dialog as Local State in SheetPanel (no Zustand store)
**What:** DiceRollDialog is opened via `useState` in SheetPanel, not a global store.
**When to use:** Ephemeral transient dialogs that don't need to persist or be opened from elsewhere.
**Established precedent:** CONTEXT.md explicitly notes "local state for transient dialogs — no Zustand store needed."

```typescript
// Inside SheetPanel.tsx — add at top of component:
const [diceSkill, setDiceSkill] = useState<SheetSkill | null>(null)

// In view-mode skill row div:
<div
  key={idx}
  className="sheet-skill-row sheet-skill-row--clickable"
  onClick={() => mode === 'view' ? setDiceSkill(skill) : undefined}
>
  ...
</div>

// Portal rendered after sheet-body:
{diceSkill && activeAttrs && (
  <DiceRollDialog
    skill={diceSkill}
    attrs={activeAttrs}
    onClose={() => setDiceSkill(null)}
  />
)}
```

**Why callback prop over store:** The dice dialog only needs to know the skill + attrs passed at open time. No other component needs to observe its open state. Local state is simpler.

### Pattern 3: Portal Modal (DiceRollDialog.tsx)
**What:** `ReactDOM.createPortal(modal, document.body)` at z-index 10003, matching the DossierModal pattern exactly.
**When to use:** Any dialog that must render above SheetPanel (z-index 10002).

```typescript
// src/components/dice/DiceRollDialog.tsx — structural skeleton

import ReactDOM from 'react-dom'
import { useState, useEffect } from 'react'
import { useRoomStore } from '@/stores/room-store'
import { useAuthStore } from '@/stores/auth-store'
import { getMatrixClient } from '@/lib/matrix/client'
import { useGlitchHover } from '@/hooks/useGlitchHover'
import { deriveStats } from '@/components/sheet/SheetPanel'  // or re-derive inline
import {
  rollPool, countHits, isGlitch, isCritGlitch,
  applyLimit, limitTypeForAttr,
} from '@/lib/dice/sr5'
import type { SheetSkill, SheetAttributes } from '@/lib/sheets/api'
import '@/styles/dice.css'

interface DiceRollDialogProps {
  skill: SheetSkill
  attrs: SheetAttributes
  onClose: () => void
}

export function DiceRollDialog({ skill, attrs, onClose }: DiceRollDialogProps) {
  const [modifier, setModifier] = useState(0)
  const [rolling, setRolling] = useState(false)
  const activeRoomId = useRoomStore((s) => s.activeRoomId)
  const userId = useAuthStore((s) => s.userId)

  const glitchRoll   = useGlitchHover(350)
  const glitchCancel = useGlitchHover(350)

  // Escape key handler
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [onClose])

  const basePool   = skill.rating + (attrs[skill.linked_attr as keyof SheetAttributes] ?? 0)
  const totalPool  = Math.max(1, basePool + modifier)
  const derived    = deriveStats(attrs)
  const limitType  = limitTypeForAttr(skill.linked_attr)
  const limitValue = limitType === 'physical' ? derived.physicalLimit
                   : limitType === 'mental'   ? derived.mentalLimit
                   : limitType === 'social'   ? derived.socialLimit
                   : null

  async function handleRoll() {
    if (!activeRoomId || !userId) return
    setRolling(true)
    try {
      const dice        = rollPool(totalPool)
      const rawHits     = countHits(dice)
      const glitch      = isGlitch(dice, totalPool)
      const critGlitch  = isCritGlitch(rawHits, glitch)
      const hits        = applyLimit(rawHits, limitValue)

      const client      = getMatrixClient()
      const displayName = client?.getUser(userId)?.displayName ?? userId

      const glitchLabel = critGlitch  ? '[CRITICAL GLITCH]'
                        : glitch      ? `[GLITCH — ${hits} hits]`
                        : hits === 0  ? '[0 hits]'
                        :               `[no glitch]`

      const limitStr    = limitValue !== null ? ` Limit ${limitValue}` : ''
      const hitsStr     = critGlitch ? '' : ` ${hits} hits `
      const body        = `${displayName} » ${skill.name} (${skill.linked_attr}): ${totalPool} dice → ${hitsStr}${glitchLabel}${limitStr}`

      await client?.sendEvent(activeRoomId, 'm.room.message', {
        msgtype: 'm.text',
        body,
      })
      onClose()
    } finally {
      setRolling(false)
    }
  }

  const modal = (
    <div className="dice-overlay" onClick={onClose}>
      <div className="dice-panel" onClick={(e) => e.stopPropagation()}>
        {/* ... pool builder UI ... */}
      </div>
    </div>
  )

  return ReactDOM.createPortal(modal, document.body)
}
```

### Pattern 4: Posting to Matrix Room
**What:** `client.sendEvent(roomId, 'm.room.message', { msgtype: 'm.text', body })` — identical to `sendTextMessage()` in messaging.ts.
**Verified:** `src/lib/matrix/messaging.ts` line 21 uses this exact call. The dice dialog can call `client.sendEvent()` directly (no need to go through message-store since roll results are not optimistically tracked or re-sendable).
**Source:** Verified in live codebase — HIGH confidence.

```typescript
// Direct call — no store needed for fire-and-forget roll result
await client.sendEvent(activeRoomId, 'm.room.message', {
  msgtype: 'm.text',
  body: resultLine,
})
```

### Pattern 5: Display Name Resolution
**What:** Get the posting user's display name for the result line prefix.
**Verified:** DossierModal uses `client?.getUser(userId)?.displayName` for own user (line 48, DossierModal.tsx). SheetPanel uses same pattern (line 84).

```typescript
const displayName = client?.getUser(userId)?.displayName ?? userId
```

**Note:** `getUser()` only works for own userId if the client has received the user's presence data. Fallback to raw userId is correct.

### Anti-Patterns to Avoid
- **Calling `sendTextMessage()` from message-store for roll results:** The store adds optimistic display and dedup logic. Roll results should bypass this — use `client.sendEvent()` directly.
- **Creating a Zustand store for dice dialog state:** Local `useState` in SheetPanel is correct. The dice dialog is ephemeral and only SheetPanel needs to know about it.
- **Applying a single `useGlitchHover()` instance to both buttons:** Each button must get its own hook instance. Combined textContent from two buttons causes the glitch artifact (established in Phase 08-03 and 10).
- **Deriving limit inside sr5.ts:** `deriveStats()` already exists in SheetPanel.tsx and computes all three limits. Import and call it in DiceRollDialog rather than rewriting limit formulas.
- **Exporting `deriveStats` from SheetPanel.tsx:** SheetPanel is a component file. Extract `deriveStats` to a shared location (e.g., `src/lib/dice/sr5.ts` or `src/lib/sheets/derived.ts`) if it needs to be imported by DiceRollDialog. Alternatively, re-derive inline in DiceRollDialog using the attrs prop.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Portal z-index management | Custom modal container | `ReactDOM.createPortal(modal, document.body)` | Established pattern — DossierModal, Lightbox both use it |
| Limit computation | Duplicate limit formula | `deriveStats(attrs)` from SheetPanel | Already implemented, handles all three limits |
| Display name lookup | Matrix API call | `client.getUser(userId)?.displayName` | Synchronous, uses in-memory SDK state |
| Message posting | Custom fetch | `client.sendEvent()` | Already used everywhere for m.room.message |
| Glitch button effects | Custom CSS class toggling | `useGlitchHover(350)` | Established hook — separate instances per button |
| Escape key handling | Custom event system | `document.addEventListener('keydown', h)` with cleanup useEffect | Exact pattern used in SheetPanel and DossierModal |

**Key insight:** Everything needed already exists in the codebase. This phase assembles existing patterns, not new infrastructure.

---

## Common Pitfalls

### Pitfall 1: deriveStats is not exported from SheetPanel.tsx
**What goes wrong:** DiceRollDialog needs limit values but `deriveStats` is a module-level function not exported from the component file.
**Why it happens:** SheetPanel.tsx defines `deriveStats` as a private helper. Importing a private function from a component file is an anti-pattern.
**How to avoid:** Two valid options:
  1. Re-derive limits inline in DiceRollDialog using the same formula (copy the three lines).
  2. Move `deriveStats` to `src/lib/dice/sr5.ts` or `src/lib/sheets/derived.ts` and export from there, then update SheetPanel's import.
**Recommendation:** Option 2 — move `deriveStats` into sr5.ts (it is pure math with no React). Add a `DerivedStats` return type.

### Pitfall 2: Glitch threshold is "more than half" not "half or more"
**What goes wrong:** Off-by-one in glitch detection. With a 4-die pool, glitch triggers at 3+ ones (not 2+). With a 6-die pool, glitch triggers at 4+ ones (not 3+).
**Why it happens:** SR5 rulebook says "more than half" — `ones > pool / 2` not `ones >= pool / 2`.
**How to avoid:** Use strict greater-than: `ones > Math.floor(pool / 2)`. For odd pools (e.g. 7 dice), floor(7/2) = 3, so glitch at 4+ ones.
**Verify:** 7-die pool: Math.floor(7/2) = 3, glitch when ones > 3 (i.e., 4 or more ones). Matches SR5 core rulebook.

### Pitfall 3: Limit cap applied before glitch check
**What goes wrong:** Applying the limit to hits BEFORE checking for glitch causes `isCritGlitch` to see 0 hits when there were actually some hits (capped away by limit), producing false critical glitches.
**Why it happens:** If a runner gets 1 hit capped to 0 by a limit of 0, they would incorrectly appear to have a crit glitch.
**How to avoid:** Check glitch on raw hits BEFORE applying limit. The result line shows limit-capped hits.
**Order:** `rawHits = countHits(dice)` → `glitch = isGlitch(dice, pool)` → `critGlitch = isCritGlitch(rawHits, glitch)` → `hits = applyLimit(rawHits, limitValue)`.

### Pitfall 4: Limit = 0 edge case
**What goes wrong:** A limit of 0 (e.g., badly damaged character) caps all hits to 0, making every roll appear as "0 hits" even with a glitch.
**How to avoid:** This is correct SR5 behavior — limit 0 means 0 hits regardless. The glitch/crit-glitch check still runs on raw hits. The result string correctly shows the limit.

### Pitfall 5: Pool floor = 1 vs SR5 edge case dice pool rule
**What goes wrong:** SR5 has a "negative dice pool" rule: if pool drops below 1 (modifier makes it negative), roll 2 dice and take the worst result (lower of the two). The simpler "floor at 1" rule is an approximation.
**Why it matters:** CONTEXT.md marks this as Claude's Discretion. Both approaches are reasonable.
**Recommendation:** Floor at 1 (simpler, less confusion). The SR5 negative dice pool rule is an advanced edge case the group is unlikely to hit with a simple +N modifier UI.

### Pitfall 6: Message timeline listener picks up own roll result
**What goes wrong:** `useRoomTimeline` in ChatView already filters own `m.text` messages with the sender filter to avoid dedup. BUT the filter only applies to text messages sent via `sendMessage()` store (which sets optimistic state). A direct `client.sendEvent()` for roll results does NOT go through the store and has NO optimistic state — so the timeline listener WILL process it normally and display it.
**Why it happens:** Roll results are sent via direct `client.sendEvent()` bypass, not `sendMessage()`. There is no optimistic entry to dedup against.
**How to avoid:** This is actually correct behavior — roll results SHOULD appear in chat like any other message. No special handling needed. Confirm the CONTEXT.md intent: "posted to whatever room is currently active as a normal Matrix chat message" — yes, normal message display is the goal.

### Pitfall 7: Clicking skill rows in edit mode
**What goes wrong:** If `onClick` is added to skill row divs unconditionally, clicking them in edit mode (which shows inputs inside the same div) would open the dice dialog while editing.
**How to avoid:** Gate the onClick: only attach it when `mode === 'view'`. In edit mode, the row div has inputs inside it — clicks on inputs should not open the dialog.

```typescript
onClick={mode === 'view' ? () => setDiceSkill(skill) : undefined}
```

---

## Code Examples

### SR5 Glitch Detection (verified SR5 rules)
```typescript
// Source: SR5 Core Rulebook + verified against CONTEXT.md decisions
// Pool = 7 dice showing [1, 1, 1, 1, 3, 5, 6]
// ones = 4, hits = 2
// isGlitch: 4 > floor(7/2)=3 → true
// isCritGlitch: hits(2) > 0 → false (regular glitch, not crit)
const dice = [1, 1, 1, 1, 3, 5, 6]
const pool = 7
const hits = countHits(dice)  // 2
const glitch = isGlitch(dice, pool)  // true (4 ones > 3)
const critGlitch = isCritGlitch(hits, glitch)  // false (hits > 0)
// Result: "[GLITCH — 2 hits] Limit 5"
```

### Result Line Construction
```typescript
// Source: CONTEXT.md confirmed format
// Ghost_v2 » Pistols (AGI): 9 dice → 4 hits [no glitch] Limit 5

const glitchLabel = critGlitch ? '[CRITICAL GLITCH]'
                  : glitch     ? `[GLITCH — ${hits} hits]`
                  : hits === 0 ? '[0 hits]'
                  :              `[no glitch]`

const hitsStr  = critGlitch ? '' : `${hits} hits `
const limitStr = limitValue !== null ? ` Limit ${limitValue}` : ''

const body = `${displayName} » ${skill.name} (${skill.linked_attr}): ${totalPool} dice → ${hitsStr}${glitchLabel}${limitStr}`
```

**Note on crit glitch format:** CONTEXT.md says `[CRITICAL GLITCH]` replaces `[no glitch]`. Hits are 0 on a crit glitch (or would be capped, irrelevant). The format omits the hits number entirely for crit glitch — cleanest read.

### Limit Type Inference
```typescript
// Source: CONTEXT.md Locked Decisions — limit type table
// Physical: BOD, AGI, REA, STR
// Mental:   LOG, INT, WIL
// Social:   CHA
// No limit: EDG, ESS (and MAG, RES if present)

export function limitTypeForAttr(linkedAttr: string): 'physical' | 'mental' | 'social' | null {
  if (['BOD', 'AGI', 'REA', 'STR'].includes(linkedAttr)) return 'physical'
  if (['LOG', 'INT', 'WIL'].includes(linkedAttr))        return 'mental'
  if (linkedAttr === 'CHA')                              return 'social'
  return null  // EDG, ESS, MAG, RES — no cap
}
```

**Claude's Discretion resolution — EDG/ESS:** Return `null` (no limit cap). Edge and Essence are special attributes; edge actions in SR5 have their own rules, and essence has no applicable limit. Returning `null` and skipping the "Limit X" suffix is cleaner than picking an arbitrary limit.

### sendEvent Call (verified from messaging.ts)
```typescript
// Source: src/lib/matrix/messaging.ts line 21 — exact same pattern
await client.sendEvent(activeRoomId, 'm.room.message', {
  msgtype: 'm.text',
  body: resultLine,
})
```

### Escape Key Pattern (verified from SheetPanel.tsx + DossierModal.tsx)
```typescript
// Source: src/components/sheet/SheetPanel.tsx lines 102–106
useEffect(() => {
  const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
  document.addEventListener('keydown', h)
  return () => document.removeEventListener('keydown', h)
}, [onClose])
```

### Per-Button useGlitchHover (verified from Phase 08-03 decision)
```typescript
// Source: src/components/dossier/DossierModal.tsx lines 34–36
// CRITICAL: separate hook instances — combined textContent causes glitch artifact
const glitchRoll   = useGlitchHover(350)
const glitchCancel = useGlitchHover(350)

// Usage:
<button {...glitchRoll}>[ROLL]</button>
<button {...glitchCancel}>[CANCEL]</button>
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| React Context for modals | Zustand store (dossier-store, sheet-store) | Phase 09 | Less boilerplate, no prop drilling for open/close |
| Inline modal render | ReactDOM.createPortal to document.body | Phase 07 (Lightbox) | Z-index isolation — renders above all fixed elements |
| `sendMessage()` via store | Direct `client.sendEvent()` for non-interactive posts | Phase 07 (media) | Store dedup/optimistic logic bypassed for fire-and-forget events |

**No deprecated patterns apply to this phase.** All patterns are current as of Phase 13.

---

## Open Questions

1. **`deriveStats` export location**
   - What we know: `deriveStats` is currently private to SheetPanel.tsx (not exported)
   - What's unclear: Whether the planner should move it to sr5.ts or duplicate the formula in DiceRollDialog
   - Recommendation: Move to `src/lib/dice/sr5.ts` and import in both SheetPanel.tsx and DiceRollDialog.tsx. It is pure math with no React dependency. Add `DerivedStats` return type interface.

2. **Critical glitch result string when hits > 0 before limit cap**
   - What we know: `isCritGlitch` is checked on RAW hits before limit. So if raw hits = 1, limit = 0, raw hits are 1 → NOT a crit glitch. Displayed hits = 0 (limited). This is correct SR5 behavior.
   - What's unclear: Should the result show "0 hits" or show the pre-cap hits for transparency?
   - Recommendation: Show limit-capped hits. The limit is applied; what matters to the fiction is what succeeds.

3. **Modifier input — number input vs +/− buttons**
   - What we know: CONTEXT.md says "simple single +N/−N modifier spinner"
   - What's unclear: "Spinner" implies `<input type="number">` with up/down arrows vs custom +/− increment buttons
   - Recommendation: `<input type="number">` with `min` not enforced (allow negative), styled to project conventions. Include +/− buttons as increments for UX.

---

## Validation Architecture

No test runner is currently installed (confirmed: no pytest.ini, jest.config.*, vitest.config.*, or test/ directory). The approach below documents how to add unit tests for the dice math when one is installed.

### Test Framework (if added)
| Property | Value |
|----------|-------|
| Recommended framework | Vitest (same ecosystem as Vite — zero extra config for TS aliases) |
| Install | `npm install -D vitest` |
| Config file | `vitest.config.ts` or piggyback on `vite.config.ts` (`test: { ... }`) |
| Quick run | `npx vitest run src/lib/dice/` |
| Full suite | `npx vitest run` |

### Phase Requirements → Test Map

The SR5 dice math in `sr5.ts` is pure — no DOM, no React, no network. Every function is a trivially testable unit.

| Behavior | Test Type | Test Description |
|----------|-----------|-----------------|
| `rollPool(n)` returns n dice, all 1–6 | unit | Roll 1000 times, assert all values in [1,6] and length === n |
| `countHits([5,6,4,1])` = 2 | unit | Fixed input, assert output |
| `isGlitch` threshold — pool=4, ones=2 (no glitch) | unit | `isGlitch([1,1,3,5], 4)` → false (2 is not > 2) |
| `isGlitch` threshold — pool=4, ones=3 (glitch) | unit | `isGlitch([1,1,1,5], 4)` → true (3 > 2) |
| `isGlitch` threshold — pool=7, ones=4 (glitch) | unit | `isGlitch([1,1,1,1,3,5,6], 7)` → true (4 > 3) |
| `isGlitch` threshold — pool=7, ones=3 (no glitch) | unit | `isGlitch([1,1,1,3,5,5,6], 7)` → false (3 is not > 3) |
| `isCritGlitch(0, true)` = true | unit | Fixed inputs |
| `isCritGlitch(1, true)` = false (glitch not crit) | unit | Fixed inputs |
| `applyLimit(4, 3)` = 3 (capped) | unit | Fixed inputs |
| `applyLimit(4, null)` = 4 (no cap) | unit | Fixed inputs |
| `limitTypeForAttr('AGI')` = 'physical' | unit | All 10 attrs checked |
| `limitTypeForAttr('EDG')` = null | unit | Edge case — no limit |
| `limitTypeForAttr('MAG')` = null | unit | Optional attr — no limit |
| Pool floor: `Math.max(1, base + modifier)` >= 1 | unit | modifier = -99, assert pool >= 1 |

### Wave 0 Gaps (if test runner were added)
- [ ] `src/lib/dice/sr5.ts` must exist before tests can be written
- [ ] `vitest.config.ts` — configure `resolve.alias` for `@/` path alias
- [ ] Test file: `src/lib/dice/sr5.test.ts`

*(All gaps are conditional on test runner installation — this phase does not require tests to ship.)*

---

## Sources

### Primary (HIGH confidence — verified in live codebase)
- `src/lib/matrix/messaging.ts` — `sendEvent()` call pattern for `m.room.message`
- `src/components/dossier/DossierModal.tsx` — Portal pattern, useGlitchHover usage, escape key handler
- `src/components/sheet/SheetPanel.tsx` — `deriveStats()` formula, `SR5_LINKED_ATTRS`, skill row structure, mode gating
- `src/stores/room-store.ts` — `activeRoomId` selector
- `src/stores/auth-store.ts` — `userId`, `isGm` fields
- `src/stores/sheet-store.ts` — open/close local state pattern reference
- `src/hooks/useGlitchHover.ts` — hook signature and return type `{ onMouseEnter, onMouseLeave }`
- `src/lib/sheets/api.ts` — `SheetSkill`, `SheetAttributes`, `CharacterSheet` types
- `src/styles/dossier.css` — CSS variable and styling conventions for modal overlays
- `.planning/phases/14-dice-roll-system/14-CONTEXT.md` — all locked decisions

### Secondary (MEDIUM confidence — SR5 rulebook cross-referenced with CONTEXT.md)
- SR5 Core Rulebook glitch rule: "more than half the dice pool show 1s" — verified against CONTEXT.md example (4+ ones in 7-die pool)
- SR5 hit rule: die showing 5 or 6 counts as a hit — verified against CONTEXT.md

### Tertiary (LOW confidence — not verified against external source)
- Vitest as recommended test framework — based on Vite ecosystem alignment; no external verification performed (not blocking, test framework is out of scope for this phase)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries verified as already installed
- SR5 dice math: HIGH — rules verified against CONTEXT.md decisions and SR5 example in CONTEXT.md
- Architecture patterns: HIGH — all patterns verified against live codebase files
- Message posting API: HIGH — exact call pattern verified in messaging.ts
- Pitfalls: HIGH — most derived from established project decisions in STATE.md
- Validation architecture: MEDIUM — framework recommendation is training-data based, but the test cases themselves are HIGH confidence

**Research date:** 2026-03-07
**Valid until:** This research is based on the live codebase state. Valid until any of the referenced files change. Stable — 90 days.

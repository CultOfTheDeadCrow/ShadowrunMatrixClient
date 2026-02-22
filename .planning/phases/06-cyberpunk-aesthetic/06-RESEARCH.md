# Phase 6: Cyberpunk Aesthetic - Research

**Researched:** 2026-02-22
**Domain:** CSS visual effects, React animation patterns, audio stub architecture
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### CRT & atmosphere effects
- **Scanline intensity: moderate** — clearly visible lines with slight dimming, atmospheric but text stays readable
- **Phosphor glow: selective** — key elements only (headers, status indicators, interactive elements); body/chat text stays clean for readability
- **Flicker: occasional** — rare brightness pulse every 8–15 seconds simulating an unstable phosphor display, not continuous
- **CRT toggle: manual** — a user-accessible setting to disable CRT effects entirely (for preference or accessibility)

#### Boot sequence
- **ASCII art: SHADOWRUN wordmark** — large ASCII art spelling out "SHADOWRUN" at the top of the login screen
- **Tone: runner's terminal** — "your own secure system" feel: INITIALIZING SECURE CHANNEL, RUNNER IDENT REQUIRED, etc. Personal, operational, underground. Not corporate intrusion.
- **Duration: ~4–5 seconds** — enough lines to tell a story, still snappy
- **Skip: click or keypress** — any click or keypress skips the boot sequence immediately and shows the login form

#### Glitch effects
- **Scope: buttons + room list items + section headers** — broadest interactive coverage; navigation and headers all glitch
- **Style: combined** — chromatic aberration (red/cyan RGB channel split) + horizontal scan displacement together; full cyberpunk effect
- **Duration: 300–400ms** — noticeable but not lingering per trigger
- **Ambient glitches: yes** — rare, unprompted glitches on random elements every 30–60 seconds; like the matrix showing through

#### Sound stubs
- **All 5 events get hooks:** boot sequence complete, login success, message sent, message received, voice join, voice disconnect
- **Architecture: Claude's discretion** — user deferred to Claude on module structure
- **Message sounds: separate functions** — `playMessageSent()` and `playMessageReceived()` as distinct hooks (different sounds conceptually)

### Claude's Discretion
- Sound stub module structure (single file vs inline; how to export/call)
- Exact scanline CSS implementation (background-image gradient vs SVG vs ::before overlay)
- CRT toggle storage location (localStorage key or Zustand store)
- Ambient glitch targeting algorithm (which elements, how selected)
- Exact boot sequence text lines (runner's terminal tone decided; specific lines are Claude's call)
- Vignette/curvature: include or skip (moderate intensity decided; edge darkening is implementation detail)

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| AUTH-04 | Login screen displays theatrical boot sequence with ASCII art and character-by-character typing animation | Boot sequence enhancement: replace existing `react-type-animation` banner + add multi-line typed boot text with skip handler |
| UI-01 | App uses phosphor green (#00ff41) on near-black (#0a0a0a) color palette consistently | Color tokens already exist in terminal.css and presence.css; audit needed to find any deviations |
| UI-02 | All typography uses monospace fonts (JetBrains Mono primary, Share Tech Mono fallback, VT323 for display) | Font import already in terminal.css; audit remaining components for inline font overrides |
| UI-03 | CRT scanline overlay via CSS pseudo-elements and text glow via text-shadow applied globally | New crt.css with `::before` scanline overlay on `#root` or `.app-layout`, plus toggle mechanism |
| UI-04 | Interactive elements display glitch effect on hover | Upgrade existing `GlitchEffect.tsx` — current version only shows flash; needs chromatic aberration + scan displacement on hover for buttons, room list items, section headers |
| UI-05 | System messages render character-by-character with typing animation | `TypingText` component already exists; need to wire it into system messages (SyncScreen boot lines already use it; ChatView system messages need it) |
| UI-06 | Sound effect hooks stubbed in code for future keyclick/notification implementation | New `src/lib/audio/sounds.ts` module with no-op stub functions |
</phase_requirements>

---

## Summary

Phase 6 is a pure aesthetic layer on top of a fully functional app. All 5 previous phases are complete and verified. The codebase already has foundational aesthetic elements: terminal.css with phosphor green palette and JetBrains Mono fonts, a `TypingText` component for character-by-character animation, a `GlitchEffect` component wrapping the login screen (currently only a flash overlay), and `glitch.css` with keyframe definitions. Phase 6 enhances and extends these foundations rather than building from scratch.

The work divides into four distinct domains: (1) Boot sequence overhaul — replace the existing `react-type-animation` SHADOWRUN banner in `LoginScreen.tsx` with a proper theatrical boot that shows the ASCII wordmark then types out runner-tone boot lines, with click/keypress skip; (2) CRT atmosphere layer — add scanlines, selective phosphor glow, and occasional flicker via a new `crt.css` file with toggle stored in localStorage (simple, no Zustand overhead for a UI preference); (3) Glitch effect upgrade — the current `GlitchEffect` only wraps the login screen with a white flash; it needs a new variant that applies chromatic aberration + scan displacement on hover for buttons, room list items, and section headers, plus an ambient glitch scheduler; (4) Sound stubs — a simple `src/lib/audio/sounds.ts` module with no-op exported functions.

The existing glitch.css already has `.glitch-active` with chromatic aberration (`::before` cyan, `::after` magenta, `clip-path` slices) — this is very close to what is needed. The upgrade is to wire this class onto hover events for the target elements, add a React hook for hover-triggered class application with 300–400ms duration, and add ambient timing. No new CSS animation libraries are needed.

**Primary recommendation:** Work CSS-first. All effects are achievable with pure CSS + minimal JS for timing. No new npm packages needed for any of the visual effects.

---

## Existing Codebase Inventory

This is critical context for planning. Phase 6 modifies existing files more than it creates new ones.

### Already Built (DO NOT REBUILD)

| File | What Exists | Phase 6 Disposition |
|------|-------------|---------------------|
| `src/styles/terminal.css` | Full phosphor green palette, JetBrains Mono import, `.terminal-text`, `.terminal-cursor`, blink animation | Extend with glow classes — do NOT rewrite |
| `src/styles/glitch.css` | `.glitch-active` with chromatic aberration keyframes (cyan/magenta), `.glitch-flash` full-screen overlay | Extend with hover trigger pattern; existing keyframes are reusable |
| `src/components/shared/GlitchEffect.tsx` | `active` prop triggers a white screen flash via `.glitch-flash`; wraps LoginScreen only | Replace/augment: current behavior is a full-screen white flash on login error — keep that, but new glitch hover behavior is different |
| `src/components/shared/TypingText.tsx` | Character-by-character animation, `speed` prop, `onComplete` callback, `showCursor` | Reuse as-is for boot sequence lines |
| `src/components/auth/LoginScreen.tsx` | Uses `react-type-animation` for SHADOWRUN ASCII banner; steps through `banner → username → password → connecting → error` | REPLACE `banner` step: swap `TypeAnimation` for new theatrical multi-line boot; add click/keypress skip handler |
| `src/components/auth/SyncScreen.tsx` | Uses `TypingText` for 4 boot lines after login; already has runner-tone text | Enhance boot lines to use runner's terminal tone (text update only) |
| `src/styles/rooms.css` | `.room-list-item`, `.room-group-header` defined | Add glitch hover trigger here |
| `src/styles/layout.css` | `.app-layout`, `.disconnect-btn` with hover glow | Already has hover glow; add glitch class trigger |
| `src/styles/presence.css` | Full glow class system (`.glow-online`, `.glow-busy`, etc.) | No changes needed |

### What Does NOT Yet Exist

| Missing Piece | Must Create |
|--------------|-------------|
| CRT scanline overlay | New `src/styles/crt.css` |
| CRT toggle mechanism | New `useCRTToggle` hook + localStorage key |
| Hover-triggered glitch on interactive elements | New `useGlitchHover` hook or CSS-only `:hover` trigger |
| Ambient glitch scheduler | New `useAmbientGlitch` hook |
| Sound stubs | New `src/lib/audio/sounds.ts` |
| Boot sequence theatrical flow | Modified `LoginScreen.tsx` `banner` step |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| CSS custom properties + pseudo-elements | N/A (browser native) | CRT scanlines, flicker, glow | Zero bundle cost, hardware-accelerated, composited layer |
| React hooks (useState, useEffect, useRef, useCallback) | React 19.x (already installed) | Glitch state management, ambient scheduler, CRT toggle | Already in project; no new dependencies |
| localStorage | Browser native | CRT toggle persistence | Simple boolean preference; no Zustand overhead |
| react-type-animation | 3.2.0 (already installed) | ASCII banner animation | Already used in LoginScreen; keep for the static SHADOWRUN wordmark display |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `TypingText` component | (existing, internal) | Boot line character-by-character animation | Each boot sequence text line after the banner |
| `zustand` | 5.x (already installed) | If CRT toggle needs app-wide access | Only if toggle affects deeply nested components — localStorage read may be sufficient |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| CSS pseudo-element scanlines | SVG filter overlay or canvas | SVG/canvas adds complexity with no visual benefit for this use case |
| localStorage for CRT toggle | Zustand persisted store | Zustand adds ceremony; localStorage direct read is simpler for a single boolean |
| CSS `:hover` + class toggle via JS | CSS-only `:hover` | Pure CSS `:hover` can't handle the 300–400ms duration constraint or ambient scheduling; JS hook needed |
| No new npm packages | `react-scanlines` or similar | External CRT libraries add bundle weight and reduce control |

**Installation:** No new packages required. All effects use existing dependencies + browser native CSS/APIs.

---

## Architecture Patterns

### Recommended File Structure (Phase 6 additions)

```
src/
├── styles/
│   ├── terminal.css        # EXISTS — minor glow additions only
│   ├── glitch.css          # EXISTS — add hover trigger CSS classes
│   └── crt.css             # NEW — scanlines, flicker, vignette, toggle
├── components/
│   ├── auth/
│   │   └── LoginScreen.tsx # MODIFY — replace banner step with theatrical boot
│   ├── shared/
│   │   └── GlitchEffect.tsx # MODIFY or keep — current flash behavior is separate from hover glitch
│   └── layout/
│       └── AppLayout.tsx   # MODIFY — add CRT overlay classes, glitch to headers/buttons
├── hooks/
│   ├── useCRTToggle.ts     # NEW — localStorage read/write, returns { crtEnabled, toggleCRT }
│   └── useGlitchHover.ts   # NEW — returns { glitchProps } with onMouseEnter/onMouseLeave
└── lib/
    └── audio/
        └── sounds.ts       # NEW — stub functions
```

### Pattern 1: CRT Overlay via CSS ::before on #root

**What:** A fixed-position `::before` pseudo-element on `body` or a wrapper div creates scanlines. Uses `linear-gradient` for horizontal lines and a subtle RGB tint.
**When to use:** Global overlay applied at the root level, toggled by a CSS class on `<body>` or `#root`.

```css
/* Source: aleclownes.com CRT technique, verified */
/* src/styles/crt.css */

body.crt-enabled::before {
  content: '';
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 9998;
  background: linear-gradient(
    rgba(18, 16, 16, 0) 50%,
    rgba(0, 0, 0, 0.15) 50%
  );
  background-size: 100% 4px;   /* 4px = 2px light + 2px dark scanline */
}

/* Flicker: occasional brightness pulse via ::after */
body.crt-enabled::after {
  content: '';
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 9997;
  background: rgba(0, 0, 0, 0.03);
  animation: crt-flicker 12s step-end infinite;
}

@keyframes crt-flicker {
  0%, 100%   { opacity: 0; }
  /* Rare pulses within the 12s cycle — simulates 8-15s interval */
  45%        { opacity: 0; }
  45.5%      { opacity: 0.08; }
  46%        { opacity: 0; }
  78%        { opacity: 0; }
  78.3%      { opacity: 0.06; }
  78.6%      { opacity: 0; }
}
```

**Toggle mechanism:** Add/remove `crt-enabled` class on `document.body`.

```typescript
// src/hooks/useCRTToggle.ts
import { useState, useEffect } from 'react'

const CRT_KEY = 'shadowrun-crt-enabled'

export function useCRTToggle() {
  const [crtEnabled, setCrtEnabled] = useState<boolean>(() => {
    return localStorage.getItem(CRT_KEY) !== 'false'  // default ON
  })

  useEffect(() => {
    if (crtEnabled) {
      document.body.classList.add('crt-enabled')
    } else {
      document.body.classList.remove('crt-enabled')
    }
    localStorage.setItem(CRT_KEY, String(crtEnabled))
  }, [crtEnabled])

  // Initialize on mount
  useEffect(() => {
    const stored = localStorage.getItem(CRT_KEY)
    const enabled = stored !== 'false'
    if (enabled) document.body.classList.add('crt-enabled')
  }, [])

  return { crtEnabled, toggleCRT: () => setCrtEnabled(prev => !prev) }
}
```

### Pattern 2: Hover Glitch via React Hook (Class-Based)

**What:** A hook that returns event handlers which add/remove `.glitch-active` on the element's ref. The CSS in `glitch.css` already defines `.glitch-active` with the chromatic aberration animation.
**When to use:** Applied to buttons, room list items, section headers on hover.

**Critical requirement:** `.glitch-active` requires `data-text` attribute set to the element's text content for `content: attr(data-text)` to work in `::before`/`::after`.

```typescript
// src/hooks/useGlitchHover.ts
import { useCallback, useRef } from 'react'

export function useGlitchHover(duration = 350) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onMouseEnter = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget
    // Set data-text for pseudo-element content
    el.setAttribute('data-text', el.textContent ?? '')
    el.classList.add('glitch-active')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      el.classList.remove('glitch-active')
    }, duration)
  }, [duration])

  const onMouseLeave = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget
    if (timerRef.current) clearTimeout(timerRef.current)
    el.classList.remove('glitch-active')
  }, [])

  return { onMouseEnter, onMouseLeave }
}
```

**Usage in RoomListItem:**
```tsx
const glitch = useGlitchHover(350)

<div
  className={`room-list-item ...`}
  {...glitch}
  onClick={...}
>
```

### Pattern 3: Ambient Glitch Scheduler

**What:** A hook that picks a random glitch-eligible element every 30–60 seconds and triggers the glitch class on it for 350ms.
**When to use:** Mount in `AppLayout.tsx` — runs continuously while app is open.

```typescript
// src/hooks/useAmbientGlitch.ts
import { useEffect } from 'react'

const GLITCH_SELECTORS = [
  '.room-list-item',
  '.room-group-header',
  '.disconnect-btn',
]

export function useAmbientGlitch(enabled = true) {
  useEffect(() => {
    if (!enabled) return

    const scheduleNext = () => {
      // Random interval 30–60 seconds
      const delay = 30000 + Math.random() * 30000
      return setTimeout(() => {
        // Pick random selector, then random element from that selector
        const selector = GLITCH_SELECTORS[Math.floor(Math.random() * GLITCH_SELECTORS.length)]
        const elements = document.querySelectorAll<HTMLElement>(selector)
        if (elements.length === 0) { scheduleNext(); return }
        const el = elements[Math.floor(Math.random() * elements.length)]
        el.setAttribute('data-text', el.textContent ?? '')
        el.classList.add('glitch-active')
        setTimeout(() => el.classList.remove('glitch-active'), 350)
        scheduleNext()
      }, delay)
    }

    const timer = scheduleNext()
    return () => clearTimeout(timer)
  }, [enabled])
}
```

**Note:** `scheduleNext()` returns a timer ref but the recursive pattern above leaks — the planner must handle the cleanup properly (store timer ref in useRef, clear on unmount). This is the correct conceptual pattern; exact implementation needs cleanup chain.

### Pattern 4: Boot Sequence Theatrical Flow

**What:** Replace the current `TypeAnimation` banner step in `LoginScreen.tsx` with a multi-phase boot:
1. Show full SHADOWRUN ASCII art instantly (already exists as static `<pre>`)
2. Then type each boot line sequentially using `TypingText` component
3. After all lines complete, transition to `username` step
4. Click/keypress at any point during boot skips directly to `username` step

**Key insight:** `react-type-animation` is already installed and used, but the boot enhancement uses the existing `TypingText` component for sequential lines — it already has `onComplete` callback. The `TypeAnimation` component can remain for the ASCII banner itself (it types the ASCII art character-by-character), or the ASCII art can be shown instantly and only the boot lines typed.

**Recommended approach:** Show ASCII art instantly (no typing the banner itself — that's slow for 6 rows of block characters), then type boot lines sequentially. The user decision says "SHADOWRUN wordmark at the top" — the existing banner is already the SHADOWRUN wordmark, so it can stay as static `<pre>` and phase 6 adds theatrical boot lines beneath it.

```typescript
// Boot lines (runner's terminal tone — Claude's discretion on exact text):
const BOOT_LINES = [
  '> SHADOWNET OS v7.3.1',
  '> INITIALIZING SECURE CHANNEL...',
  '> RUNNER IDENT MODULE LOADED',
  '> ENCRYPTION STACK: ACTIVE',
  '> RUNNER IDENT REQUIRED',
]
// Sequential typing using TypingText with onComplete advancing to next line
// Skip handler: document.addEventListener('keydown'/'click') → jump to username step
```

### Pattern 5: Selective Phosphor Glow

**What:** Apply text-shadow glow to specific element classes only (headers, status indicators, interactive elements). Body/chat text stays clean.
**When to use:** Add `.glow-phosphor` utility class to elements that should glow.

```css
/* In terminal.css or crt.css — add to selective elements */
.phosphor-glow {
  text-shadow:
    0 0 5px rgba(0, 255, 65, 0.7),
    0 0 10px rgba(0, 255, 65, 0.4);
}
```

**Elements that get phosphor glow:**
- `.room-list-header` (userId display)
- `.room-group-header` (TEXT CHANNELS, FORUMS, VOICE labels)
- `.chat-header` room name
- `.status-bar` content
- `.terminal-screen` prompt prefixes
- Section headings in forum/chat views

**Elements that do NOT get phosphor glow (readability):**
- `.message-body` (chat messages)
- `.composer-input` (text input)
- `.member-item` names (already handled by `.glow-online` etc.)

### Anti-Patterns to Avoid

- **Applying `.glitch-active` via React state re-render:** State change causes re-render which resets the DOM element, killing the CSS animation mid-run. Use direct DOM class manipulation via `ref` or event handler.
- **Animating `scanlines` via `background-position` scroll:** Creates visual interference with page content scroll. Use fixed `background-attachment: fixed` or `position: fixed` overlay.
- **Continuous flicker animation:** `animation: flicker 0.15s infinite` on every frame is jarring. The 8–15s interval decision requires sparse keyframes in a long-duration animation cycle.
- **Rebuilding GlitchEffect from scratch:** The existing `.glitch-active` CSS in `glitch.css` already has the right chromatic aberration pattern (cyan `::before`, magenta `::after`, clip-path slices). Extend, don't replace.
- **Sound stub as class:** Exporting a class with static methods adds unnecessary OOP ceremony. Simple exported functions are idiomatic TypeScript/React.
- **CRT overlay with `z-index` lower than modals:** Scanline overlay must be below modal/overlay z-indexes (connection overlay is z-index: 1000, glitch-flash is z-index: 9999). Set scanline at z-index: 9998.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Character-by-character typing | Custom interval logic | `TypingText` component (already exists) | Already built, tested, has onComplete callback and cursor |
| ASCII banner animation | New TypeAnimation setup | Existing `<pre>` static display OR existing `TypeAnimation` usage | The SHADOWRUN wordmark is already hardcoded in LoginScreen.tsx |
| Chromatic aberration CSS | New keyframe definitions | Existing `glitch.css` `.glitch-active` class | Already has clip-path + cyan/magenta offset pattern |
| Font loading | Google Fonts link | Existing `@import` in `terminal.css` | JetBrains Mono, Share Tech Mono, VT323 already imported |
| Presence glow | New CSS | Existing `.glow-online/busy/unavailable/offline` in `presence.css` | Already comprehensive; selective phosphor glow is additive |

**Key insight:** The codebase has 80% of the needed CSS. Phase 6 adds ~20% new CSS and wires up the existing pieces to the right elements.

---

## Common Pitfalls

### Pitfall 1: `.glitch-active` Requires `data-text` Attribute
**What goes wrong:** `::before` and `::after` use `content: attr(data-text)` — if the attribute is absent, the pseudo-elements render empty and the chromatic aberration appears as two empty transparent boxes.
**Why it happens:** The CSS uses `attr()` to duplicate the text content into positioned pseudo-elements.
**How to avoid:** Always call `el.setAttribute('data-text', el.textContent ?? '')` before adding `.glitch-active`.
**Warning signs:** No visible chromatic aberration on hover, only the clip-path slices (which may show background color).

### Pitfall 2: CRT Pseudo-Elements on `body` Conflict with Fixed Modals
**What goes wrong:** `body::before` / `body::after` sit in the stacking context of `body`, which can conflict with fixed-position modals and overlays.
**Why it happens:** The connection overlay (`z-index: 1000`) and glitch-flash (`z-index: 9999`) need to appear ABOVE the scanline overlay.
**How to avoid:** Set scanline overlay z-index to a value below glitch-flash (z-index: 9997 or 9998). Current glitch-flash is 9999; connection overlay is 1000. Scanline at 9998 sits above content but below glitch-flash.
**Warning signs:** Scanlines appear on top of modal overlays, obscuring content.

### Pitfall 3: Ambient Glitch Timer Leak
**What goes wrong:** Recursive `setTimeout` in `useAmbientGlitch` keeps scheduling after component unmounts if cleanup only clears the first timer ref.
**Why it happens:** Each `scheduleNext()` call creates a new timer; cleanup only cancels the one stored in the ref.
**How to avoid:** Use a flag (`let cancelled = false`) and check it before scheduling the next interval. Or use `useRef` and update it on each reschedule.
**Warning signs:** Console warnings about state updates on unmounted components; glitch effects continuing after logout.

### Pitfall 4: Boot Sequence Skip Handler Firing on Form Inputs
**What goes wrong:** Adding a global `keydown` listener to skip the boot fires when user presses any key, including when typing in the username input AFTER the boot completes.
**Why it happens:** The listener is not removed when transitioning away from the `banner` step.
**How to avoid:** Register the skip handler only during the `banner` step and remove it in cleanup (`return () => document.removeEventListener(...)`).
**Warning signs:** Login form disappears on keypress or appears to reset.

### Pitfall 5: Glitch on Room List Items with React Re-renders
**What goes wrong:** If `RoomListItem` re-renders during a glitch animation (e.g., presence update fires), React replaces the DOM node and the CSS animation stops mid-way.
**Why it happens:** React's reconciliation replaces DOM nodes when component state changes.
**How to avoid:** The `useGlitchHover` hook uses direct DOM class manipulation, which survives re-renders as long as the node identity is preserved. Since `RoomListItem` uses stable keys, this should be fine. If flickering occurs, move glitch state to a `data-glitch` attribute driven by CSS `:has()` instead.
**Warning signs:** Glitch animation abruptly stops on hover during presence updates.

### Pitfall 6: VT323 Font Not Visible
**What goes wrong:** VT323 is listed as a display font but no elements currently use `font-family: 'VT323'`.
**Why it happens:** `terminal.css` imports it but the fallback chain in the CSS rule means JetBrains Mono always wins.
**How to avoid:** Phase 6 should explicitly apply VT323 to display contexts if desired (ASCII banner, section headers). This is Claude's discretion per CONTEXT.md. Recommendation: apply VT323 to `.room-group-header` and login banner for maximum retro terminal aesthetic.
**Warning signs:** UI looks like any monospace app — no chunky CRT font aesthetic.

---

## Code Examples

### CRT Scanline Overlay (Verified Pattern)

```css
/* Source: aleclownes.com/2017/02/01/crt-display.html — verified technique */
/* src/styles/crt.css */

/* Scanlines overlay — moderate: 4px repeat with 15% dimming on alternate lines */
body.crt-enabled::before {
  content: '';
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 9998;
  background: linear-gradient(
    rgba(18, 16, 16, 0) 50%,
    rgba(0, 0, 0, 0.15) 50%
  );
  background-size: 100% 4px;
}
```

### Chromatic Aberration Glitch (Verified Existing Pattern)

```css
/* Source: src/styles/glitch.css (already in codebase) */
/* .glitch-active already implements this — DO NOT REBUILD */

.glitch-active {
  position: relative;
  display: inline-block;
}

.glitch-active::before {
  content: attr(data-text);  /* REQUIRES data-text attribute on element */
  color: #00ffff;             /* cyan channel */
  animation: glitch 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) both infinite;
  mix-blend-mode: screen;
  text-shadow: 2px 0 #00ffff;
}

.glitch-active::after {
  content: attr(data-text);  /* REQUIRES data-text attribute */
  color: #ff00ff;             /* magenta channel */
  animation: glitch-reverse 0.3s ... reverse both infinite;
  mix-blend-mode: screen;
  text-shadow: -2px 0 #ff00ff;
}
```

### Sound Stubs Module

```typescript
// src/lib/audio/sounds.ts
// Sound effect stubs — implementations deferred (see REQUIREMENTS.md Out of Scope)
// Replace the stub body with actual Web Audio API or Howler.js calls when implementing

export function playBootComplete(): void {
  // TODO: Play boot sequence complete sound
}

export function playLoginSuccess(): void {
  // TODO: Play login success sound
}

export function playMessageSent(): void {
  // TODO: Play message sent sound
}

export function playMessageReceived(): void {
  // TODO: Play message received sound
}

export function playVoiceJoin(): void {
  // TODO: Play voice session join sound
}

export function playVoiceDisconnect(): void {
  // TODO: Play voice session disconnect sound
}
```

### Boot Sequence Skip Handler

```typescript
// Pattern for skip handler in LoginScreen.tsx
useEffect(() => {
  if (step !== 'banner') return

  const skip = () => setStep('username')

  document.addEventListener('keydown', skip, { once: true })
  document.addEventListener('click', skip, { once: true })

  return () => {
    document.removeEventListener('keydown', skip)
    document.removeEventListener('click', skip)
  }
}, [step])
```

**Note:** `{ once: true }` on the event listener means it auto-removes after first fire, but explicit cleanup in the `useEffect` return handles the case where `step` changes before skip fires.

### Applying Glitch to Existing Button (disconnect-btn example)

```tsx
// In AppLayout.tsx or component file
import { useGlitchHover } from '@/hooks/useGlitchHover'

function SidebarFooter({ onLogout }: { onLogout: () => void }) {
  const glitch = useGlitchHover(350)
  return (
    <div className="sidebar-footer">
      <button className="disconnect-btn" {...glitch} onClick={onLogout}>
        [DISCONNECT]
      </button>
    </div>
  )
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `TypeAnimation` component typing SHADOWRUN ASCII banner | Static `<pre>` for banner + `TypingText` for boot lines | Phase 6 | Typing ASCII art character-by-character is slow (6 rows × 80 chars = 480 chars at speed 80 = ~6 seconds just for banner); showing it instantly + typing boot lines is faster and more theatrical |
| `GlitchEffect` = full-screen white flash only | `GlitchEffect` flash + `useGlitchHover` for element-level chromatic aberration | Phase 6 | Flash is kept for login error; hover glitch is new behavior on interactive elements |
| No CRT overlay | `body.crt-enabled::before` scanline overlay + toggle | Phase 6 | Global CSS class toggle = zero JS overhead when disabled |
| No ambient glitch | `useAmbientGlitch` scheduler in AppLayout | Phase 6 | Rare unprompted glitches on random interactive elements |

---

## Claude's Discretion Recommendations

### Sound Stub Module Structure
**Recommendation:** Single file `src/lib/audio/sounds.ts` with plain exported functions (no class, no namespace). This matches the project's functional style (no classes anywhere in codebase). Simple to import: `import { playMessageSent } from '@/lib/audio/sounds'`.

### Scanline CSS Implementation
**Recommendation:** `body.crt-enabled::before` with `linear-gradient` and `background-size: 100% 4px`. Simpler than SVG, better than canvas for this use case. No `<canvas>` elements needed. The overlay is `position: fixed`, `pointer-events: none`, `z-index: 9998`.

### CRT Toggle Storage
**Recommendation:** `localStorage` with key `shadowrun-crt-enabled`. Default to `true` (enabled). No Zustand store — this preference doesn't need to be reactive across components. The `useCRTToggle` hook can be mounted in `AppLayout.tsx` and the toggle button added to `StatusBar.tsx`.

### Ambient Glitch Targeting
**Recommendation:** Target `.room-list-item`, `.room-group-header`, `.disconnect-btn` via `querySelectorAll`. Pick one at random every 30–60 seconds. Exclude active/focused elements. Do not target text input elements.

### Boot Sequence Text Lines
**Recommendation (runner's terminal tone):**
```
> SHADOWNET OS v7.3.1
> INITIALIZING SECURE CHANNEL...
> ENCRYPTION STACK: ACTIVE
> RUNNER IDENT MODULE LOADED
> AWAITING RUNNER IDENT...
```
Then transition to username input. 5 lines × ~25 chars at speed 25ms = ~3.1s. Within the 4–5 second target.

### Vignette/Curvature
**Recommendation:** Include subtle vignette (edge darkening) in `crt.css`. Skip curvature transform (barrel distortion requires complex SVG filter or CSS perspective transform that causes text rendering issues). Vignette via `radial-gradient` on the overlay:

```css
body.crt-enabled::after {
  /* ... flicker animation ... */
  /* Add vignette via background: */
  background: radial-gradient(ellipse at center, transparent 60%, rgba(0,0,0,0.4) 100%);
}
```

---

## Open Questions

1. **Should `TypingText` be extended or should boot lines use a new multi-line component?**
   - What we know: `TypingText` handles a single string with `onComplete` callback; sequential lines require chaining `onComplete` → advance step
   - What's unclear: Whether a new `BootSequence` component consolidates this logic better
   - Recommendation: Keep `TypingText` as-is; `LoginScreen.tsx`'s `banner` step manages the sequential advance via state (same pattern as `SyncScreen.tsx` which already does this with 4 steps)

2. **Does the `GlitchEffect` wrapper on `LoginScreen` (full-screen flash) conflict with the new hover glitch?**
   - What we know: `GlitchEffect` is only triggered on `ACCESS DENIED` login failure (sets `glitchActive` for 300ms); it's a separate visual from hover glitch
   - What's unclear: Whether to keep `GlitchEffect` as-is or merge behaviors
   - Recommendation: Keep `GlitchEffect` for the login error flash (it works well); `useGlitchHover` is a separate mechanism for interactive elements

3. **Where does the CRT toggle UI live?**
   - What we know: `StatusBar.tsx` is the persistent bottom bar with connection info and presence selector
   - What's unclear: Whether a `[CRT]` toggle in the status bar is discoverable enough
   - Recommendation: Add a small `[CRT ON/OFF]` toggle to `StatusBar.tsx` right side, styled as a terminal command button

---

## Sources

### Primary (HIGH confidence)
- Direct codebase inspection (`LoginScreen.tsx`, `GlitchEffect.tsx`, `TypingText.tsx`, `glitch.css`, `terminal.css`, `presence.css`) — authoritative source on what exists
- `package.json` — verified exact installed versions

### Secondary (MEDIUM confidence)
- [aleclownes.com CRT CSS technique](https://aleclownes.com/2017/02/01/crt-display.html) — verified CSS scanline pattern with linear-gradient; technique is stable/timeless CSS
- [CSS-Tricks glitch effect](https://css-tricks.com/glitch-effect-text-images-svg/) — verified chromatic aberration pseudo-element pattern matches existing `glitch.css` implementation

### Tertiary (LOW confidence)
- WebSearch results on CSS CRT effects 2025 — general ecosystem survey, not specific claims

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified against package.json and codebase
- Architecture: HIGH — based on direct codebase reading; no speculative library assumptions
- CSS patterns: HIGH — core techniques verified against aleclownes.com and CSS-Tricks; existing glitch.css confirms the pattern
- Pitfalls: HIGH — based on direct codebase analysis (data-text requirement found in existing glitch.css)
- Sound stubs: HIGH — simple no-op function pattern, no library needed

**Research date:** 2026-02-22
**Valid until:** 2026-04-22 (CSS techniques are stable; React 19 hooks API is stable)

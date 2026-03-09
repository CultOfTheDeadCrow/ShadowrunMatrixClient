---
phase: 06-cyberpunk-aesthetic
plan: "03"
subsystem: hooks-and-css
tags: [glitch, hooks, typography, color, audit]
dependency_graph:
  requires: []
  provides: [useGlitchHover, useAmbientGlitch, vt323-headers, phosphor-palette-audit]
  affects: [06-04-app-wiring]
tech_stack:
  added: []
  patterns: [cancelled-flag-timer-cleanup, data-text-css-pattern, vt323-display-headers]
key_files:
  created:
    - src/hooks/useGlitchHover.ts
    - src/hooks/useAmbientGlitch.ts
  modified:
    - src/styles/terminal.css
    - src/styles/layout.css
    - src/styles/voice.css
    - src/styles/rooms.css
decisions:
  - useGlitchHover sets data-text from textContent before adding .glitch-active — compatible with existing glitch.css attr(data-text) pseudo-elements
  - useAmbientGlitch uses cancelled flag pattern (not AbortController) for timer cleanup — simpler for setTimeout chains
  - .voice-panel-header color changed from #555 gray to #00ff41 with 0.4 opacity — maintains dimmed appearance without breaking palette
  - VT323 applied only to section group headers, not body text or inputs — preserves readability and JetBrains Mono for content
metrics:
  duration: 113
  completed: 2026-02-22
  tasks_completed: 2
  files_created: 2
  files_modified: 4
---

# Phase 06 Plan 03: Glitch Hooks and CSS Audit Summary

**One-liner:** Hover and ambient glitch hooks using data-text CSS pattern, plus phosphor green palette and monospace font audit across all component stylesheets.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Glitch interaction hooks | da83fe0 | src/hooks/useGlitchHover.ts, src/hooks/useAmbientGlitch.ts |
| 2 | Typography and color CSS audit | 2ff8f6e | src/styles/terminal.css, layout.css, voice.css, rooms.css |

## What Was Built

### Task 1: Glitch Interaction Hooks

**`src/hooks/useGlitchHover.ts`** — Returns `onMouseEnter`/`onMouseLeave` handlers that:
- Read `el.textContent` and set it as `data-text` attribute (required for `content: attr(data-text)` in CSS pseudo-elements)
- Add `.glitch-active` class to trigger glitch animation
- Auto-remove after configurable `duration` (default 350ms) via `setTimeout`
- Clear pending timer on both mouse leave and new hover entry (no stale timer leaks)

**`src/hooks/useAmbientGlitch.ts`** — Background scheduler that:
- Fires every 30-60 seconds (randomized) on a random element matching `.room-list-item`, `.room-group-header`, or `.disconnect-btn`
- Skips `document.activeElement` to avoid interrupting typing
- Uses `cancelled` boolean flag + `useRef` for the timer — no timer leaks on unmount or `enabled=false`
- Recursive `scheduleNext()` pattern for self-perpetuating random intervals

**`src/styles/glitch.css` (verified, not modified):**
- Already has `position: relative` on `.glitch-active`
- Already uses `content: attr(data-text)` on `::before`/`::after`
- No changes needed — hooks are fully compatible

### Task 2: Typography and Color CSS Audit

**`src/styles/terminal.css`:**
- Added VT323 display font rules for `.room-group-header`, `.forum-header-title`, `.thread-section-label` with `letter-spacing: 0.05em`
- Added comment noting `.phosphor-glow` utility is defined in `crt.css` (no duplication)
- All 3 fonts (JetBrains Mono, Share Tech Mono, VT323) confirmed in single `@import` at line 3

**`src/styles/layout.css`:**
- `.disconnect-btn` `font-family` updated from `'Courier New', Courier, monospace` to `'JetBrains Mono', 'Share Tech Mono', monospace` (UI-02 fix)

**`src/styles/voice.css`:**
- `.voice-panel-header` `color` changed from `#555` (gray — palette deviation) to `#00ff41` with `opacity: 0.4` (UI-01 fix)
- `.voice-bar`, `.voice-mute-btn`, `.voice-disconnect-btn`, `.peer-avatar-initials` all updated from bare `monospace` to `'JetBrains Mono', 'Share Tech Mono', monospace` (UI-02 fix)

**`src/styles/rooms.css`:**
- `.room-glyph` updated from bare `monospace` to `'JetBrains Mono', 'Share Tech Mono', monospace` (UI-02 fix)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Fixed all bare `font-family: monospace` declarations**
- **Found during:** Task 2 color/font audit
- **Issue:** Several component CSS rules used bare `font-family: monospace` instead of the standard JetBrains Mono stack, violating UI-02 (monospace fonts consistently applied)
- **Files modified:** `voice.css` (4 rules), `rooms.css` (1 rule)
- **Commits:** 2ff8f6e

The plan spec called for auditing font-family rules that set non-monospace fonts or `system-ui`. Bare `monospace` (without JetBrains Mono first) was treated as a UI-02 deviation since it means the system's default monospace (typically Courier New or similar) would render instead of the intended JetBrains Mono.

## Self-Check

Verified:
- `src/hooks/useGlitchHover.ts` exists and exports `useGlitchHover` — FOUND
- `src/hooks/useAmbientGlitch.ts` exists and exports `useAmbientGlitch` — FOUND
- `useAmbientGlitch.ts` contains `cancelled` flag — FOUND
- `useGlitchHover.ts` contains `setAttribute('data-text', ...)` — FOUND
- `terminal.css` has VT323 applied to `.room-group-header` — FOUND
- `terminal.css` has @import with JetBrains Mono, Share Tech Mono, VT323 — FOUND
- `npx tsc --noEmit` — PASS
- `npm run build` — PASS

## Self-Check: PASSED

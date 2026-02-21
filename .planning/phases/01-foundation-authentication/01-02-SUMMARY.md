---
phase: 01-foundation-authentication
plan: 02
subsystem: auth-ui
tags: [ui, terminal-aesthetic, authentication, react]
dependency-graph:
  requires:
    - 01-01 (auth services, stores, hooks)
  provides:
    - Terminal base styles (terminal.css, glitch.css)
    - Auth UI primitives (GlitchEffect, TypingText, LoginPrompt)
    - Full auth flow screens (LoginScreen, SyncScreen, SessionExpiredScreen, TabBlockedScreen)
  affects:
    - 01-03 (App routing will consume these screens)
tech-stack:
  added:
    - react-type-animation (already installed in 01-01)
    - CSS animations (glitch effects, typing cursor)
  patterns:
    - Terminal aesthetic with phosphor green (#00ff41) on near-black (#0a0a0a)
    - Sequential state machine for login flow (banner -> username -> password -> connecting)
    - Auto-retry with countdown for network failures
    - Glitch flash animation for auth failures
key-files:
  created:
    - src/styles/terminal.css (Terminal base styles)
    - src/styles/glitch.css (Glitch animations)
    - src/components/shared/GlitchEffect.tsx (Screen flash component)
    - src/components/shared/TypingText.tsx (Character-by-character typing)
    - src/components/auth/LoginPrompt.tsx (Terminal input prompt)
    - src/components/auth/LoginScreen.tsx (Main login flow)
    - src/components/auth/SyncScreen.tsx (Boot sequence)
    - src/components/auth/SessionExpiredScreen.tsx (Session expiry handler)
    - src/components/auth/TabBlockedScreen.tsx (Multi-tab blocker)
  modified: []
decisions:
  - Used react-type-animation for ASCII banner typing (more efficient than custom solution for complex multi-line animations)
  - Used custom TypingText component for simple single-line boot sequence lines (lightweight, reusable)
  - Auto-retry network failures 12 times (60 seconds) before requiring manual intervention
  - Glitch effect triggers on credential errors, not network errors (visual feedback for auth failure)
  - Banner remains visible throughout login flow for consistent context
metrics:
  duration: 181
  completed: 2026-02-21T15:50:50Z
  tasks: 2
  files: 9
  commits:
    - 85aeac0
    - 00c010d
---

# Phase 1 Plan 2: Authentication UI Summary

**One-liner:** Terminal-style authentication UI with ASCII banner, sequential prompts, glitch effects on failure, auto-retry with countdown, and boot sequence screens.

## What Was Built

Built the complete authentication user interface with full terminal aesthetic:

1. **Terminal Base Styles** (terminal.css)
   - Phosphor green (#00ff41) text on near-black (#0a0a0a) background
   - JetBrains Mono monospace font with fallbacks
   - Text glow effect via text-shadow
   - Custom scrollbar styling for terminal consistency
   - Terminal prompt, input, error, and dim utility classes

2. **Glitch Effect System** (glitch.css + GlitchEffect.tsx)
   - CSS keyframe animations for screen glitch (clip-path + translate)
   - Cyan and magenta overlay layers with mix-blend-mode for RGB split effect
   - Flash animation for full-screen white flash (150ms)
   - React component that triggers flash on auth failure

3. **Shared UI Primitives**
   - **TypingText**: Character-by-character typing animation with configurable speed and completion callback
   - **LoginPrompt**: Reusable terminal input pattern ("LABEL > [input]") with Enter submission

4. **Full Authentication Flow** (LoginScreen)
   - ASCII art "SHADOWNET" banner that types out via react-type-animation
   - Sequential state machine: banner -> username -> password -> connecting
   - Advanced toggle to edit homeserver URL (pre-filled from env)
   - Error handling with visual glitch flash for invalid credentials
   - Auto-retry with 5-second countdown for unreachable homeserver (12 attempts = 60 seconds)
   - Manual retry button after max attempts exceeded

5. **Boot Sequence** (SyncScreen)
   - Four sequential typing lines: "Establishing uplink", "Negotiating session parameters", "Syncing room data", "Connection established"
   - Each line types out, then next begins (uses TypingText onComplete callback)
   - Monitors connection-store syncState for PREPARED status
   - Calls onReady() prop when sync complete and all lines typed (snap-cut to app)

6. **Edge Case Screens**
   - **SessionExpiredScreen**: Shows "SESSION EXPIRED // Re-authenticate to continue", waits 2s, clears auth (parent re-renders login)
   - **TabBlockedScreen**: Centered blocking message "SESSION ACTIVE IN ANOTHER TAB"

## How It Works

**Login Flow:**
1. User sees ASCII banner type out
2. Banner completes -> USERNAME prompt appears with auto-focus
3. User submits username -> PASSWORD prompt appears
4. User submits password -> "Authenticating..." types out
5. On success: auth-store updated -> parent component renders SyncScreen
6. On invalid credentials: glitch flash + red error text + reset to username prompt after 2s
7. On network error: retry countdown starts, auto-retry after 5s, up to 12 attempts

**Boot Sequence:**
1. SyncScreen displays after successful login
2. Status lines type out sequentially
3. connection-store syncState monitored via useConnectionStore
4. When syncState === 'PREPARED' and all lines typed -> onReady() called
5. Parent component snap-cuts to main app (no fade, instant transition)

**Multi-Tab Detection:**
Parent component (in 01-03) will use useMultiTabDetection hook and render TabBlockedScreen when another tab is active.

## Deviations from Plan

None - plan executed exactly as written. All must_haves satisfied:
- ✅ ASCII art banner with sequential prompts
- ✅ Advanced toggle for homeserver URL editing
- ✅ Glitch flash on invalid credentials with red error text
- ✅ Auto-retry with countdown for unreachable homeserver
- ✅ Boot sequence with typing lines and snap-cut on PREPARED
- ✅ Session expired screen with auto-clear
- ✅ Tab blocked screen with centered message

## Testing Notes

TypeScript compilation verified clean (`npx tsc --noEmit`).

Manual testing deferred to Plan 03 when App.tsx routing integrates these components.

Expected behavior:
- Banner types, USERNAME prompt auto-focuses, password masked
- Invalid creds: white flash, red "ACCESS DENIED", 2s delay, reset to username
- Network error: "UPLINK FAILED // Retrying in 5s...", countdown, auto-retry
- After 12 retries: "CONNECTION FAILED // Manual retry required" with [RETRY] button
- Sync screen: lines type sequentially, snap-cut when PREPARED

## Self-Check

Verifying all created files exist:

```
src/styles/terminal.css - FOUND
src/styles/glitch.css - FOUND
src/components/shared/GlitchEffect.tsx - FOUND
src/components/shared/TypingText.tsx - FOUND
src/components/auth/LoginPrompt.tsx - FOUND
src/components/auth/LoginScreen.tsx - FOUND
src/components/auth/SyncScreen.tsx - FOUND
src/components/auth/SessionExpiredScreen.tsx - FOUND
src/components/auth/TabBlockedScreen.tsx - FOUND
```

Verifying commits exist:

```
85aeac0 - FOUND (Task 1: terminal base styles and UI primitives)
00c010d - FOUND (Task 2: full authentication UI flow)
```

## Self-Check: PASSED

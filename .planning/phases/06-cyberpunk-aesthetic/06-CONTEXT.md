# Phase 6: Cyberpunk Aesthetic - Context

**Gathered:** 2026-02-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Transform the functional app into an immersive cyberpunk terminal experience. This phase applies the visual and atmospheric layer: CRT scanlines, phosphor glow, theatrical login with ASCII art, glitch animations on interactive elements, and audio hooks stubbed for future sound implementation. No new functional features — this is the aesthetic skin on top of the working app.

</domain>

<decisions>
## Implementation Decisions

### CRT & atmosphere effects
- **Scanline intensity: moderate** — clearly visible lines with slight dimming, atmospheric but text stays readable
- **Phosphor glow: selective** — key elements only (headers, status indicators, interactive elements); body/chat text stays clean for readability
- **Flicker: occasional** — rare brightness pulse every 8–15 seconds simulating an unstable phosphor display, not continuous
- **CRT toggle: manual** — a user-accessible setting to disable CRT effects entirely (for preference or accessibility)

### Boot sequence
- **ASCII art: SHADOWRUN wordmark** — large ASCII art spelling out "SHADOWRUN" at the top of the login screen
- **Tone: runner's terminal** — "your own secure system" feel: INITIALIZING SECURE CHANNEL, RUNNER IDENT REQUIRED, etc. Personal, operational, underground. Not corporate intrusion.
- **Duration: ~4–5 seconds** — enough lines to tell a story, still snappy
- **Skip: click or keypress** — any click or keypress skips the boot sequence immediately and shows the login form

### Glitch effects
- **Scope: buttons + room list items + section headers** — broadest interactive coverage; navigation and headers all glitch
- **Style: combined** — chromatic aberration (red/cyan RGB channel split) + horizontal scan displacement together; full cyberpunk effect
- **Duration: 300–400ms** — noticeable but not lingering per trigger
- **Ambient glitches: yes** — rare, unprompted glitches on random elements every 30–60 seconds; like the matrix showing through

### Sound stubs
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

</decisions>

<specifics>
## Specific Ideas

- The boot sequence should feel like jacking into YOUR system, not breaking into someone else's — operational, professional underground runner aesthetic
- The CRT toggle matters: the group uses this regularly and some may prefer reading without scanlines
- Glitch on room list items makes navigation feel like jumping between network nodes — deliberate choice
- Ambient glitches ("the matrix showing through") adds ambient unease without requiring user interaction

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 06-cyberpunk-aesthetic*
*Context gathered: 2026-02-22*

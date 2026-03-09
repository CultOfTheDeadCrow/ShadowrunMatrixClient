---
phase: 09-runner-dossier
plan: 02
subsystem: ui
tags: [react, portal, zustand, matrix-js-sdk, css, avatar-upload, modal]

requires:
  - phase: 09-runner-dossier/09-01
    provides: profile.ts (setDisplayName, setAvatarUrl, setRunnerDossier, getRunnerDossier), dossier-store.ts (useDossierStore)
  - phase: 07-media-foundation
    provides: uploadMedia, mxcToHttp, useAuthenticatedBlobUrl from media.ts

provides:
  - DossierModal.tsx: ReactDOM.createPortal overlay at z-index 10001, view/edit mode, own vs other-user distinction
  - AvatarEditor.tsx: local pre-upload preview (URL.createObjectURL), uploadMedia flow, confirm/cancel
  - dossier.css: full terminal-aesthetic styles for modal overlay, panel, avatar, fields, inputs, buttons

affects:
  - 09-03 (MemberPanel trigger — imports DossierModal or useDossierStore to open)
  - 09-04 (StatusBar self-edit trigger — same pattern)

tech-stack:
  added: []
  patterns:
    - "ReactDOM.createPortal to document.body for modal overlays above all z-index layers"
    - "Dual avatar URL pattern: URL.createObjectURL for pre-upload local preview; useAuthenticatedBlobUrl for existing Matrix avatars"
    - "pendingAvatarMxcUri: avatar upload resolves independently before Save; mxc URI held in state"
    - "isSelf = userId === client.getUserId() gates edit mode and custom field display"
    - "AvatarViewOnly inner component reuses mxcToHttp + useAuthenticatedBlobUrl for read-only avatar display"

key-files:
  created:
    - src/components/dossier/DossierModal.tsx
    - src/components/dossier/AvatarEditor.tsx
    - src/styles/dossier.css
  modified: []

key-decisions:
  - "ReactDOM.createPortal renders dossier at z-index 10001 — above Lightbox (10000), glitch-flash (9999), CRT scanlines (9998)"
  - "AvatarViewOnly inner component avoids prop-drilling mxcToHttp/useAuthenticatedBlobUrl down from parent"
  - "Custom fields (handle, role, bio) shown only when non-empty in view mode; other-user view shows display name + avatar only"
  - "dossier.css import in DossierModal.tsx (component-local import, not App.tsx global)"

patterns-established:
  - "Modal portal pattern: createPortal → .dossier-overlay (fixed, z-index 10001) with backdrop click close"
  - "Cyberpunk field labels: // IDENTITY, // HANDLE, // ROLE, // BIO — monospace terminal prefix style"
  - "Avatar editor lifecycle: click wrapper → hidden file input → local preview → Confirm → upload → onAvatarReady(mxcUri)"

requirements-completed: [PROF-02, PROF-03, PROF-04]

duration: ~2min
completed: 2026-02-24
---

# Phase 9 Plan 02: DossierModal and AvatarEditor Summary

**ReactDOM.createPortal identity card modal at z-index 10001 with cyberpunk CSS, dual avatar URL handling (local preview + authenticated Matrix media), and view/edit mode gated by isSelf check**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-02-24T12:00:41Z
- **Completed:** 2026-02-24T12:04:05Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Created `DossierModal.tsx`: portal modal with Escape key + backdrop click close, view mode for all users, edit mode exclusive to own profile (isSelf check), Zustand close wired to onClose prop, useGlitchHover on EDIT/SAVE/CANCEL buttons
- Created `AvatarEditor.tsx`: file picker via hidden input + ref, URL.createObjectURL for instant local preview, Confirm/Cancel flow, uploadMedia progress callback (0-1 range), onAvatarReady(mxcUri) fires after upload success
- Created `dossier.css`: 311 lines of terminal-aesthetic styles — overlay backdrop blur, green glow box-shadow on panel, hover-reveal edit overlay on avatar wrapper, all required CSS classes per plan spec

## Task Commits

1. **Task 1: Create DossierModal.tsx and AvatarEditor.tsx** - `8a778b9` (feat)
2. **Task 2: Create src/styles/dossier.css** - `3c9c721` (feat)

## Files Created/Modified

- `src/components/dossier/DossierModal.tsx` - Portal modal with view/edit mode, profile loading (own: getUser() sync; other: getProfileInfo() async), save handler, Escape key close
- `src/components/dossier/AvatarEditor.tsx` - Avatar upload editor with local preview, upload progress, confirm/cancel, cleanup on unmount
- `src/styles/dossier.css` - Full CSS: overlay (z-index 10001), panel, header, avatar-section + hover edit overlay, fields, inputs, textarea, footer buttons, error/loading states

## Decisions Made

- `ReactDOM.createPortal` renders at `document.body` — keeps modal above all z-index layers including CRT scanlines (9998) and Lightbox (10000)
- `AvatarViewOnly` inner component for read-only avatar display — avoids prop drilling `mxcToHttp`/`useAuthenticatedBlobUrl` into the parent component's render path
- Custom fields (handle, role, bio) hidden entirely in view mode when empty via `{isSelf && dossier.handle && ...}` — zero empty label/blank space rendered
- Other-user view shows only display name and avatar — account_data is private; custom fields are not accessible from other users' profiles (deferred to v1.2+)
- `dossier.css` imported in `DossierModal.tsx` (component-local) rather than `App.tsx` (global) — keeps style dependency co-located with component

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `DossierModal` and `AvatarEditor` are complete and ready for integration
- Phase 09-03 (MemberPanel trigger): import `useDossierStore` from `@/stores/dossier-store` and call `open(userId)` on member click — `DossierModal` renders via `isOpen`/`targetUserId` from store
- Phase 09-04 (StatusBar self-edit): same store pattern — call `open(selfId)` on avatar/name click in status bar
- No blockers

## Self-Check: PASSED

- FOUND: src/components/dossier/DossierModal.tsx
- FOUND: src/components/dossier/AvatarEditor.tsx
- FOUND: src/styles/dossier.css
- FOUND: commit 8a778b9
- FOUND: commit 3c9c721

---
*Phase: 09-runner-dossier*
*Completed: 2026-02-24*

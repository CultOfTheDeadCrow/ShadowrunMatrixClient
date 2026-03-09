---
phase: 07-media-foundation
plan: "04"
subsystem: media
tags: [media, verification, e2e, image, upload, lightbox, clipboard, file-picker]

# Dependency graph
requires:
  - phase: 07-01
    provides: uploadMedia, mxcToHttp with authenticated MXC resolution
  - phase: 07-02
    provides: MediaImage, MediaFile timeline components, lightbox, authenticated blob URL rendering
  - phase: 07-03
    provides: MessageComposer attachment state machine, file picker, clipboard paste, drag-drop
provides:
  - Human end-to-end sign-off on all 5 MEDIA requirements
  - Confirmed: clipboard paste → inline image in timeline
  - Confirmed: file picker → inline image or file download block in timeline
  - Confirmed: authenticated media fetch (no 401, no broken images)
  - Confirmed: lightbox opens on image click
  - Confirmed: no regressions on text messages
  - Bug fix: own m.image/m.file events pass through sender filter
  - Bug fix: media fetched with auth token and served via blob URL
  - Bug fix: download URL fallback when no dimensions, double placeholder removed
affects: [phase 8 message management, phase 9 dossier avatar, any future media work]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - sender-filter-exemption for own media events (check msgtype before filter)
    - blob-URL-auth-fetch for MXC media (fetch with Authorization header, createObjectURL)

key-files:
  created: []
  modified:
    - src/hooks/useRoomTimeline.ts
    - src/components/chat/MediaAttachment.tsx

key-decisions:
  - "Own m.image/m.file events must bypass the sender filter — sender filter was designed for m.text deduplication, not media events"
  - "Media fetched via fetch() with Authorization header then served as blob URLs — avoids browser sending credentials to MXC endpoint which ignores cookies"
  - "Download URL fallback (no w/h) used when media info lacks dimensions — prevents broken aspect-ratio CSS"

patterns-established:
  - "Sender filter exception: check event msgtype before applying sender dedup filter — own media events must always render"
  - "Authenticated blob URL pattern: fetch(mxcHttpUrl, { headers: { Authorization } }) then URL.createObjectURL() — required for Synapse 1.146+ authenticated media endpoints"

requirements-completed: [MEDIA-01, MEDIA-02, MEDIA-03, MEDIA-04, MEDIA-05]

# Metrics
duration: human-verify
completed: 2026-02-23
---

# Phase 7 Plan 04: End-to-End Media Verification Summary

**All 5 MEDIA requirements verified by user: clipboard paste, file picker, authenticated inline images, upload progress bar, lightbox — plus 3 auth/rendering bug fixes discovered during verification.**

## Performance

- **Duration:** Human verification session
- **Started:** 2026-02-23
- **Completed:** 2026-02-23
- **Tasks:** 1 (checkpoint:human-verify)
- **Files modified:** 2 (bug fixes during verification)

## Accomplishments

- User verified all 8 test scenarios: clipboard paste → inline image, file picker → download block, authenticated media (no 401), lightbox open/close, no text message regressions
- Three bugs discovered and fixed during verification: sender filter dropping own media events, missing auth token on media fetch, placeholder rendering issues
- All 5 MEDIA requirements (MEDIA-01 through MEDIA-05) confirmed satisfied end-to-end
- Phase 7 Media Foundation complete

## Task Commits

This plan is a human verification checkpoint. Bug fixes committed during verification:

1. **fix(07): let own m.image/m.file events through timeline sender filter** - `9b9aac4` (fix)
2. **fix(07): fetch media with auth token, serve via blob URL** - `ae77f39` (fix)
3. **fix(07): use download URL when no dimensions; fix double placeholder** - `1165dba` (fix)

## Files Created/Modified

- `src/hooks/useRoomTimeline.ts` - Fixed sender filter to pass own m.image/m.file events; fixed double placeholder rendering
- `src/components/chat/MediaAttachment.tsx` - Switched to fetch with Authorization header + blob URL for authenticated media display; added download URL fallback when image dimensions missing

## Decisions Made

1. **Sender filter exemption for media:** The existing sender filter in `useRoomTimeline` was designed to deduplicate optimistic m.text messages. It also blocked own m.image/m.file events from rendering. Fixed by checking `msgtype` before applying the filter — media events always pass through.

2. **Blob URL auth fetch pattern:** Browser `<img src="https://...">` requests do not send the Matrix Authorization header needed for Synapse 1.146+ authenticated media. Fixed by fetching the resolved MXC HTTP URL with `fetch(..., { headers: { Authorization: 'Bearer ...' } })` and then passing `URL.createObjectURL(blob)` as the image src.

3. **Download URL fallback:** When `mediaInfo.w`/`mediaInfo.h` are absent, the aspect-ratio CSS placeholder breaks. Fixed by falling back to the plain HTTP download URL, which still displays correctly without pre-reserved dimensions.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Own m.image/m.file events blocked by sender filter**
- **Found during:** Task 1 (end-to-end verification — Test 1, clipboard paste)
- **Issue:** After sending an image, it did not appear in the timeline. The `useRoomTimeline` sender filter was returning early for all events from the local user, including media events, because it was designed only for text deduplication.
- **Fix:** Added msgtype check before the sender filter — events where `msgtype === 'm.image'` or `msgtype === 'm.file'` bypass the filter and are always added to the timeline.
- **Files modified:** src/hooks/useRoomTimeline.ts
- **Verification:** Clipboard paste image appeared inline in timeline after fix
- **Committed in:** 9b9aac4

**2. [Rule 1 - Bug] Media requests returning 401 — missing auth token in image fetch**
- **Found during:** Task 1 (end-to-end verification — Test 8, network tab check)
- **Issue:** `<img src="https://matrix-host/_matrix/media/v3/download/...">` requests returned 401 because browser `<img>` tags do not send the Matrix `Authorization: Bearer` header. Synapse 1.146+ requires authentication on all media endpoints.
- **Fix:** Replaced `<img src={httpUrl}>` with a `useEffect` that fetches the URL with the Authorization header, creates a blob URL, and passes that as the `src`. Blob URL is revoked on component unmount.
- **Files modified:** src/components/chat/MediaAttachment.tsx
- **Verification:** Network tab showed 200 responses; images rendered correctly
- **Committed in:** ae77f39

**3. [Rule 1 - Bug] Double placeholder rendered; broken aspect-ratio when no dimensions**
- **Found during:** Task 1 (end-to-end verification — image rendering edge cases)
- **Issue:** (a) A loading placeholder was rendered both by the attachment preview and the timeline component, causing visual duplication. (b) When `mediaInfo.w`/`mediaInfo.h` were absent the CSS `aspect-ratio` property was set to `NaN/NaN`, breaking layout.
- **Fix:** Removed duplicate placeholder logic. Added a fallback to use the plain download URL path when dimensions are missing so the aspect-ratio rule is skipped entirely.
- **Files modified:** src/components/chat/MediaAttachment.tsx
- **Verification:** Single placeholder shown, image renders without layout glitch
- **Committed in:** 1165dba

---

**Total deviations:** 3 auto-fixed (3 bugs found during human verification)
**Impact on plan:** All three bugs were directly caused by the Phase 7 implementation interacting with Synapse's authenticated media requirement. No scope creep — all fixes are within the media rendering surface.

## Issues Encountered

All issues were the three bugs documented above. All resolved before user sign-off.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 7 Media Foundation is complete — all 5 MEDIA requirements satisfied
- Phase 8 Message Management can proceed: useRoomTimeline hook is now known to have the sender-filter issue for edit/redaction events (documented in STATE.md pre-phase context)
- Phase 9 Runner Dossier can proceed: `uploadMedia()` and `mxcToHttp()` from media.ts are available for avatar uploads
- Authenticated blob URL pattern is established and documented for any future media rendering

## Self-Check: PASSED

- src/hooks/useRoomTimeline.ts — FOUND (modified)
- src/components/chat/MediaAttachment.tsx — FOUND (modified)
- 07-04-SUMMARY.md — FOUND
- commit 9b9aac4 — FOUND
- commit ae77f39 — FOUND
- commit 1165dba — FOUND

---
*Phase: 07-media-foundation*
*Completed: 2026-02-23*

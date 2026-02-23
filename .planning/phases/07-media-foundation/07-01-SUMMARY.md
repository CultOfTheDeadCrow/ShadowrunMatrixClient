---
phase: 07-media-foundation
plan: "01"
subsystem: media
tags: [media, upload, mxc, types, matrix-sdk]
dependency_graph:
  requires: []
  provides: [uploadMedia, mxcToHttp, getImageInfo, sendImageMessage, sendFileMessage, DisplayMessage-media-fields]
  affects: [all Phase 7 plans, any component rendering or uploading media]
tech_stack:
  added: []
  patterns: [mxc-uri-wrapper, authenticated-media-url-resolution, file-upload-primitive]
key_files:
  created:
    - src/lib/matrix/media.ts
  modified:
    - src/types/matrix.d.ts
decisions:
  - "mxcToHttp() always passes useAuthentication: true as 7th arg — Synapse 1.146+ requires authenticated media endpoints; direct SDK calls forbidden"
  - "UploadProgress re-exported from media.ts (not re-used from SDK) — clean public API, avoids SDK coupling at call sites"
  - "sendImageMessage/sendFileMessage placed in media.ts alongside upload primitive — single module owns all MXC operations"
metrics:
  duration: 56 sec
  completed: 2026-02-23
  tasks: 2
  files: 2
---

# Phase 7 Plan 01: Media Foundation Summary

Media upload primitive and type-safe DisplayMessage extension giving every Phase 7 plan a shared MXC URI foundation with authenticated URL resolution enforced at the wrapper level.

## What Was Built

**`src/lib/matrix/media.ts`** — Single source of truth for all MXC operations:
- `uploadMedia(file, onProgress?, abortController?)` — uploads to Matrix content repo, validates `mxc://` URI before returning
- `mxcToHttp(mxcUri, width?, height?)` — always passes `useAuthentication: true` as 7th param to `mxcUrlToHttp()`; returns `null` if client uninitialized
- `getImageInfo(file)` — resolves image dimensions via `HTMLImageElement` + `URL.createObjectURL`, revokes URL after read
- `sendImageMessage(roomId, file, mxcUri)` — sends `m.image` event with full `info` object (mimetype, size, w, h)
- `sendFileMessage(roomId, file, mxcUri)` — sends `m.file` event with mimetype and size
- `MAX_UPLOAD_SIZE_BYTES` — 50 MB constant
- `UploadProgress` interface — `{ loaded: number; total: number }`

**`src/types/matrix.d.ts`** — Extended with:
- `MessageType` type alias: `'m.text' | 'm.image' | 'm.file' | 'm.notice'`
- `DisplayMessage` gains 4 optional fields: `msgtype`, `mediaUrl`, `mediaInfo`, `fileName`

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Create media.ts upload primitive | f813220 | src/lib/matrix/media.ts |
| 2 | Extend DisplayMessage with media fields | 30b484d | src/types/matrix.d.ts |

## Decisions Made

1. `mxcToHttp()` always passes `useAuthentication: true` — Synapse 1.146+ enforces authenticated media (Jan 2026). Direct `client.mxcUrlToHttp()` calls forbidden throughout codebase; all consumers use this wrapper.

2. `UploadProgress` re-exported from `media.ts` — cleaner public API; callers import from one module rather than reaching into SDK internals.

3. `sendImageMessage` and `sendFileMessage` co-located with upload primitive — single module boundary for all MXC operations makes auditing and enforcement straightforward.

## Verification

- `npx tsc --noEmit` exits 0 — zero TypeScript errors
- 7 exports confirmed in media.ts: `MAX_UPLOAD_SIZE_BYTES`, `UploadProgress`, `uploadMedia`, `mxcToHttp`, `getImageInfo`, `sendImageMessage`, `sendFileMessage`
- 5 lines in matrix.d.ts match `msgtype|mediaUrl|mediaInfo|fileName|MessageType`
- `true   // useAuthentication — CRITICAL` comment confirmed in mxcToHttp() body
- All existing DisplayMessage fields (`id`, `body`, `formattedBody`, `sender`, `senderName`, `timestamp`, `status`, `isOptimistic`, `error`) unchanged

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check: PASSED

- src/lib/matrix/media.ts — FOUND
- src/types/matrix.d.ts — FOUND
- 07-01-SUMMARY.md — FOUND
- commit f813220 — FOUND
- commit 30b484d — FOUND

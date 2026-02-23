# Phase 7: Media Foundation - Context

**Gathered:** 2026-02-23
**Status:** Ready for planning

<domain>
## Phase Boundary

Upload images and files via the message composer and render them in the chat timeline. This phase establishes the media upload primitive (`lib/matrix/media.ts`) and the composer + timeline UI for sharing content. Message editing/deletion, profiles, and admin are separate phases.

</domain>

<decisions>
## Implementation Decisions

### Composer UX
- Attachment button (paperclip/attach icon) in the composer toolbar opens a file picker
- Clipboard paste also works for images (paste event on composer)
- Drag-and-drop onto the chat window triggers an upload drop zone
- After selecting/pasting, an inline preview appears in the composer before send:
  - Images: thumbnail preview
  - Files: filename chip
- User can remove the attachment before sending
- Text and attachment go together — caption text input stays active alongside the attachment preview

### Image Display in Timeline
- Constrained thumbnail rendering: max ~300px wide, proportional height
- Loading placeholder at expected dimensions (phosphor-green bordered box) to prevent layout jump
- Subtle phosphor-green border framing on rendered images
- Glitch-on-hover treatment (same pattern as other interactive elements — `useGlitchHover`)
- Clicking an image opens a lightbox / full-screen overlay with a close button

### Upload Feedback
- Terminal-style progress bar in the composer preview area while uploading: `[UPLOADING... ████░░ 73%]`
- Cancel button (`[×]` or `[ABORT]`) in the attachment preview to cancel in-progress upload
- On failure: error shown in the composer preview (`[UPLOAD FAILED]`) with a retry option — no message is sent until upload succeeds

### File Attachment Presentation
- Timeline layout: phosphor-green bordered block with monospace font
  - Format: `[ ▶ filename.pdf  2.4 MB  DOWNLOAD ]`
- Filename + file size + download link (no type icon needed)
- Download link forces a browser download (not open-in-tab)
- Client-side size limit enforced before upload starts — show an error if the file exceeds the limit (warn user rather than letting Synapse silently reject)

### Claude's Discretion
- Exact client-side size limit value (match Synapse's `max_upload_size` from homeserver config or use a sensible default like 50MB)
- Lightbox implementation details (CSS overlay vs portal, close on click-outside)
- Exact drag-and-drop drop zone visual treatment
- How the attachment button integrates with the existing composer layout without disrupting the CRT aesthetic

</decisions>

<specifics>
## Specific Ideas

- Progress bar style matches the terminal aesthetic: `[UPLOADING... ████░░ 73%]` — block characters, not a CSS bar
- File attachment block styled like a terminal file listing — bordered, monospace, all caps for action label `DOWNLOAD`
- Images get the same `useGlitchHover` treatment as other interactive elements (buttons, room list items)

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 07-media-foundation*
*Context gathered: 2026-02-23*

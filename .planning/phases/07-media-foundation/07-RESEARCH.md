# Phase 7: Media Foundation - Research

**Researched:** 2026-02-23
**Domain:** Matrix media upload, MXC URI rendering, upload progress UI, clipboard/drag-and-drop input, file attachment display
**Confidence:** HIGH — SDK methods verified against installed `matrix-js-sdk@41.0.0-rc.0` type definitions (direct inspection); authenticated media pattern confirmed via Context7 official README; pitfalls verified via upstream milestone research

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Composer UX**
- Attachment button (paperclip/attach icon) in the composer toolbar opens a file picker
- Clipboard paste also works for images (paste event on composer)
- Drag-and-drop onto the chat window triggers an upload drop zone
- After selecting/pasting, an inline preview appears in the composer before send:
  - Images: thumbnail preview
  - Files: filename chip
- User can remove the attachment before sending
- Text and attachment go together — caption text input stays active alongside the attachment preview

**Image Display in Timeline**
- Constrained thumbnail rendering: max ~300px wide, proportional height
- Loading placeholder at expected dimensions (phosphor-green bordered box) to prevent layout jump
- Subtle phosphor-green border framing on rendered images
- Glitch-on-hover treatment (same pattern as other interactive elements — `useGlitchHover`)
- Clicking an image opens a lightbox / full-screen overlay with a close button

**Upload Feedback**
- Terminal-style progress bar in the composer preview area while uploading: `[UPLOADING... ████░░ 73%]`
- Cancel button (`[×]` or `[ABORT]`) in the attachment preview to cancel in-progress upload
- On failure: error shown in the composer preview (`[UPLOAD FAILED]`) with a retry option — no message is sent until upload succeeds

**File Attachment Presentation**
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

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| MEDIA-01 | User can send an image by pasting from clipboard in the message composer | `onPaste` handler on composer textarea detects `e.clipboardData.files`; clipboard image is a `File` object; upload via `client.uploadContent()` then `sendImageMessage()` |
| MEDIA-02 | User can send an image by selecting a file via the file picker | Hidden `<input type="file" accept="image/*">` triggered via ref from attachment button; same upload path as MEDIA-01 |
| MEDIA-03 | Sent images render inline in the chat timeline | `DisplayMessage.msgtype='m.image'` branch in `MessageItem`; `mxcUrlToHttp(url, ..., true)` with `useAuthentication: true`; constrained `<img>` with max-width 300px; loading placeholder to prevent layout jump |
| MEDIA-04 | User can send a file attachment from the message composer | File picker with `accept="*/*"`; upload via `client.uploadContent()`; send with `msgtype: 'm.file'`; same composer flow as MEDIA-02 |
| MEDIA-05 | Sent file attachments display as a download link with filename and file size | `DisplayMessage.msgtype='m.file'` branch in `MessageItem`; render terminal-styled block with `<a href={mxcToHttp(...)} download>`; format file size for display |
</phase_requirements>

---

## Summary

Phase 7 establishes the media upload primitive (`lib/matrix/media.ts`) and extends both the message composer and timeline renderer to support image and file sharing. The Matrix protocol uses a two-step flow: upload binary to the content repository (`/_matrix/media/v3/upload`) which returns an `mxc://` URI, then send a room event referencing that URI. The matrix-js-sdk wraps both steps.

The single most critical implementation detail for this phase is authenticated media. Synapse 1.139+ (enforced since January 2026 in v1.146) requires all media requests to include an `Authorization: Bearer` header. The SDK's `mxcUrlToHttp()` produces an authenticated URL only when called with `useAuthentication: true` as the seventh parameter. Any `<img src>` or `<a href>` using an unauthenticated URL will produce a 404 in this project's Synapse environment. All MXC-to-HTTP resolution in this codebase MUST use this flag.

The composer changes are additive — a hidden file input, paste handler, and local upload state (idle/uploading/error/preview) layer on top of the existing text composer without disrupting its layout. Upload state is entirely local component state in `MessageComposer`; no new Zustand store is needed for Phase 7. The `DisplayMessage` type needs new optional fields (`msgtype`, `mediaUrl`, `mediaInfo`, `fileName`) and `loadInitialTimeline` plus `useRoomTimeline` need to correctly map media events — no architectural rewiring is required.

**Primary recommendation:** Create `lib/matrix/media.ts` with `uploadMedia()` and `mxcToHttp()` as the foundation first. Build rendering before uploading (see existing images from other clients), then wire up composer upload. This order allows validation at each step.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| matrix-js-sdk | `^41.0.0-rc.0` (installed) | `uploadContent()`, `sendImageMessage()`, `sendEvent()`, `mxcUrlToHttp()` | All required media APIs are present; no upgrade needed |
| React 19 | `^19.2.4` (installed) | Composer state, conditional rendering, event handlers | Existing stack |
| TypeScript 5.9 | `^5.9.3` (installed) | Type safety for media event content, upload response | Existing stack |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Native File API | browser built-in | `File`, `FileReader`, `Image` objects for client-side info extraction | Extracting image dimensions before upload; size validation |
| Native AbortController | browser built-in | Cancelling in-progress uploads | Pass as `UploadOpts.abortController` to `client.uploadContent()` |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Native `<input type="file">` + `onPaste` | `react-dropzone` | react-dropzone adds ~50KB for 8 users; native is sufficient and fights no aesthetic |
| `client.uploadContent()` with `AbortController` | `tus-js-client` | Resumable uploads unnecessary for typical chat file sizes (<50MB); SDK handles auth/progress natively |
| Local component state for upload progress | Zustand media store | Upload is transient per-send UI state; no cross-component sharing needed; local state is the right scope |

**Installation:** No new NPM packages required for Phase 7.

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── lib/matrix/
│   └── media.ts              [NEW] — uploadMedia(), mxcToHttp() primitives
├── components/chat/
│   ├── MessageComposer.tsx   [MODIFIED] — file attach, paste, drag-drop, upload progress
│   ├── MessageItem.tsx       [MODIFIED] — branch on msgtype for media rendering
│   └── MediaAttachment.tsx   [NEW] — inline image + file download block components
├── styles/
│   └── media.css             [NEW] — image constraints, file block, lightbox, progress bar
└── types/
    └── matrix.d.ts           [MODIFIED] — extend DisplayMessage with media fields
```

### Pattern 1: Media Upload Primitive (`lib/matrix/media.ts`)

**What:** A thin wrapper over the SDK that provides `uploadMedia()` and `mxcToHttp()` as the single source of truth for all MXC operations — used by both Phase 7 (chat media) and Phase 9 (avatar upload).

**When to use:** Any time a File or Blob needs to be uploaded to the Matrix content repository, or any MXC URI needs to be converted to an HTTP URL for rendering.

```typescript
// Source: matrix-js-sdk official README (Context7 verified)
// + node_modules/matrix-js-sdk/lib/client.d.ts line ~1852

import { getMatrixClient } from '@/lib/matrix/client'

export interface UploadProgress {
  loaded: number
  total: number
}

export async function uploadMedia(
  file: File,
  onProgress?: (progress: UploadProgress) => void,
  abortController?: AbortController
): Promise<string> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const result = await client.uploadContent(file, {
    type: file.type || 'application/octet-stream',
    name: file.name,
    progressHandler: onProgress,
    abortController,
  })

  // Validate MXC URI — wrong property would silently produce broken events
  const { content_uri } = result
  if (!content_uri || !content_uri.startsWith('mxc://')) {
    throw new Error(`Upload returned invalid MXC URI: ${content_uri}`)
  }

  return content_uri
}

export function mxcToHttp(
  mxcUri: string,
  width?: number,
  height?: number
): string | null {
  const client = getMatrixClient()
  if (!client) return null

  // useAuthentication: true is REQUIRED for Synapse 1.139+ (enforced 1.146+)
  // Source: matrix-js-sdk README + MSC3916 authenticated media spec
  return client.mxcUrlToHttp(
    mxcUri,
    width,
    height,
    'scale',
    false,
    true,   // allowRedirects
    true    // useAuthentication — CRITICAL, never omit
  )
}
```

### Pattern 2: Image Info Extraction Before Upload

**What:** Read image dimensions from the File/Blob on the client before uploading, so the `m.image` event includes a full `info` object. Required for correct inline rendering and preventing layout shift.

**When to use:** Whenever an image file is selected, pasted, or dropped — before calling `uploadMedia()`.

```typescript
// Source: pitfalls research — missing info fields break inline display in well-behaved clients

export async function getImageInfo(
  file: File
): Promise<{ w: number; h: number; mimetype: string; size: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({
        w: img.naturalWidth,
        h: img.naturalHeight,
        mimetype: file.type || 'application/octet-stream',
        size: file.size,
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read image dimensions'))
    }
    img.src = objectUrl
  })
}
```

### Pattern 3: Extended `DisplayMessage` Type

**What:** Extend the existing `DisplayMessage` interface with optional media fields. Using optional fields maintains backward compatibility — all existing text message code continues to work unchanged.

```typescript
// Extend src/types/matrix.d.ts — add ONLY what Phase 7 needs

export type MessageType = 'm.text' | 'm.image' | 'm.file' | 'm.notice'

export interface DisplayMessage {
  id: string
  body: string
  formattedBody?: string
  sender: string
  senderName: string
  timestamp: number
  status: MessageStatus
  isOptimistic: boolean
  error?: string
  // Phase 7 additions:
  msgtype?: MessageType        // undefined = treat as 'm.text'
  mediaUrl?: string            // mxc:// URI — resolve to HTTP at render time
  mediaInfo?: {
    w?: number
    h?: number
    size?: number
    mimetype?: string
  }
  fileName?: string            // original filename for m.file display
}
```

### Pattern 4: Extending `loadInitialTimeline` for Media Events

**What:** The existing `loadInitialTimeline` in `messaging.ts` already filters `event.getType() === 'm.room.message'` — this catches `m.image` and `m.file` events too. Extend the mapping logic to populate the new `DisplayMessage` media fields.

**When to use:** Phase 7 only needs to handle the media mapping branch. Future phases (8) will add the `m.replace` filtering on top.

```typescript
// Extend messaging.ts loadInitialTimeline — media event mapping
// Source: matrix-js-sdk @types/media.d.ts — m.image, m.file content shapes

.map((event) => {
  const content = event.getContent()
  const sender = event.getSender() || 'Unknown'
  const member = room.getMember(sender)
  const senderName = member?.name || sender
  const msgtype = content.msgtype as MessageType | undefined

  const base = {
    id: event.getId() || `temp_${Date.now()}`,
    body: content.body || '',
    formattedBody: content.formatted_body,
    sender,
    senderName,
    timestamp: event.getTs(),
    status: 'sent' as const,
    isOptimistic: false,
    msgtype: msgtype || 'm.text',
  }

  if (msgtype === 'm.image' || msgtype === 'm.file') {
    return {
      ...base,
      mediaUrl: content.url as string | undefined,   // mxc:// URI
      mediaInfo: content.info as DisplayMessage['mediaInfo'],
      fileName: content.body,  // body = filename for file events
    }
  }

  return base
})
```

### Pattern 5: Composer Upload State Machine

**What:** Local state in `MessageComposer` tracks the attachment lifecycle — preview before send, upload progress during transfer, error recovery.

**When to use:** Entirely within `MessageComposer.tsx` — no store needed.

```typescript
// Local state shape for attachment handling in MessageComposer

type AttachmentState =
  | { phase: 'idle' }
  | { phase: 'preview'; file: File; objectUrl: string; isImage: boolean }
  | { phase: 'uploading'; file: File; objectUrl: string; isImage: boolean; progress: number; abortController: AbortController }
  | { phase: 'error'; file: File; objectUrl: string; isImage: boolean; errorMsg: string }

// Key behaviors:
// - 'preview': show thumbnail (images) or filename chip (files), [×] to remove
// - 'uploading': show progress bar [UPLOADING... ████░░ 73%], disable text input send, show [ABORT]
// - 'error': show [UPLOAD FAILED] with retry option
// - Transition to 'idle' on successful upload + event send OR on remove
// - Text input remains active during 'preview' — caption text goes with attachment
// - ONLY block send during 'uploading' phase, not during 'preview'
```

### Pattern 6: Terminal-Style Progress Bar (Block Characters)

**What:** Render upload progress using Unicode block characters as specified in the design, not a CSS progress element.

```typescript
// In MessageComposer — render progress bar during upload

function renderProgressBar(percent: number, width = 12): string {
  const filled = Math.round((percent / 100) * width)
  const empty = width - filled
  const bar = '█'.repeat(filled) + '░'.repeat(empty)
  return `[UPLOADING... ${bar} ${percent}%]`
}

// Renders as: [UPLOADING... ████████░░░░ 67%]
```

### Pattern 7: `useRoomTimeline` Extension for Media Events

**What:** The existing `useRoomTimeline` already handles `m.room.message` events. Extend the message creation in `handleTimeline` to map media fields when `msgtype` is `m.image` or `m.file`.

**Important:** Phase 7 does NOT need to add `m.replace` filtering or `RoomEvent.Redaction` handling — those belong to Phase 8. Only add media field mapping.

```typescript
// Extend useRoomTimeline handleTimeline — add media fields when building DisplayMessage

const msgtype = event.getContent().msgtype as MessageType | undefined

const msg: DisplayMessage = {
  id: eventId,
  body: event.getContent().body || '',
  formattedBody: event.getContent().formatted_body,
  sender,
  senderName,
  timestamp: event.getTs(),
  status: 'sent',
  isOptimistic: false,
  msgtype: msgtype || 'm.text',
  // Media fields (only populated for m.image / m.file):
  ...(msgtype === 'm.image' || msgtype === 'm.file'
    ? {
        mediaUrl: event.getContent().url as string | undefined,
        mediaInfo: event.getContent().info,
        fileName: event.getContent().body,
      }
    : {}),
}
```

### Pattern 8: MediaAttachment Component Rendering

**What:** Separate rendering logic for media events into a `MediaAttachment` component (or inline branches in `MessageItem`). Apply `useGlitchHover` to images per design decision.

```typescript
// In MessageItem.tsx — branch on msgtype

if (message.msgtype === 'm.image' && message.mediaUrl) {
  const httpUrl = mxcToHttp(message.mediaUrl)
  return <MediaImage httpUrl={httpUrl} info={message.mediaInfo} onClick={openLightbox} />
}

if (message.msgtype === 'm.file' && message.mediaUrl) {
  const httpUrl = mxcToHttp(message.mediaUrl)
  return <MediaFile httpUrl={httpUrl} fileName={message.fileName} info={message.mediaInfo} />
}

// Existing Markdown render for m.text / undefined:
return <Markdown ...>{message.body}</Markdown>
```

```typescript
// MediaImage component — useGlitchHover on the image wrapper

export function MediaImage({ httpUrl, info, onClick }) {
  const glitch = useGlitchHover(350)
  const [loaded, setLoaded] = useState(false)

  return (
    <div
      className="media-image-wrapper"
      data-text=""  // glitch hook reads textContent; empty for image wrapper
      onClick={onClick}
      {...glitch}
    >
      {/* Loading placeholder — prevents layout jump (uses info.w/h aspect ratio) */}
      {!loaded && (
        <div
          className="media-image-placeholder"
          style={{
            width: Math.min(info?.w ?? 300, 300),
            aspectRatio: info?.w && info?.h ? `${info.w}/${info.h}` : '16/9',
          }}
        />
      )}
      {httpUrl && (
        <img
          src={httpUrl}
          className={`media-image ${loaded ? 'media-image-loaded' : ''}`}
          style={{ maxWidth: '300px', display: loaded ? 'block' : 'none' }}
          onLoad={() => setLoaded(true)}
          alt={/* caption or filename */}
        />
      )}
      {!httpUrl && <span className="media-error">[IMAGE UNAVAILABLE]</span>}
    </div>
  )
}
```

```typescript
// MediaFile component — terminal-styled download block

export function MediaFile({ httpUrl, fileName, info }) {
  const sizeStr = info?.size ? formatFileSize(info.size) : ''

  return (
    <div className="media-file-block">
      {httpUrl ? (
        <a href={httpUrl} download={fileName} className="media-file-download">
          [ ▶ {fileName}  {sizeStr}  DOWNLOAD ]
        </a>
      ) : (
        <span className="media-error">[ FILE UNAVAILABLE ]</span>
      )}
    </div>
  )
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
```

### Anti-Patterns to Avoid

- **Using `mxc://` URI directly in `<img src>`:** Browsers cannot fetch `mxc://` scheme. Image renders blank. Always call `mxcToHttp()` first, null-guard the result.
- **Calling `mxcUrlToHttp()` without `useAuthentication: true`:** Returns an unauthenticated URL. Synapse 1.146+ returns 404. Broken images with no JS error. The `mxcToHttp()` wrapper in `lib/matrix/media.ts` enforces this — use the wrapper everywhere.
- **Not validating `content_uri` after upload:** The SDK returns `{ content_uri: string }`. If the property path is wrong (old docs reference `uri` on a wrapper), the event is sent with `url: ""`. Validate `content_uri.startsWith('mxc://')` before constructing any event.
- **Skipping `info` fields on `m.image` events:** Without `info.w` / `info.h`, the loading placeholder cannot reserve space and layout jumps when images load. Populate the full info object from `getImageInfo()` before uploading.
- **Sending the message while still uploading:** The "uploading" phase must block the send action. Using a plain boolean `isUploading` can race with rapid state changes; use the explicit `AttachmentState` discriminated union instead.
- **Not cleaning up object URLs:** `URL.createObjectURL()` for previews and dimension extraction must be paired with `URL.revokeObjectURL()` — in `img.onload` for dimension extraction, and in the `useEffect` cleanup for previews.
- **Starting upload before client-side size check:** Validate `file.size <= MAX_FILE_SIZE` immediately on file selection. Show a terminal-style error (`[FILE TOO LARGE: X MB / MAX 50 MB]`) before any network request. The default should be 50MB unless Synapse config is known.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Uploading file to Matrix content repository | Custom `fetch()` to `/_matrix/media/v3/upload` | `client.uploadContent(file, opts)` | SDK handles auth headers, progress callback, abort signal, and Content-Type negotiation automatically |
| Converting MXC URI to HTTP | Custom URL construction | `client.mxcUrlToHttp(mxcUri, ..., true)` wrapped in `mxcToHttp()` | SDK knows the homeserver URL, handles thumbnail endpoints, and constructs the correct Matrix media path |
| Image dimension extraction | Canvas or FileReader pixel inspection | `new Image()` + `URL.createObjectURL()` | Native browser Image object provides `naturalWidth`/`naturalHeight` cheaply; no canvas needed |
| Upload progress UI | XMLHttpRequest with `onprogress` | `client.uploadContent()` with `progressHandler` callback | SDK already wraps XHR and provides `{ loaded, total }` progress — no custom XHR needed |
| Upload cancellation | Custom timeout or flag | `AbortController` passed as `UploadOpts.abortController` | Standard Web API; SDK handles abort gracefully |

**Key insight:** The matrix-js-sdk handles 100% of the upload and URL resolution complexity. The only application-layer work is UI state management and event content construction.

---

## Common Pitfalls

### Pitfall 1: Authenticated Media — Broken Images on Synapse 1.146+

**What goes wrong:** `mxcUrlToHttp()` called without `useAuthentication: true` returns an unauthenticated URL. Synapse 1.146+ (January 2026 enforcement) returns 404 for these endpoints. Images appear as broken icons with no JavaScript error.

**Why it happens:** The `useAuthentication` parameter defaults to `false` for backward compatibility. Developers copy older examples that omit it.

**How to avoid:** The `mxcToHttp()` wrapper in `lib/matrix/media.ts` (Pattern 1 above) always passes `true`. Use this wrapper everywhere — never call `client.mxcUrlToHttp()` directly from components or stores.

**Warning signs:** Broken image icons in timeline; 404 responses on `/_matrix/media/v3/download/` in the browser network tab.

### Pitfall 2: `content_uri` Validation Missing

**What goes wrong:** Code reads the upload result but uses the wrong property path or omits validation. Upload succeeds but event is sent with `url: ""`. Message appears in chat but no image renders.

**Why it happens:** Older SDK documentation referenced a different result shape. The current shape is `UploadResponse.content_uri: string`.

**How to avoid:** Guard immediately after upload: `if (!content_uri || !content_uri.startsWith('mxc://')) throw new Error(...)`. See Pattern 1 in `uploadMedia()`.

**Warning signs:** Images send without error but nothing renders; inspecting the event in Matrix Dev Tools shows `url: ""`.

### Pitfall 3: Missing `info` Fields Break Inline Rendering

**What goes wrong:** Sending `m.image` events without the `info` object (mimetype, size, w, h). Some Matrix clients (including custom ones like this) cannot reserve layout space without dimensions, causing layout shift. Missing fields may also prevent inline rendering in other clients.

**Why it happens:** SDK types mark all `info` subfields as optional. It is easy to omit them.

**How to avoid:** Always call `getImageInfo(file)` (Pattern 2) before uploading to extract dimensions. For file attachments, use `info.mimetype` and `info.size` at minimum.

**Warning signs:** Layout shift when images load; `info` key absent when inspecting event content.

### Pitfall 4: Object URL Leak from Preview

**What goes wrong:** `URL.createObjectURL(file)` for the composer preview is never revoked. Each file selection leaks a URL reference. Over a long session with many attachments, this accumulates.

**Why it happens:** Developers add `createObjectURL` in an event handler and forget cleanup.

**How to avoid:** Store the object URL in attachment state. Revoke it in the `useEffect` cleanup when the component unmounts or when attachment state changes to `idle`. Also revoke immediately after `getImageInfo()` completes (in the `img.onload` callback).

**Warning signs:** Memory growth in the browser over time; no immediate symptom.

### Pitfall 5: Double-Send During Upload

**What goes wrong:** If the user presses Enter while an upload is in progress, a text message sends without the attachment, or the same attachment is sent twice.

**Why it happens:** The existing `handleKeyDown` in `MessageComposer` processes Enter unconditionally.

**How to avoid:** In `handleKeyDown`, check attachment state. If state is `uploading`, block Enter entirely. If state is `preview`, send both caption text (if any) and the pending attachment together. The discriminated union `AttachmentState` makes this a simple pattern match.

### Pitfall 6: `useGlitchHover` on Image Wrapper Requires `data-text` Handling

**What goes wrong:** `useGlitchHover` reads `el.textContent` to set `data-text` before applying the `.glitch-active` class. For a wrapper `<div>` around an `<img>`, `textContent` is empty — the glitch pseudo-element `content: attr(data-text)` will render nothing.

**Why it happens:** The existing hook was designed for text elements (room list items, thread titles). Image wrappers have no text content.

**How to avoid:** For the image wrapper, set `data-text` to a static string (e.g., `"[VIEW]"` or `""`) before calling `glitch.onMouseEnter`. The CSS glitch effect still fires — it just overlays the attribute value. Alternatively, pre-set `data-text` as a static HTML attribute on the wrapper element so the hook always finds a non-null value.

### Pitfall 7: File Download Link Needs `download` Attribute to Force Browser Download

**What goes wrong:** `<a href={httpUrl}>` opens the file in a new browser tab instead of downloading it. PDFs, images, and text files are displayed inline.

**Why it happens:** Browser default for known MIME types in an anchor is to display inline when `target="_blank"` is used.

**How to avoid:** Use `<a href={httpUrl} download={fileName}>`. The `download` attribute forces a download prompt regardless of MIME type. The `download` attribute value sets the suggested filename.

**Note:** With authenticated media, the `href` is a full authenticated URL (includes access token in query params or requires `Authorization` header). If the SDK's `mxcUrlToHttp` with `useAuthentication: true` returns a URL that includes the token in the query string, the `<a download>` approach works directly in the browser. Verify the URL format from the SDK.

---

## Code Examples

Verified patterns from official and inspected sources:

### Upload File and Send Image Message

```typescript
// Source: matrix-js-sdk @types/media.d.ts + client.d.ts (direct inspection)

export async function sendImageMessage(
  roomId: string,
  file: File
): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  // Step 1: Extract dimensions (before upload, so info is ready)
  const info = await getImageInfo(file)

  // Step 2: Upload binary to content repository
  const mxcUri = await uploadMedia(file)  // validates content_uri internally

  // Step 3: Send m.image event
  await client.sendEvent(roomId, 'm.room.message', {
    msgtype: 'm.image',
    body: file.name,
    url: mxcUri,
    info: {
      mimetype: file.type || 'application/octet-stream',
      size: file.size,
      w: info.w,
      h: info.h,
    },
  })
}
```

### Upload File and Send File Attachment Event

```typescript
// Source: matrix-js-sdk @types/media.d.ts — m.file content shape

export async function sendFileMessage(
  roomId: string,
  file: File
): Promise<void> {
  const client = getMatrixClient()
  if (!client) throw new Error('Matrix client not initialized')

  const mxcUri = await uploadMedia(file)

  await client.sendEvent(roomId, 'm.room.message', {
    msgtype: 'm.file',
    body: file.name,
    url: mxcUri,
    info: {
      mimetype: file.type || 'application/octet-stream',
      size: file.size,
    },
  })
}
```

### Clipboard Paste Handler

```typescript
// onPaste on the composer textarea — extracts image files from clipboard

const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
  const files = Array.from(e.clipboardData?.files ?? [])
  const imageFile = files.find((f) => f.type.startsWith('image/'))

  if (imageFile) {
    e.preventDefault()  // don't paste raw binary into textarea
    setAttachment({ phase: 'preview', file: imageFile, objectUrl: URL.createObjectURL(imageFile), isImage: true })
  }
  // Non-image files from clipboard: ignore (no file picker for clipboard non-images)
}
```

### Drag-and-Drop Drop Zone Handler

```typescript
// onDrop on the chat window / message list container

const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
  e.preventDefault()
  setIsDragOver(false)

  const files = Array.from(e.dataTransfer.files)
  if (files.length === 0) return

  const file = files[0]  // take first file only
  const isImage = file.type.startsWith('image/')
  setAttachment({
    phase: 'preview',
    file,
    objectUrl: URL.createObjectURL(file),
    isImage,
  })
}
```

### Upload with Progress Callback

```typescript
// In MessageComposer — send attachment with progress tracking

const sendAttachment = async () => {
  if (attachment.phase !== 'preview') return

  const { file, isImage, objectUrl } = attachment
  const abortController = new AbortController()

  // Transition to uploading state
  setAttachment({
    phase: 'uploading',
    file,
    objectUrl,
    isImage,
    progress: 0,
    abortController,
  })

  try {
    const mxcUri = await uploadMedia(
      file,
      ({ loaded, total }) => {
        const percent = total > 0 ? Math.round((loaded / total) * 100) : 0
        setAttachment((prev) =>
          prev.phase === 'uploading' ? { ...prev, progress: percent } : prev
        )
      },
      abortController
    )

    // Send the event based on type
    if (isImage) {
      await sendImageMessage(roomId, file, mxcUri)
    } else {
      await sendFileMessage(roomId, file, mxcUri)
    }

    URL.revokeObjectURL(objectUrl)
    setAttachment({ phase: 'idle' })
  } catch (err) {
    if (err.name === 'AbortError') {
      URL.revokeObjectURL(objectUrl)
      setAttachment({ phase: 'idle' })
    } else {
      setAttachment((prev) =>
        prev.phase === 'uploading'
          ? { ...prev, phase: 'error', errorMsg: '[UPLOAD FAILED]' }
          : prev
      )
    }
  }
}
```

### Authenticated Media URL in `<img>`

```typescript
// Source: matrix-js-sdk README (Context7 verified)
// If the URL requires a fetch with Authorization header (not a query-param token),
// use a fetched blob URL instead of setting src directly.

// Simple approach (works if SDK encodes token in URL query params):
<img src={mxcToHttp(message.mediaUrl!) ?? ''} />

// Robust approach (for homeservers that require Authorization header):
const [blobUrl, setBlobUrl] = useState<string | null>(null)
useEffect(() => {
  if (!message.mediaUrl) return
  const httpUrl = mxcToHttp(message.mediaUrl)
  if (!httpUrl) return
  let revoked = false
  fetch(httpUrl, { headers: { Authorization: `Bearer ${accessToken}` } })
    .then((r) => r.blob())
    .then((blob) => {
      if (!revoked) setBlobUrl(URL.createObjectURL(blob))
    })
  return () => {
    revoked = true
    if (blobUrl) URL.revokeObjectURL(blobUrl)
  }
}, [message.mediaUrl])
// Use blobUrl in <img src> instead
```

**Note on authenticated media approach:** The matrix-js-sdk `mxcUrlToHttp()` with `useAuthentication: true` returns a URL that the SDK constructs to include authentication. Test whether this URL can be used directly in `<img src>` in your Synapse deployment. If the server requires an `Authorization` header (not a query-param token), `<img src>` alone will not work — a blob URL fetched with `fetch()` is required. The official SDK README demonstrates the `fetch()` approach with the `Authorization` header (Context7 source). Verify this in the first implementation task.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `mxcUrlToHttp(mxc)` without auth flag | `mxcUrlToHttp(mxc, ..., true)` with `useAuthentication: true` | Synapse 1.139 (Sept 2024), enforced 1.146 (Jan 2026) | Old approach produces 404 on all media requests on this project's Synapse |
| `client.uploadContent()` returning `{ uri }` wrapper | `client.uploadContent()` returning `UploadResponse { content_uri }` | matrix-js-sdk v21+ | `result.uri` returns undefined; must use `result.content_uri` |
| `sendImageMessage()` SDK shorthand | `sendEvent()` with full `m.image` content | SDK v41 still has `sendImageMessage` but it does not support threads | Use `sendEvent()` directly for full control over event content shape |

**Note on `sendImageMessage` shorthand:** The SDK has `client.sendImageMessage(roomId, url, info?, text?)` but the direct `sendEvent()` approach gives full control and is more explicit. Both work for non-threaded rooms. The research confirmed `sendImageMessage` exists in SDK v41 at `client.d.ts` line 1494, but the direct `sendEvent` with full content is recommended for this project's text rooms (no thread context here).

---

## Open Questions

1. **Does `mxcUrlToHttp(..., true)` produce a URL usable directly in `<img src>` on this Synapse deployment?**
   - What we know: The SDK constructs an authenticated URL. Some homeservers encode the token in query params (browser-fetchable); others require an `Authorization` header (requires blob URL pattern).
   - What's unclear: Which approach Synapse uses for the authenticated media endpoint.
   - Recommendation: In the first Wave (lib/matrix/media.ts + rendering), test with a real uploaded image. If `<img src={mxcToHttp(url)}>` produces a broken image, switch to the blob URL fetch pattern. Build the blob URL approach from the start if the authenticated media concern is known — it is the more robust solution.

2. **Client-side file size limit value**
   - What we know: Claude's discretion. Synapse default `max_upload_size` is 10MB but can be raised. The user suggested 50MB as sensible default.
   - What's unclear: The actual `max_upload_size` in `homeserver.yaml` for this project's dev Synapse container.
   - Recommendation: Use 50MB as the default. Check `homeserver.yaml` in the dev container — the constant can be a named export in `lib/matrix/media.ts`: `export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024`.

3. **Lightbox: CSS overlay vs React portal**
   - What we know: Claude's discretion per CONTEXT.md. Close on click-outside is required.
   - What's unclear: Which approach integrates better with the existing z-index hierarchy (glitch-flash 9999, scanlines 9998, vignette 9997 — lightbox needs to sit above all of these).
   - Recommendation: Use a React portal to `document.body` for the lightbox. It sidesteps z-index stacking context issues entirely — the portal renders at the root DOM level, not inside the chat component tree. A simple `ReactDOM.createPortal(<Lightbox ...>, document.body)` with a `position: fixed; z-index: 10000` overlay works cleanly.

---

## Validation Architecture

> Skipped — `workflow.nyquist_validation` is not set to `true` in `.planning/config.json` (key is absent from the workflow object).

---

## Integration Points with Existing Code

| Existing File | What Phase 7 Touches |
|---------------|---------------------|
| `src/types/matrix.d.ts` | Add `msgtype`, `mediaUrl`, `mediaInfo`, `fileName` optional fields to `DisplayMessage`; add `MessageType` type alias |
| `src/lib/matrix/messaging.ts` | Extend `loadInitialTimeline` to map `m.image` and `m.file` event content to new `DisplayMessage` fields |
| `src/hooks/useRoomTimeline.ts` | Extend `handleTimeline` to populate media fields when `msgtype` is `m.image` or `m.file` |
| `src/components/chat/MessageItem.tsx` | Add `msgtype` branch — render `<MediaAttachment>` for media types, keep existing Markdown for text |
| `src/components/chat/MessageComposer.tsx` | Add file input ref, paste handler, drop handler, `AttachmentState` local state, progress UI, send-with-attachment logic |
| `src/App.tsx` | No changes needed for Phase 7 |
| `src/stores/message-store.ts` | No new actions for Phase 7 (media is sender-initiated; `addMessage` and `loadRoomMessages` already handle the new `DisplayMessage` shape via the extended type) |

**New files for Phase 7:**
- `src/lib/matrix/media.ts` — `uploadMedia()`, `mxcToHttp()`, `getImageInfo()`, `MAX_UPLOAD_SIZE_BYTES`
- `src/lib/matrix/messaging.ts` additions — `sendImageMessage()`, `sendFileMessage()` (add to existing file)
- `src/components/chat/MediaAttachment.tsx` — `MediaImage` and `MediaFile` sub-components + `Lightbox`
- `src/styles/media.css` — styles for inline images, file blocks, loading placeholder, lightbox, progress bar

---

## Sources

### Primary (HIGH confidence)

- `node_modules/matrix-js-sdk/lib/client.d.ts` — `uploadContent()`, `mxcUrlToHttp()`, `sendImageMessage()` signatures; direct inspection of v41.0.0-rc.0
- `node_modules/matrix-js-sdk/lib/http-api/interface.d.ts` — `UploadOpts` (progressHandler, abortController, type, name), `UploadResponse.content_uri`; direct inspection
- `node_modules/matrix-js-sdk/lib/@types/media.d.ts` — `ImageInfo`, `FileInfo`, `ImageContent`, `FileContent` shapes; direct inspection
- `/matrix-org/matrix-js-sdk` (Context7) — authenticated media pattern from official README: `mxcUrlToHttp(mxc, ..., allowRedirects: true, useAuthentication: true)` with `fetch()` and `Authorization` header
- `src/hooks/useGlitchHover.ts` — hook signature and data-text dependency; direct codebase inspection
- `src/components/chat/MessageComposer.tsx` — existing composer state and layout to extend; direct codebase inspection
- `src/components/chat/MessageItem.tsx` — existing rendering structure to branch; direct codebase inspection
- `src/stores/message-store.ts` — existing store actions and state shape; direct codebase inspection
- `src/hooks/useRoomTimeline.ts` — existing sender filter and event handling; direct codebase inspection
- `src/types/matrix.d.ts` — current `DisplayMessage` interface; direct codebase inspection
- `.planning/research/STACK.md` (v1.1 milestone research) — SDK method verification, no new NPM packages
- `.planning/research/ARCHITECTURE.md` (v1.1 milestone research) — integration map, data flows, file structure
- `.planning/research/PITFALLS.md` (v1.1 milestone research) — authenticated media, uploadContent return value, info fields

### Secondary (MEDIUM confidence)

- Matrix v1.11 release blog / MSC3916 authenticated media spec — Synapse 1.146+ enforcement of authenticated media endpoints
- `.planning/STATE.md` v1.1 pre-phase context — `mxcUrlToHttp useAuthentication: true` flagged as critical pattern

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — SDK methods verified against installed type definitions; no new packages needed
- Architecture patterns: HIGH — based on direct inspection of existing source files; extension points clearly identified
- Pitfalls: HIGH — authenticated media enforcement documented from official sources; object URL leak is a known browser pattern; other pitfalls derived from existing code structure analysis

**Research date:** 2026-02-23
**Valid until:** 2026-03-23 (matrix-js-sdk RC version; re-verify if SDK is upgraded before implementation)

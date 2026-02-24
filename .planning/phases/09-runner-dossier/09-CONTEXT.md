# Phase 9: Runner Dossier - Context

**Gathered:** 2026-02-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Users build and view their in-world runner identity: Matrix display name, avatar image, and custom runner fields (in-world handle, faction/role, bio). Accessible via a dedicated dossier modal panel. Creating/viewing other users' profiles in read-only mode is included. Character sheets, dice mechanics, and member list field surfacing are out of scope.

</domain>

<decisions>
## Implementation Decisions

### Dossier panel access
- Two entry points: clicking your own entry in the member list AND clicking your avatar/name in the topbar
- Clicking any other user's member card also opens their dossier in read-only mode

### Panel style
- Centered modal dialog overlay (not a side panel or route)
- Lands in view mode by default; an Edit button toggles into edit mode
- Edit mode is exclusive to your own dossier — other users' dossiers are always read-only

### Custom fields visibility
- All custom fields (handle, faction/role, bio) are visible in both self and other-user read-only views
- Fields are hidden entirely when empty (no placeholder text shown for unset fields)
- Custom fields only surface inside the dossier modal — not in the member list or chat

### Field storage
- Custom runner fields stored via Matrix custom namespace (account_data or profile extensions)
- Fields are tied to Matrix identity, not browser storage — persist across devices and sessions

### Editing model
- Single Save button commits all field changes at once (display name, custom fields)
- Closing the modal with unsaved edits discards silently — no confirmation dialog
- During save: all fields disabled, spinner appears on the Save button
- On success: modal closes automatically
- On failure: modal stays open, inline error shown below the form

### Avatar upload flow
- Trigger: clicking the avatar image in edit mode opens a file picker
- After file selection: preview the chosen image in the avatar slot with Confirm/Cancel buttons before uploading
- During upload: avatar area shows upload progress indicator (spinner/percentage)
- On upload failure: inline error shown in avatar area, previous avatar restored, form remains open for retry
- Avatar upload is independent of the Save button — uploads resolve to an MXC URL which is then included when Save is pressed

### Claude's Discretion
- Exact modal dimensions and responsive breakpoints
- Animation for modal open/close
- Visual hover/click affordance on the avatar (camera icon overlay, etc.)
- Whether to show faction and handle as separate fields or combined
- Error message copy for upload failures

</decisions>

<specifics>
## Specific Ideas

- Character sheets with interactive dice-throw buttons are explicitly planned for a future milestone — dossier panel structure should not block this (e.g., avoid making the modal layout too rigid)
- The dossier should feel like a real in-world identity card when in view mode

</specifics>

<deferred>
## Deferred Ideas

- **Character sheets with dice throws** — Future milestone: dossier expands to include character stats, abilities, and interactive dice-roll buttons
- **CRT flicker reduction** — User noted a desire to reduce the flickering effect when the CRT filter is active; this is a separate visual/performance fix unrelated to runner dossier

</deferred>

---

*Phase: 09-runner-dossier*
*Context gathered: 2026-02-24*

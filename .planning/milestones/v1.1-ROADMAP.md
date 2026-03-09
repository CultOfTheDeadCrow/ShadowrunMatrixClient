# Roadmap: ShadowrunMatrixClient

## Milestones

- ✅ **[v1.0 MVP](milestones/v1.0-ROADMAP.md)** — Phases 1–6 (shipped 2026-02-22)
- 🔄 **v1.1 Content, Profiles & Admin** — Phases 7–10 (in progress)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–6) — SHIPPED 2026-02-22</summary>

- [x] **Phase 1: Foundation & Authentication** — Matrix SDK integration, login, session persistence, room list (3/3 plans, completed 2026-02-21)
- [x] **Phase 2: Text Chat Core** — Real-time messaging, timeline rendering, message composer (3/3 plans, completed 2026-02-21)
- [x] **Phase 3: Chat Polish & Presence** — Member list, presence indicators, status control (2/2 plans, completed 2026-02-22)
- [x] **Phase 4: Forum Threading** — Thread list view, thread creation, threaded replies (5/5 plans, completed 2026-02-22)
- [x] **Phase 5: Voice Chat** — WebRTC mesh, voice UI, peer connections, audio controls (5/5 plans, completed 2026-02-22)
- [x] **Phase 6: Cyberpunk Aesthetic** — CRT effects, theatrical login, terminal styling (5/5 plans, completed 2026-02-22)

</details>

### v1.1 Content, Profiles & Admin

- [x] **Phase 7: Media Foundation** — Upload and display images and files in chat; authenticated MXC URL utility (completed 2026-02-23)
- [x] **Phase 8: Message Management** — Inline editing with (edited) label; tombstone deletion; admin delete (completed 2026-02-24)
- [x] **Phase 9: Runner Dossier** — Display name, avatar, and custom in-world profile fields; dossier panel (completed 2026-02-24)
- [x] **Phase 10: Admin Dashboard** — `/admin` route with auth guard; room and user management via Synapse API (4 plans) (completed 2026-02-24)

## Phase Details

### Phase 7: Media Foundation

**Goal**: Users can share images and files directly in chat

**Depends on**: Phase 6 (v1.0 complete)

**Requirements**: MEDIA-01, MEDIA-02, MEDIA-03, MEDIA-04, MEDIA-05

**Success Criteria** (what must be TRUE):
  1. User pastes an image from clipboard into the message composer and it appears inline in the chat timeline after send
  2. User selects a file via the file picker, sends it, and the timeline shows a download link with filename and file size
  3. Images uploaded via any method display correctly (not broken) due to authenticated MXC URL resolution
  4. An upload progress indicator (`[UPLOADING... 73%]` style) appears during file transfer to prevent double-sends
  5. All previously sent images and files in a room load correctly on timeline hydration

**Plans**: 4 plans

Plans:
- [x] 07-01-PLAN.md — Media primitive (media.ts) and DisplayMessage type extensions
- [x] 07-02-PLAN.md — Timeline rendering: MediaAttachment components, event mapping pipeline
- [x] 07-03-PLAN.md — Composer upload: file picker, paste, drag-drop, progress UI
- [x] 07-04-PLAN.md — Human verification: end-to-end media feature sign-off

---

### Phase 8: Message Management

**Goal**: Users can correct and remove their own messages; admins can moderate any message

**Depends on**: Phase 7 (timeline event handling surface is extended in Phase 7)

**Requirements**: MSG-01, MSG-02, MSG-03, MSG-04, MSG-05

**Success Criteria** (what must be TRUE):
  1. User hovers a message they sent and sees edit/delete actions; clicking edit opens an inline edit field pre-filled with the original text
  2. Saving an edit updates the message body in place and shows an `(edited)` indicator; no phantom `"* edited text"` messages appear
  3. User deletes their own message and the timeline shows a tombstone `[message deleted]` in its place
  4. Admin user sees a delete action on any user's message and deleting it produces the same tombstone result
  5. On room load, previously edited messages show their latest body with the `(edited)` indicator and no orphan edit-event messages appear

**Plans**: 4 plans

Plans:
- [ ] 08-01-PLAN.md — Type extensions, store actions (applyEdit/applyRedaction), SDK functions (sendEditMessage/sendRedaction/isRoomAdmin)
- [ ] 08-02-PLAN.md — Event plumbing: fix useRoomTimeline m.replace routing + RoomEvent.Redaction listener; extend loadInitialTimeline
- [ ] 08-03-PLAN.md — UI: MessageActions component, MessageItem edit/tombstone/indicator, CSS
- [ ] 08-04-PLAN.md — Human verification: end-to-end message management sign-off

---

### Phase 9: Runner Dossier

**Goal**: Users can build and view their in-world runner identity within the app

**Depends on**: Phase 7 (avatar upload requires `uploadMedia()` from media foundation)

**Requirements**: PROF-01, PROF-02, PROF-03, PROF-04

**Success Criteria** (what must be TRUE):
  1. User opens their runner dossier panel and can update their Matrix display name; the change is reflected immediately in the member panel
  2. User uploads a new avatar image from the dossier panel and the avatar displays correctly (authenticated MXC resolution)
  3. User sets a custom in-world handle, faction/role, and bio; the values persist across sessions
  4. User can open their complete dossier (display name, avatar, handle, role, bio) from the member panel in a single dedicated edit panel

**Plans**: 3 plans

Plans:
- [ ] 09-01-PLAN.md — Profile API module (profile.ts) and Zustand dossier store
- [ ] 09-02-PLAN.md — DossierModal and AvatarEditor components + dossier.css
- [ ] 09-03-PLAN.md — Entry point wiring (App.tsx, AppLayout, StatusBar, MemberPanel) + human verification

---

### Phase 10: Admin Dashboard

**Goal**: Server admin can manage rooms and users from within the app without touching the server CLI

**Depends on**: Phase 6 (v1.0 complete; independent of Phases 7–9)

**Requirements**: ADMIN-01, ADMIN-02, ADMIN-03, ADMIN-04, ADMIN-05, ADMIN-06, ADMIN-07

**Success Criteria** (what must be TRUE):
  1. Navigating to `/admin` as a server admin shows the admin dashboard; non-admin users are redirected to `/`
  2. Admin can create a new room, assign it a type (text/forum/voice), and the room appears in the main sidebar with correct grouping
  3. Admin can delete a room with a confirmation step; the room is removed from the sidebar after deletion completes
  4. Admin can change the type of an existing room and the sidebar re-groups it immediately
  5. Admin can view a list of all registered users on the homeserver
  6. Admin can deactivate a user account from the users panel

**Plans**: 4 plans

Plans:
- [x] 10-01-PLAN.md — React Router v7 install, adminApi.ts helper, AdminLayout with auth guard, /admin route wired in App.tsx
- [ ] 10-02-PLAN.md — RoomsPanel: room list, create modal, delete with async poll, inline type change
- [ ] 10-03-PLAN.md — UsersPanel: user list, deactivate with confirmation; StatusBar [SYSOP] admin nav link
- [ ] 10-04-PLAN.md — Final TypeScript/build check + end-to-end human verification of all 7 ADMIN requirements

---

## Progress

| Milestone | Phases | Plans | Status | Shipped |
|-----------|--------|-------|--------|---------|
| v1.0 MVP | 6 | 23/23 | Complete | 2026-02-22 |
| v1.1 Content, Profiles & Admin | 4 | 0/TBD | In progress | — |

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 7. Media Foundation | 4/4 | Complete    | 2026-02-23 |
| 8. Message Management | 3/4 | Complete    | 2026-02-24 |
| 9. Runner Dossier | 3/3 | Complete    | 2026-02-24 |
| 10. Admin Dashboard | 4/4 | Complete   | 2026-02-24 |

---
*Roadmap created: 2026-02-21*
*Last updated: 2026-02-23 (Phase 7 complete — all 4 plans done, MEDIA-01 through MEDIA-05 satisfied)*

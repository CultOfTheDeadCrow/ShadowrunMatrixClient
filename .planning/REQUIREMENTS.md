# Requirements: ShadowrunMatrixClient

**Defined:** 2026-02-23
**Core Value:** Real-time communication that feels like jacking into a dystopian megacorp's internal network — text, threads, and voice in one immersive interface that makes the RPG group's out-of-game coordination feel in-world.

## v1.1 Requirements

Requirements for v1.1 milestone: Content, Profiles & Admin.

### Content & Media

- [x] **MEDIA-01**: User can send an image by pasting from clipboard in the message composer
- [x] **MEDIA-02**: User can send an image by selecting a file via the file picker
- [x] **MEDIA-03**: Sent images render inline in the chat timeline
- [x] **MEDIA-04**: User can send a file attachment from the message composer
- [x] **MEDIA-05**: Sent file attachments display as a download link with filename and file size

### Message Management

- [x] **MSG-01**: User can edit their own previously sent messages
- [x] **MSG-02**: Edited messages show an "edited" indicator in the chat timeline
- [x] **MSG-03**: User can delete their own messages
- [x] **MSG-04**: Admin users can delete any user's message
- [x] **MSG-05**: Deleted messages are replaced with a tombstone placeholder in the timeline

### Runner Dossier

- [x] **PROF-01**: User can update their Matrix display name from within the app
- [x] **PROF-02**: User can upload and change their profile avatar image
- [x] **PROF-03**: User can set custom runner dossier fields: in-world handle, faction/role, and bio
- [x] **PROF-04**: User can view and edit their complete runner dossier in a dedicated panel

### Admin Dashboard

- [x] **ADMIN-01**: Server admin can navigate to a dedicated admin dashboard at `/admin`
- [x] **ADMIN-02**: Non-admin users are redirected away from the admin route
- [x] **ADMIN-03**: Admin can create new rooms and assign a room type (text/forum/voice)
- [x] **ADMIN-04**: Admin can delete existing rooms
- [x] **ADMIN-05**: Admin can change the type of an existing room
- [x] **ADMIN-06**: Admin can view a list of all registered users on the homeserver
- [x] **ADMIN-07**: Admin can deactivate a user account

## Future Requirements

### Cross-User Profile Visibility

- **PROF-05**: User can view another runner's handle, faction/role, and bio from the member panel

> Deferred to v1.2+: account_data is private per Matrix spec. Cross-user custom field visibility requires a different storage mechanism (room state event or MSC4133 extended profiles). Design decision pending.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Password reset UI | Accounts pre-provisioned; admins use Synapse Admin API directly |
| User registration UI | Pre-provisioned accounts only |
| Cross-user profile field visibility | account_data is private; requires different storage mechanism — deferred to v1.2+ |
| Password change for users | Out of scope for this group's use case |
| Room invites / joins | Pre-provisioned room membership |
| Emoji reactions | Nice to have, skip for now |
| End-to-end encryption | Significant complexity, deferred |
| Mobile layout | Desktop browser only |

## Traceability

Which phases cover which requirements.

| Requirement | Phase | Status |
|-------------|-------|--------|
| MEDIA-01 | Phase 7 | Complete |
| MEDIA-02 | Phase 7 | Complete |
| MEDIA-03 | Phase 7 | Complete |
| MEDIA-04 | Phase 7 | Complete |
| MEDIA-05 | Phase 7 | Complete |
| MSG-01 | Phase 8 | Complete |
| MSG-02 | Phase 8 | Complete |
| MSG-03 | Phase 8 | Complete |
| MSG-04 | Phase 8 | Complete |
| MSG-05 | Phase 8 | Complete |
| PROF-01 | Phase 9 | Complete |
| PROF-02 | Phase 9 | Complete |
| PROF-03 | Phase 9 | Complete |
| PROF-04 | Phase 9 | Complete |
| ADMIN-01 | Phase 10 | Complete |
| ADMIN-02 | Phase 10 | Complete |
| ADMIN-03 | Phase 10 | Complete |
| ADMIN-04 | Phase 10 | Complete |
| ADMIN-05 | Phase 10 | Complete |
| ADMIN-06 | Phase 10 | Complete |
| ADMIN-07 | Phase 10 | Complete |

**Coverage:**
- v1.1 requirements: 21 total
- Mapped to phases: 21 ✓
- Unmapped: 0

---
*Requirements defined: 2026-02-23*
*Last updated: 2026-02-23 (traceability populated after roadmap creation)*

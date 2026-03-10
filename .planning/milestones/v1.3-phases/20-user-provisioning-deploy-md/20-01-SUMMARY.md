---
phase: 20-user-provisioning-deploy-md
plan: "01"
subsystem: infra
tags: [matrix, synapse, provisioning, shell, docker-compose]

# Dependency graph
requires:
  - phase: 19-lets-encrypt-bootstrap-renewal
    provides: Running Synapse container via docker compose with registration disabled
provides:
  - POSIX sh script that bulk-provisions Matrix users via register_new_matrix_user
  - users.example.txt format template committed to repo
affects:
  - deploy-documentation
  - user-onboarding

# Tech tracking
tech-stack:
  added: []
  patterns: [POSIX sh script reading username:password from file, IFS=: read loop to split colon-delimited lines, case statement to skip blanks and comment lines]

key-files:
  created:
    - scripts/provision-users.sh
    - scripts/users.example.txt
  modified:
    - .gitignore

key-decisions:
  - "scripts/users.txt gitignored — real credentials must never be committed; users.example.txt is the committed template"
  - "POSIX sh (not bash) for broadest compatibility on production host"
  - "--no-admin flag used for regular user creation; operator removes it for first admin account"

patterns-established:
  - "Username:password colon-delimited file format with IFS=: read loop — consistent with secrets pattern in project"
  - "Script derives USERS_FILE relative to $0 so it works regardless of cwd"

requirements-completed: [USER-01]

# Metrics
duration: 1min
completed: 2026-03-10
---

# Phase 20 Plan 01: Provision Users Script Summary

**POSIX sh bulk Matrix user provisioning script using register_new_matrix_user with colon-delimited credential file, comment/blank-line skipping, and missing-file error handling**

## Performance

- **Duration:** ~1 min
- **Started:** 2026-03-10T10:12:00Z
- **Completed:** 2026-03-10T10:12:16Z
- **Tasks:** 1
- **Files modified:** 3

## Accomplishments

- Created `scripts/provision-users.sh`: POSIX sh, reads `scripts/users.txt` username:password per line, skips blanks and `#` comments, calls `docker compose exec synapse register_new_matrix_user --config /data/homeserver.yaml --user ... --password ... --no-admin` for each valid entry, exits with clear error if users.txt missing
- Created `scripts/users.example.txt`: committed format template with two placeholder entries and usage note about admin user creation
- Added `scripts/users.txt` to `.gitignore` to prevent credential commits

## Task Commits

Each task was committed atomically:

1. **Task 1: Write provision-users.sh and users.example.txt** - `8d8ee31` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `scripts/provision-users.sh` - Bulk user provisioning script; executable, POSIX sh, IFS=: read loop
- `scripts/users.example.txt` - Committed format template: username:password with two example entries
- `.gitignore` - Added `scripts/users.txt` entry to prevent credential commits

## Decisions Made

- `scripts/users.txt` gitignored — real credentials must never be committed; `scripts/users.example.txt` is the committed template
- POSIX sh (not bash) for broadest compatibility on production host
- `--no-admin` flag used for regular user creation; operator removes it for the first admin account (documented in users.example.txt comment)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added scripts/users.txt to .gitignore**
- **Found during:** Task 1 (Write provision-users.sh and users.example.txt)
- **Issue:** `.gitignore` did not contain `scripts/users.txt`; the plan specified to confirm and add it if missing
- **Fix:** Added `scripts/users.txt` entry to `.gitignore` under a new "User provisioning credentials" comment block
- **Files modified:** `.gitignore`
- **Verification:** `grep -q "users.txt" .gitignore` passes
- **Committed in:** `8d8ee31` (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 missing critical — gitignore entry)
**Impact on plan:** Necessary to prevent accidental credential commit. No scope creep.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required for the script itself. The operator must create `scripts/users.txt` from `scripts/users.example.txt` before running the script; this is documented in the example file and will be covered in DEPLOY.md.

## Next Phase Readiness

- `scripts/provision-users.sh` is ready for DEPLOY.md documentation in the remaining Phase 20 plans
- Operator workflow: copy `users.example.txt` to `users.txt`, populate, run `./scripts/provision-users.sh` from the repo root after Synapse is running

## Self-Check: PASSED

All files and commits verified present.

---
*Phase: 20-user-provisioning-deploy-md*
*Completed: 2026-03-10*

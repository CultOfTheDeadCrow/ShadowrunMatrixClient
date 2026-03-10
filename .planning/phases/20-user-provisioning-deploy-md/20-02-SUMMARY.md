---
phase: 20-user-provisioning-deploy-md
plan: 02
subsystem: infra
tags: [docker, nginx, synapse, certbot, hetzner, deploy, tls, letsencrypt, matrix]

# Dependency graph
requires:
  - phase: 19-lets-encrypt-bootstrap-renewal
    provides: two-phase cert bootstrap sequence and certbot/nginx config
  - phase: 18-nginx-tls-matrix-proxy-config
    provides: nginx.conf with YOUR_DOMAIN placeholders and proxy_pass setup
  - phase: 17-synapse-postgres-homeserver-config
    provides: homeserver.yaml.template with YOUR_* placeholders
  - phase: 20-user-provisioning-deploy-md-plan-01
    provides: provision-users.sh and scripts/users.example.txt
provides:
  - DEPLOY.md — complete first-deploy guide from zero to production (Hetzner CX22)
  - Two-phase TLS bootstrap documented in correct order with staging/production commands
  - All 8 critical pitfalls surfaced as WARNING callouts
  - Verification checklist with 8 curl commands
  - Backup documentation (Hetzner automated + manual snapshots)
affects: [future operators, onboarding, production deployment]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "DEPLOY.md as deployer single source of truth — numbered checklist with code blocks and WARNING callouts"
    - "Two-phase TLS bootstrap pattern — HTTP-only Phase A before full TLS Phase B"
    - "Hetzner Cloud Firewall over UFW — applied before Docker install to prevent bypass"

key-files:
  created:
    - DEPLOY.md
  modified: []

key-decisions:
  - "No ssl_stapling directive — Let's Encrypt discontinued OCSP in 2025; adding it produces warnings with no benefit"
  - "Staging flag mandatory for test cert runs — 5 real certs/domain/week LE limit documented as WARNING"
  - "homeserver.yaml copied to volume before first start — Synapse auto-generates SQLite config otherwise (unrecoverable without -v)"

patterns-established:
  - "WARNING callouts use > **WARNING:** blockquote syntax for scannable danger signals"
  - "Permanent operations explicitly labeled PERMANENT in section headings and table columns"

requirements-completed: [DOCS-01, DOCS-02]

# Metrics
duration: 3min
completed: 2026-03-10
---

# Phase 20 Plan 02: DEPLOY.md Summary

**Complete Hetzner CX22 first-deploy guide covering server provisioning through user creation, with two-phase TLS bootstrap, 8 WARNING callouts, verification checklist, and backup documentation**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-03-10T10:13:10Z
- **Completed:** 2026-03-10T10:15:47Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- DEPLOY.md written at repo root as numbered-step checklist — 13 sections, every command in a code block
- Two-phase TLS bootstrap documented in correct order (Phase A: HTTP-only nginx + issue cert; Phase B: restore TLS config + full stack up)
- All 8 critical pitfalls from STATE.md surfaced as `> **WARNING:**` callouts (server_name permanence, LE rate limit, staging flag, ALLOWED_ORIGIN no-trailing-slash, pg_password before first start, homeserver.yaml copy before first start, registration_shared_secret placeholder)
- Verification checklist with all 8 curl commands covering Synapse, TLS validity, HTTP redirect, certbot dry-run, .well-known endpoints, sheet service
- Backup section covers Hetzner automated daily backups (7-day retention), manual pre-upgrade snapshots, and optional manual volume export

## Task Commits

Each task was committed atomically:

1. **Task 1: Write DEPLOY.md** - `e58b207` (docs)

## Files Created/Modified

- `DEPLOY.md` — 449-line first-deploy guide: Hetzner provisioning, Cloud Firewall (before Docker), Docker Engine install, DNS A record, repo clone, secrets population, .env configuration, homeserver.yaml YOUR_* placeholder replacement, nginx YOUR_DOMAIN replacement, two-phase cert bootstrap, full stack build+up, verification checklist, user provisioning, backup documentation, troubleshooting table

## Decisions Made

- No `ssl_stapling` directive documented — Let's Encrypt discontinued OCSP in 2025; the nginx.conf already omits it with a comment explaining why; DEPLOY.md does not instruct deployers to add it
- Staging flag documented as mandatory for test runs with explicit rate limit context (5 real certs/domain/week, up to 7-day block if exhausted)
- homeserver.yaml copy-to-volume step includes `docker volume create` before the copy — ensures the volume exists even if the stack has never started

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None — DEPLOY.md is the setup document. No additional external service configuration required beyond what DEPLOY.md instructs.

## Next Phase Readiness

- Phase 20 complete: all infrastructure (Phases 16–19) and documentation (Phase 20) finished
- DEPLOY.md is the deployer's single source of truth for taking any fresh Hetzner CX22 to a running production instance
- v1.3 milestone complete

---
*Phase: 20-user-provisioning-deploy-md*
*Completed: 2026-03-10*

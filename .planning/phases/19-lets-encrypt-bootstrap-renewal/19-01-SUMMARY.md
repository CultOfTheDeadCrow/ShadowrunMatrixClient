---
phase: 19-lets-encrypt-bootstrap-renewal
plan: 01
subsystem: infra
tags: [nginx, lets-encrypt, certbot, tls, docker-compose, podman-compose]

# Dependency graph
requires:
  - phase: 18-nginx-tls-matrix-proxy-config
    provides: Phase 18 HTTP-only nginx config with ACME challenge location pre-wired
provides:
  - certbot service with 12h renewal loop in docker-compose.yml
  - letsencrypt and acme_webroot named volumes wired to both frontend and certbot services
  - nginx.conf two-server-block TLS config: port 80 ACME+redirect, port 443 full TLS+proxy
  - EXPOSE 443 in Containerfile stage 2
  - scripts/99-autoreload.sh for background nginx reload every 8h for cert pickup
affects: [20-deploy-docs, future-tls-changes]

# Tech tracking
tech-stack:
  added: [certbot/certbot:latest]
  patterns:
    - "Two-server-block nginx: port 80 ACME-only + redirect, port 443 TLS + all proxy logic"
    - "certbot webroot plugin via shared acme_webroot named volume between frontend and certbot services"
    - "nginx /docker-entrypoint.d/ reload script for cert pickup without container restart"

key-files:
  created:
    - scripts/99-autoreload.sh
  modified:
    - docker-compose.yml
    - nginx.conf
    - Containerfile

key-decisions:
  - "No ssl_stapling — Let's Encrypt discontinued OCSP 2025; directive produces warnings with no benefit"
  - "No http2 on listen line — deprecated in nginx 1.25+; nginx:alpine ships 1.27+"
  - "certbot depends_on frontend — certbot renewal requires nginx to be serving the ACME challenge location"
  - "99-autoreload.sh uses trailing & to background the loop, allowing script to exit so nginx starts"
  - "8h nginx reload interval — ensures new certs (renewed every ~12h) load within 8h"

patterns-established:
  - "YOUR_DOMAIN placeholder in ssl_certificate paths and server_name — deployer replaces before first TLS build"
  - "acme_webroot volume: rw for certbot, :ro for frontend — minimal permissions pattern"
  - "letsencrypt volume: rw for certbot, :ro for frontend — minimal permissions pattern"

requirements-completed: [TLS-01, TLS-02, TLS-03]

# Metrics
duration: 2min
completed: 2026-03-10
---

# Phase 19 Plan 01: Let's Encrypt Bootstrap and Renewal Summary

**Two-server-block nginx TLS config with certbot/certbot renewal service, letsencrypt volume wiring, and background nginx autoreload for zero-downtime cert pickup**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-10T09:41:08Z
- **Completed:** 2026-03-10T09:43:00Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- Rewrote nginx.conf to two-server-block TLS structure: port 80 handles only ACME challenge + 301 redirect, port 443 carries all Phase 18 proxy logic (PROXY-01 through PROXY-05) unchanged
- Added certbot/certbot service to docker-compose.yml with 12h renewal entrypoint loop, both named volumes (letsencrypt, acme_webroot), and depends_on frontend
- Added port 443:443 and :ro volume mounts to frontend service; EXPOSE 80 443 in Containerfile
- Created scripts/99-autoreload.sh as a backgrounded 8h reload loop placed in /docker-entrypoint.d/ for cert pickup after certbot renewal

## Task Commits

Each task was committed atomically:

1. **Task 1: Add certbot service, volumes, port 443, and autoreload script** - `8d8b8cf` (feat)
2. **Task 2: Rewrite nginx.conf with two-server-block TLS structure** - `b49a4f5` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified

- `docker-compose.yml` - certbot service, letsencrypt + acme_webroot volumes, frontend port 443 + :ro volume mounts
- `nginx.conf` - two-server-block TLS config replacing Phase 18 single port-80 block
- `Containerfile` - EXPOSE 80 443, COPY 99-autoreload.sh into /docker-entrypoint.d/ with chmod +x
- `scripts/99-autoreload.sh` - 8h background loop: `sleep 8h & wait $!; nginx -t && nginx -s reload`

## Decisions Made

- No ssl_stapling: Let's Encrypt discontinued OCSP support in 2025; directive produces harmless warnings with no functional benefit
- No http2 on listen line: deprecated in nginx 1.25+; nginx:alpine ships 1.27+ which auto-enables HTTP/2 where supported
- certbot depends_on frontend: certbot renewal requires nginx running to serve /.well-known/acme-challenge/ over HTTP
- 99-autoreload.sh uses trailing `&` to background the loop so the script exits immediately — nginx:alpine /docker-entrypoint.d/ hooks must exit for nginx to start
- YOUR_DOMAIN placeholder in server_name and ssl_certificate paths — deployer replaces once before first TLS build

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

**Deployer action required before first TLS start:** Replace `YOUR_DOMAIN` in nginx.conf at:
1. `server_name YOUR_DOMAIN;` (port 443 block)
2. `ssl_certificate /etc/letsencrypt/live/YOUR_DOMAIN/fullchain.pem;`
3. `ssl_certificate_key /etc/letsencrypt/live/YOUR_DOMAIN/privkey.pem;`
4. Well-known JSON responses (two locations)

Full bootstrap sequence documented in Phase 20 DEPLOY.md.

## Next Phase Readiness

- All infrastructure files for Let's Encrypt TLS are complete (TLS-01, TLS-02, TLS-03 satisfied)
- Phase 20 (DEPLOY.md) can now document the two-phase bootstrap sequence: HTTP-only up → certbot issue → rebuild with TLS config → full stack up
- Reminder: use `--staging` flag for all test cert issuances (5 real certs/domain/week hard limit)

---
*Phase: 19-lets-encrypt-bootstrap-renewal*
*Completed: 2026-03-10*

## Self-Check: PASSED

- scripts/99-autoreload.sh: FOUND
- nginx.conf: FOUND
- docker-compose.yml: FOUND
- Containerfile: FOUND
- 19-01-SUMMARY.md: FOUND
- commit 8d8b8cf (Task 1): FOUND
- commit b49a4f5 (Task 2): FOUND

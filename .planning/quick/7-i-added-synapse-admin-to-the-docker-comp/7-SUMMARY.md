---
phase: quick-7
plan: 7
subsystem: nginx / docker-compose
tags: [nginx, routing, synapse-admin, docker-compose, spa]
dependency_graph:
  requires: []
  provides: [working-synapse-admin-spa-routing]
  affects: [nginx.conf, docker-compose.yml]
tech_stack:
  added: []
  patterns: [nginx prefix location with trailing-slash proxy_pass, SPA prefix routing, 301 redirect for bare path]
key_files:
  created: []
  modified:
    - nginx.conf
    - docker-compose.yml
decisions:
  - "Prefix match 'location /admin/' with trailing-slash proxy_pass strips /admin/ prefix — synapse-admin SPA receives requests at its own root /"
  - "Redirect 'location = /admin' → 301 /admin/ so bare /admin still resolves without breaking prefix routing"
  - "synapse-admin depends_on synapse (service_healthy) — prevents admin UI starting before Matrix API is ready"
  - "Regex block '~ ^(/_matrix|/_synapse)' has higher nginx specificity than prefix match '/admin/' — no conflict with /_synapse/admin API paths"
metrics:
  duration: 152 sec
  completed: "2026-03-13"
  tasks: 2
  files: 2
---

# Quick Task 7: synapse-admin nginx routing fix

**One-liner:** Replace broken exact-match `/admin` location with prefix routing and 301 redirect so synapse-admin SPA assets, sub-paths, and depends_on are all wired correctly.

## What Was Done

### Task 1 — Diagnose and document the routing conflicts (commit: b2a4e73)

Added three diagnostic comment blocks to `nginx.conf` above the original broken location block:

- **EXACT MATCH BUG** — `location = /admin` only matches the literal string; SPA asset requests at `/static/js/*` fall through to the React catch-all
- **SUB-PATH ROUTING BUG** — navigation to `/admin/login`, `/admin/users` not matched by exact block; falls through to React `index.html`
- **PROXY_PASS STRIPPING** — to fix both, prefix match with trailing slash on both `location /admin/` and `proxy_pass http://synapse-admin:80/` is needed so nginx strips the prefix before forwarding

### Task 2 — Fix nginx /admin routing and wire synapse-admin depends_on (commit: 502e2ee)

**nginx.conf:**
- Replaced broken `location = /admin { proxy_pass ... }` with:
  - `location = /admin { return 301 $scheme://$host/admin/; }` — bare path redirect
  - `location /admin/ { proxy_pass http://synapse-admin:80/; ... }` — prefix match with trailing slash
- Retained existing proxy headers (Host, X-Forwarded-For, X-Forwarded-Proto)
- nginx syntax verified OK (2048-bit self-signed cert test, fake upstream hosts)

**docker-compose.yml:**
- Added `depends_on: synapse: condition: service_healthy` to `synapse-admin` service

## Deviations from Plan

### Auto-fixed Issues

None — the plan's nginx -t test command mounted the config at the wrong path (as main nginx.conf instead of conf.d/default.conf). Adapted the verification to use the correct conf.d mount path. Config syntax is confirmed OK.

## Verification Results

Automated checks (PASS):
- `return 301.*admin/` present in nginx.conf
- `location /admin/` present in nginx.conf
- `proxy_pass http://synapse-admin:80/;` present in nginx.conf
- `depends_on` present under `synapse-admin:` in docker-compose.yml
- nginx syntax test: OK (warnings only — pre-existing duplicate MIME type from nginx default config)

Manual smoke test (requires deployed environment):
1. Visit /admin — should 301 redirect to /admin/
2. Visit /admin/ — synapse-admin login page loads with all JS/CSS assets
3. Visit / — React SPA unaffected
4. Visit /_matrix/client/versions — Synapse JSON response (not broken)

## Self-Check: PASSED

- nginx.conf modified: FOUND
- docker-compose.yml modified: FOUND
- Commit b2a4e73 (Task 1): FOUND
- Commit 502e2ee (Task 2): FOUND

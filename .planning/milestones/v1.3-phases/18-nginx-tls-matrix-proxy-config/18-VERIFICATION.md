---
phase: 18-nginx-tls-matrix-proxy-config
verified: 2026-03-10T00:00:00Z
status: human_needed
score: 7/7 must-haves verified
human_verification:
  - test: "Start compose stack and send a Matrix API request through nginx"
    expected: "curl http://localhost/_matrix/client/versions returns a valid JSON response from Synapse (not an nginx error page)"
    why_human: "Requires running Synapse container inside the compose network; DNS resolution of 'synapse:8008' only works within the compose bridge network"
  - test: "Send a request to /sheets/* through nginx"
    expected: "curl http://localhost/sheets/health (or any registered sheet-service route) returns a response from sheet-service, not an nginx 502/404"
    why_human: "Requires running sheet-service container; cannot verify upstream reachability from grep alone"
  - test: "Verify Matrix long-poll sync connection stays open beyond 30 seconds"
    expected: "Matrix /sync request with timeout=30000 holds open for the full 30s duration without nginx dropping it early"
    why_human: "Requires an authenticated Matrix client session and network tab observation; proxy_read_timeout 60s is correct in config but real-world hold behavior needs runtime confirmation"
---

# Phase 18: nginx TLS + Matrix Proxy Config Verification Report

**Phase Goal:** nginx correctly routes all traffic — Matrix API to Synapse, sheet API to sheet-service, React app from static files — with proper upload size and WebSocket support
**Verified:** 2026-03-10
**Status:** human_needed — all automated checks pass; 3 items require runtime verification with a running compose stack
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Requests to `/_matrix/*` and `/_synapse/*` are proxied to `synapse:8008` with URI unchanged (no trailing slash on proxy_pass) | VERIFIED | `location ~ ^(/_matrix|/_synapse)` at line 28; `proxy_pass http://synapse:8008;` at line 29; trailing-slash grep returns empty |
| 2 | Requests to `/sheets/*` are proxied to `sheet-service:8080` with URI unchanged | VERIFIED | `location /sheets` at line 43; `proxy_pass http://sheet-service:8080;` at line 44; trailing-slash grep returns empty |
| 3 | `GET /.well-known/matrix/client` returns JSON with `m.homeserver` base_url and `Access-Control-Allow-Origin: *` | VERIFIED | Exact-match location at line 52; `return 200` with correct JSON shape; `add_header Access-Control-Allow-Origin *` present |
| 4 | `GET /.well-known/matrix/server` returns JSON with `m.server` and `Access-Control-Allow-Origin: *` | VERIFIED | Exact-match location at line 59; `return 200` with `m.server` JSON; `add_header Access-Control-Allow-Origin *` present |
| 5 | File uploads up to 50MB succeed (`client_max_body_size 50M` in server block) | VERIFIED | `client_max_body_size 50M;` at line 17, inside `server {}` block, not inside any sub-location |
| 6 | Matrix long-poll sync connections stay open (`proxy_http_version 1.1`, `Upgrade`, `Connection` headers in Matrix location) | VERIFIED | `proxy_http_version 1.1` at line 34; `proxy_set_header Upgrade $http_upgrade` at line 35; `proxy_set_header Connection "upgrade"` at line 36 — all three in the `~ ^(/_matrix|/_synapse)` location block |
| 7 | nginx config syntax is valid | VERIFIED | Commit `2ad09f0` confirms `podman-compose build frontend` succeeded and `nginx -t` via `nginx:alpine` reported `configuration file test is successful` |

**Score:** 7/7 truths verified (automated)

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `nginx.conf` | Full reverse proxy config: Matrix proxy, sheet-service proxy, well-known endpoints, upload limit, WebSocket headers, ACME challenge location, SPA fallback | VERIFIED | File exists, 80 lines, substantive implementation. All six location blocks present: `~ ^(/_matrix|/_synapse)`, `/sheets`, `= /.well-known/matrix/client`, `= /.well-known/matrix/server`, `/.well-known/acme-challenge/`, `/`. Baked into frontend image via `COPY nginx.conf /etc/nginx/conf.d/default.conf` in Containerfile line 27. |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `nginx.conf location ~ ^(/_matrix|/_synapse)` | `synapse:8008` | `proxy_pass http://synapse:8008;` (no trailing slash) | VERIFIED | Pattern found at line 29; no trailing slash confirmed by negative grep returning empty |
| `nginx.conf location /sheets` | `sheet-service:8080` | `proxy_pass http://sheet-service:8080;` (no trailing slash) | VERIFIED | Pattern found at line 44; no trailing slash confirmed by negative grep returning empty |
| `nginx.conf` | Containerfile stage 2 | `COPY nginx.conf /etc/nginx/conf.d/default.conf` | VERIFIED | Containerfile line 27 confirms the copy; commit `2ad09f0` confirms the file was built into the image successfully |

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| PROXY-01 | 18-01-PLAN.md | nginx proxies `/_matrix/*` and `/_synapse/*` to Synapse via `location ~ ^(/_matrix|/_synapse)` with no trailing slash | SATISFIED | `location ~ ^(/_matrix|/_synapse)` at line 28; `proxy_pass http://synapse:8008;` at line 29; REQUIREMENTS.md marks as complete; traceability table maps to Phase 18 |
| PROXY-02 | 18-01-PLAN.md | nginx proxies `/sheets/*` to sheet-service internal endpoint | SATISFIED | `location /sheets` at line 43; `proxy_pass http://sheet-service:8080;` at line 44; REQUIREMENTS.md marks as complete |
| PROXY-03 | 18-01-PLAN.md | nginx serves `.well-known/matrix/client` and `.well-known/matrix/server` JSON endpoints | SATISFIED | Two exact-match locations at lines 52 and 59; each returns static JSON with `Access-Control-Allow-Origin: *`; `grep -c 'well-known/matrix' nginx.conf` returns 2 |
| PROXY-04 | 18-01-PLAN.md | `client_max_body_size 50M` configured in nginx | SATISFIED | Line 17, server block scope (not sub-location); matches `homeserver.yaml max_upload_size: 50M` documented in REQUIREMENTS.md |
| PROXY-05 | 18-01-PLAN.md | WebSocket upgrade headers configured (`Connection: upgrade`, `Upgrade: $http_upgrade`) | SATISFIED | `proxy_http_version 1.1` at line 34; `Upgrade $http_upgrade` at line 35; `Connection "upgrade"` at line 36; all inside the Matrix location block |

No orphaned requirements — all five PROXY-* IDs declared in the plan frontmatter are present in REQUIREMENTS.md and mapped to Phase 18 in the traceability table. No Phase 18 requirements exist in REQUIREMENTS.md beyond the five declared in the plan.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `nginx.conf` | 53, 60 | `YOUR_DOMAIN` placeholder in well-known JSON | Info | Intentional — deployer must replace before `docker compose build frontend`; plan spec documented this; comment at line 2 instructs deployer. Not a blocker. |

No TODO/FIXME/HACK/PLACEHOLDER comments. No empty implementations. No stub location blocks. No return stubs.

The `gzip_types text/html` inclusion produces a cosmetic warning in nginx:alpine (parent config already declares `text/html` in mime.types) — noted in SUMMARY.md as non-fatal; confirmed in nginx documentation as a known double-declaration behaviour with no functional impact.

---

### Human Verification Required

#### 1. Matrix API request reaches Synapse through nginx

**Test:** Start the compose stack with `docker compose up`, then run `curl -s http://localhost/_matrix/client/versions | jq .`
**Expected:** Valid JSON response from Synapse (e.g., `{"versions":["r0.0.1",...]}`) — not an nginx 502 Bad Gateway or 404
**Why human:** DNS resolution of `synapse:8008` requires the compose bridge network to be running. Grep confirms the `proxy_pass` target is correctly named per `docker-compose.yml` service names, but actual upstream reachability can only be confirmed at runtime.

#### 2. Sheet-service API requests route through nginx

**Test:** Start the compose stack, then run `curl -s http://localhost/sheets/health` (or any registered `/sheets/*` route)
**Expected:** Response from sheet-service (HTTP 200 or 401 for auth-required routes) — not an nginx 502 or the SPA `index.html`
**Why human:** Same rationale as above — requires running sheet-service container inside the compose network.

#### 3. Matrix long-poll sync connection hold duration

**Test:** Authenticate a Matrix client, initiate a `/sync?timeout=30000` request, observe in the browser network tab that the connection remains open for ~30 seconds before completing
**Expected:** Connection stays open for the full timeout period; nginx does not close it early (would manifest as a `504 Gateway Timeout` or premature response)
**Why human:** `proxy_read_timeout 60s` is correctly set in the config and exceeds the 30s Matrix sync timeout, but real-world WebSocket long-poll hold behaviour requires a live Matrix client session to observe.

---

### Gaps Summary

No gaps. All seven must-have truths are verified by automated checks. All five PROXY-* requirements are satisfied. The three human verification items are runtime behavioural checks that require a running compose stack — they are not evidence of missing implementation, but confirmation that the correctly written config works end-to-end.

The phase goal is achieved at the implementation level. Human verification items are the standard runtime smoke tests expected for a proxy configuration phase.

---

_Verified: 2026-03-10_
_Verifier: Claude (gsd-verifier)_

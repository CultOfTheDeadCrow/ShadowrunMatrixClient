# Feature Research

**Domain:** Production deployment — Matrix (Synapse) + React SPA on Hetzner CX22
**Researched:** 2026-03-09
**Confidence:** HIGH (Matrix spec and Synapse docs are authoritative; nginx patterns well-established)

---

## Context: What Already Exists

The app (v1.2) is fully feature-complete for the user-facing product. This milestone is exclusively
about infrastructure to make it run reliably on a real server. "Features" here means deployment
configuration artifacts and operational capabilities, not user-visible functionality.

Existing docker-compose.yml has: `frontend` (nginx serving built React SPA), `sheet-service`
(Node/Express bound to 127.0.0.1:8080), `couchdb` (bound to 127.0.0.1:5984). Missing: Synapse
container, TLS termination, production nginx config, cert automation.

Existing nginx.conf is HTTP-only, serves static files only, no Synapse proxy.

---

## Feature Landscape

### Table Stakes (Must Exist for Production)

These are non-negotiable. The app will not work correctly on a real server without them.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| HTTPS on port 443 | Browsers block mixed content; Matrix clients refuse HTTP homeservers; `useAuthentication: true` media blobs require HTTPS context | LOW | nginx SSL block + Let's Encrypt cert; standard pattern |
| HTTP to HTTPS redirect (port 80) | Users typing bare domain must reach HTTPS; port 80 must also serve ACME challenge during cert issuance | LOW | nginx `return 301 https://$host$request_uri` with carve-out for `/.well-known/acme-challenge/` |
| nginx `location ~ ^(/_matrix\|/_synapse)` proxy block | Matrix client SDK sends all API calls to these paths; without the proxy block, all Matrix calls return 404 from the frontend nginx | LOW | Must proxy to Synapse on internal network port 8008 |
| `proxy_pass http://synapse:8008` with no trailing slash | Trailing slash causes nginx to rewrite the request URI, breaking HMAC signature verification on Matrix federation and admin API calls | LOW | Official Synapse docs are explicit: no path after port |
| `client_max_body_size 50M` in nginx | nginx default is 1M; image and file uploads (v1.1 features) fail with HTTP 413 | LOW | Must match `max_upload_size` in homeserver.yaml |
| `X-Forwarded-For` and `X-Forwarded-Proto` headers in nginx | Synapse reads these to log real client IPs and to recognize it is behind HTTPS; without `X-Forwarded-Proto: https`, Synapse may construct HTTP MXC URLs even when `public_baseurl` is HTTPS | LOW | `proxy_set_header X-Forwarded-For $remote_addr` and `proxy_set_header X-Forwarded-Proto $scheme` |
| `proxy_read_timeout` 90s in nginx | Matrix /sync long-poll waits up to 30s by default; default nginx proxy timeout is 60s which is fine, but raising to 90s gives headroom for slow network + voice ICE bursts | LOW | Prevents spurious 504 on slow syncs |
| `/_synapse/admin` included in nginx proxy block | Admin dashboard uses `synapseAdminFetch()` which calls `/_synapse/admin/v1/*`; these must reach Synapse or admin dashboard breaks entirely | LOW | Existing code assumes this path is proxied |
| Authorization header passthrough in nginx | App uses Bearer tokens for Synapse Admin API and authenticated media (Synapse 1.146+); nginx plain `proxy_pass` passes Authorization headers by default — must NOT override with empty value | LOW | Do not add `proxy_set_header Authorization ""` |
| `/.well-known/matrix/client` endpoint | Matrix spec: clients use this for homeserver auto-discovery; without it, users must manually configure homeserver URL in any alternate client | LOW | nginx static JSON response: `{"m.homeserver":{"base_url":"https://domain"}}` |
| `/.well-known/matrix/server` endpoint | Federation: other homeservers use this to find the federation endpoint; if absent and federation attempted, connections fail silently | LOW | Enable `serve_server_wellknown: true` in Synapse — simplest path; or nginx static JSON |
| Synapse service in docker-compose.yml | Currently absent; Synapse runs only via dev-server.sh with Podman; production needs it in compose for unified `docker compose up` | MEDIUM | Add `matrixdotorg/synapse` service; generate config first with `docker run --rm ... generate` |
| Persistent volume for Synapse data | Media store, SQLite database, signing keys — must survive container restarts; signing keys especially cannot change (they are cryptographically tied to the server identity) | LOW | Named volume `synapse_data:/data` |
| `enable_registration: false` in homeserver.yaml | Default is true in many Synapse versions; leaving it on means anyone can self-register accounts on the homeserver | LOW | Accounts are pre-provisioned; no registration UI exists in the app |
| `public_baseurl` set to HTTPS URL | Synapse uses this when constructing MXC media URLs returned to clients; wrong value breaks all media downloads | LOW | `public_baseurl: https://your-domain.tld` — must be set before first start; tied to signing keys |
| `rc_message` rate limits raised | Default is 0.2/s burst 10; WebRTC ICE candidate exchange sends dozens of events in seconds during voice call setup; this causes 429 errors that break voice | LOW | Set `per_second: 2`, `burst_count: 100`; confirmed pain point in PROJECT.md dev notes |
| `max_upload_size: 50M` in homeserver.yaml | Must match nginx `client_max_body_size`; mismatch causes confusing split behavior — nginx 413 vs Synapse 413 are hard to distinguish | LOW | Explicit value; do not rely on default |
| Let's Encrypt cert issuance (bootstrap) | No cert means nginx SSL config fails at startup; must bootstrap cert on a fresh server before HTTPS block can activate | MEDIUM | Chicken-and-egg: nginx must serve HTTP for ACME challenge, then cert is issued, then HTTPS block added |
| Automated cert renewal | Let's Encrypt certs expire after 90 days; without renewal automation, HTTPS breaks on day 91 with no warning | LOW | Host cron: `certbot renew --quiet --deploy-hook "docker compose exec frontend nginx -s reload"` |
| `.env` file with production values | VITE_HOMESERVER_URL must be the HTTPS domain (not localhost); ALLOWED_ORIGIN for sheet-service must match; CouchDB credentials must be set | LOW | Document all required vars in DEPLOY.md; provide `.env.example` |
| DEPLOY.md first-deploy guide | No documented path from fresh Hetzner CX22 to running app; required for any future re-deploy or disaster recovery by any admin | LOW | Step-by-step: DNS, open ports, cert bootstrap, secrets setup, compose up, verify checklist |

### Differentiators (Nice to Have, Real Value)

These are not blocking but meaningfully improve the operational experience for a private group.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| `/.well-known/matrix/client` with `m.identity_server: {}` | Tells Matrix clients not to look for an identity server; prevents noise in logs and alternate client warnings | LOW | Add `"m.identity_server": {}` to the JSON response |
| Synapse `suppress_key_server_warning: true` | Suppresses repetitive log warning about matrix.org key server dependency; reduces log noise for admin | LOW | One line in homeserver.yaml |
| Explicit `log_config` pointing to stdout | Default Docker Synapse logs to stdout which is correct; making this explicit ensures no accidental file logging that fills the 40GB disk | LOW | Keep stdout; set log level to WARNING in production to reduce volume |
| `.env.example` file committed to repo | Prevents "what env vars do I need?" question on every re-deploy; documents all required config | LOW | Complement to DEPLOY.md |
| Health check for Synapse in docker-compose | `/_matrix/client/versions` is an unauthenticated endpoint; using it as a healthcheck lets `depends_on` work reliably | LOW | `test: ["CMD", "curl", "-f", "http://localhost:8008/_matrix/client/versions"]` |
| Backup documentation | Simple `docker cp synapse:/data/media_store ./backup` and volume snapshot instructions; no automation needed at this scale | LOW | Add to DEPLOY.md as a manual step |

### Anti-Features (Explicitly Skip)

These are commonly suggested for "production" deployments but are overkill or actively harmful at
this scale: 8 users, private group, single VPS with 4GB RAM.

| Feature | Why Requested | Why Wrong for This Project | What to Do Instead |
|---------|---------------|---------------------------|-------------------|
| PostgreSQL for Synapse | "Production needs Postgres" | SQLite is fine for 8 concurrent users; official Synapse docs say "SQLite OK for small servers"; adding Postgres would make 3 databases in the stack (SQLite/Postgres + CouchDB already) | Start with SQLite; migrate only if locking issues appear under actual load |
| Prometheus + Grafana monitoring | "Need metrics in production" | CX22 has 4GB RAM; Prometheus + Grafana consume 500MB–1GB; no on-call team watching dashboards for 8 RPG players | `docker stats` on demand; no persistent monitoring needed |
| Separate federation port 8448 | "Matrix federation uses port 8448" | Private closed server; federation with external homeservers is unnecessary and increases attack surface | Use `.well-known/matrix/server` delegation on port 443; if federation ever needed, 443 handles it |
| Kubernetes / container orchestration | "Production needs k8s" | CX22 is a single node; k8s minimum cluster needs 3 nodes; Docker Compose is correct for single-host | Docker Compose with `restart: unless-stopped` is the correct answer at this scale |
| HAProxy / load balancer | "Need high availability" | 8 users never need HA; nginx is already a load balancer | nginx reverse proxy is sufficient |
| Synapse workers + Redis | "Workers improve performance" | Workers add Redis dependency, split processes, and complex nginx routing; reserved for servers with >1000 concurrent users | Single Synapse process handles thousands of users before workers become relevant |
| TURN server (coturn) | "Voice needs TURN for NAT traversal" | Already out of scope in PROJECT.md; same-network assumption for v1.x; adding coturn adds firewall rules and config | Keep as-is; add TURN only when players report cross-network voice failures |
| Email / SMTP for Synapse | "Users need password reset" | Accounts are pre-provisioned; no self-service registration or password reset UI exists | Admin resets passwords via Synapse Admin API (already in admin dashboard) |
| Fail2ban / IDS | "Need to block brute force" | Private server; `enable_registration: false` already closes the main attack vector; Synapse's own `rc_login` handles login rate limiting | Synapse login rate limiting is sufficient |
| CDN for media | "Improve load times" | 8 users in the same country; Synapse media proxy via nginx is fast enough | Direct nginx → Synapse proxy is correct |
| Separate nginx containers for app vs Synapse | "Separation of concerns" | One nginx container handling both the SPA and the Synapse proxy is the documented Synapse pattern; splitting adds complexity with no benefit | Single nginx, two location contexts |
| SSL certificate pinning | "Better security" | Incompatible with 90-day Let's Encrypt rotation; would require updating pins every renewal | Standard Let's Encrypt auto-renewal is correct |

---

## Feature Dependencies

```
[HTTPS on port 443]
    requires --> [Let's Encrypt cert exists on disk]
                     requires --> [HTTP-only nginx serving /.well-known/acme-challenge/]
                                      (bootstrap: nginx starts HTTP-only, cert issued, nginx reconfigured for TLS)

[Synapse in docker-compose]
    requires --> [synapse_data named volume]
    requires --> [homeserver.yaml production config]
                     requires --> [public_baseurl = final HTTPS domain]
                                      requires --> [DNS A record pointing to server IP]
                                      NOTE: public_baseurl cannot be changed after first start
                                            (embedded in signing keys + room IDs)

[nginx Synapse proxy block]
    requires --> [Synapse container on same Docker network]
    enhances --> [media uploads] (client_max_body_size must match max_upload_size)

[Automated cert renewal]
    requires --> [certbot renew can reach ACME challenge on port 80]
                     requires --> [port 80 still active after HTTPS redirect, with acme-challenge carve-out]
    requires --> [nginx reload signal after successful renewal]

[DEPLOY.md]
    documents --> [all of the above in correct bootstrap order]
```

### Dependency Notes

- **Cert bootstrap is the hardest sequencing problem:** The SSL nginx block references cert files that don't exist yet. Solution: commit two nginx configs (http-only for bootstrap, full-TLS for production), or use a bootstrap script that starts nginx with only the HTTP block, runs certbot, then restarts nginx with the full TLS config.

- **`public_baseurl` must be correct before first Synapse start:** This value is embedded into the server's signing keys and into all room IDs created on the server. Changing it later requires migrating or abandoning all existing rooms. Set it to the final HTTPS domain from day one.

- **`rc_message` requires full Synapse restart:** Rate limit config changes are NOT applied by `kill -HUP` or `docker compose restart --no-deps`. Only a full container stop+start applies new ratelimits (confirmed Synapse issue #7794). Document this in DEPLOY.md.

- **`client_max_body_size` must equal `max_upload_size`:** Mismatch produces split behavior — nginx returns 413 before Synapse sees the request if file > nginx limit; Synapse returns its own error if file > Synapse limit but < nginx limit. Set both to 50M.

- **Authorization headers must flow through nginx unmodified:** The app uses Bearer tokens for Synapse Admin API and for authenticated media endpoints (Synapse 1.146+ requires auth on all media, per PROJECT.md). Standard `proxy_pass` passes Authorization headers through by default. Do not add `proxy_set_header Authorization ""`.

---

## MVP Definition

This is not a concept-validation MVP — the product is already validated and shipped. This MVP is
"minimum viable production server."

### Launch With (v1.3 — all blocking)

- [ ] Synapse service in docker-compose.yml with persistent volume
- [ ] nginx config: HTTPS port 443 + HTTP to HTTPS redirect on port 80
- [ ] nginx: `location ~ ^(/_matrix|/_synapse)` block proxying to Synapse
- [ ] nginx: `client_max_body_size 50M`, correct proxy headers, 90s read timeout
- [ ] nginx: `/.well-known/matrix/client` static JSON response
- [ ] nginx: `/.well-known/matrix/server` static JSON response (or `serve_server_wellknown: true` in Synapse)
- [ ] nginx: ACME challenge location block on port 80 (preserved even after HTTPS redirect)
- [ ] homeserver.yaml production template: `enable_registration: false`, `public_baseurl`, `rc_message` raised, `max_upload_size: 50M`, `suppress_key_server_warning: true`
- [ ] Let's Encrypt cert issuance via certbot
- [ ] Automated cert renewal with nginx reload deploy-hook
- [ ] `.env.example` documenting all required variables
- [ ] DEPLOY.md: DNS setup, port requirements, bootstrap sequence, secrets, verify checklist

### Add After Validation

- [ ] PostgreSQL — only if SQLite shows performance or locking issues under real load
- [ ] Synapse healthcheck in docker-compose — low-priority improvement to startup ordering
- [ ] Backup documentation — add to DEPLOY.md once initial deploy is confirmed working

### Future Consideration

- [ ] TURN server — only when cross-network voice reports come in
- [ ] Prometheus/Grafana — only if any admin wants dashboards
- [ ] Synapse workers — never at this scale without strong evidence of need

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| HTTPS + nginx Synapse proxy | HIGH — app broken without it | LOW | P1 |
| Synapse in docker-compose | HIGH — required to run | LOW-MEDIUM | P1 |
| `enable_registration: false` | HIGH — security | LOW | P1 |
| `public_baseurl` HTTPS | HIGH — media broken without it | LOW | P1 |
| `rc_message` rate limit raised | HIGH — voice breaks without it | LOW | P1 |
| `client_max_body_size` 50M | HIGH — file uploads fail without it | LOW | P1 |
| Let's Encrypt cert + renewal | HIGH — HTTPS needs it | MEDIUM | P1 |
| `.well-known/matrix/client` | MEDIUM — auto-discovery | LOW | P2 |
| `.well-known/matrix/server` | LOW — private server, federation unused | LOW | P2 |
| DEPLOY.md | HIGH — operational necessity | LOW | P1 |
| `.env.example` | MEDIUM — prevents config errors | LOW | P1 |
| PostgreSQL | LOW — SQLite fine at this scale | MEDIUM | P3 |
| Monitoring stack | NONE at this scale | HIGH | skip |
| TURN server | LOW — same-network assumption | MEDIUM | skip |
| Synapse workers | NONE at this scale | HIGH | skip |

---

## Matrix-Specific nginx Requirements (Verified Against Synapse Docs)

**Required location block pattern (MEDIUM confidence — from official docs + multiple confirmed sources):**

```nginx
location ~ ^(/_matrix|/_synapse) {
    proxy_pass http://synapse:8008;        # NO trailing slash — critical
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Host $host;
    client_max_body_size 50M;
    proxy_read_timeout 90s;
}
```

The official Synapse docs use `^(/_matrix|/_synapse/client)` but the admin dashboard needs
`/_synapse/admin` too — include all of `/_synapse` to cover both client and admin sub-paths.

**Authorization header passthrough is automatic** — plain `proxy_pass` passes all request headers
including Authorization. The existing codebase relies on this for every authenticated API call.

**`proxy_set_header X-Forwarded-Proto $scheme`** is required for Synapse to know it is behind HTTPS
and correctly validate TLS-related checks.

## Synapse homeserver.yaml Critical Settings

Settings that must differ from defaults (HIGH confidence — official Synapse config docs):

| Setting | Default | Production Value | Reason |
|---------|---------|-----------------|--------|
| `enable_registration` | true | `false` | Closed server; no sign-up UI |
| `public_baseurl` | unset | `https://your-domain.tld` | Required for correct MXC URL construction |
| `rc_message.per_second` | 0.2 | 2.0 | WebRTC ICE candidate bursts during voice setup |
| `rc_message.burst_count` | 10 | 100 | Same reason — confirmed problem in dev |
| `max_upload_size` | 50M | `50M` explicit | Match nginx; make the value visible |
| `suppress_key_server_warning` | false | `true` | Reduces noisy log output |
| `serve_server_wellknown` | false | `true` | Simplest way to serve `.well-known/matrix/server` |

Settings to leave at defaults:
- `database` — SQLite at `/data/homeserver.db` is fine for 8 users
- `media_store_path` — defaults to `/data/media_store` inside volume
- `trusted_key_servers` — `matrix.org` default is correct for a private server

## Let's Encrypt Renewal Pattern

**Host-level certbot (recommended for this project):**
1. Install certbot on the Hetzner host (not in Docker)
2. Start nginx HTTP-only (no SSL block yet)
3. Run `certbot certonly --webroot -w /var/www/certbot -d your-domain.tld`
4. Cert lands in `/etc/letsencrypt/live/your-domain.tld/`
5. Volume-mount certs into nginx container (or copy to bind mount path)
6. Update nginx.conf to include the SSL server block
7. `docker compose restart frontend`
8. Add host cron: `0 12 * * * certbot renew --quiet --deploy-hook "docker compose -f /path/to/docker-compose.yml exec frontend nginx -s reload"`

The deploy-hook `nginx -s reload` applies new cert without stopping nginx — zero downtime.

---

## Sources

- Synapse reverse proxy documentation: [element-hq.github.io/synapse/latest/reverse_proxy.html](https://element-hq.github.io/synapse/latest/reverse_proxy.html)
- Synapse configuration manual: [matrix-org.github.io/synapse/latest/usage/configuration/config_documentation.html](https://matrix-org.github.io/synapse/latest/usage/configuration/config_documentation.html)
- Synapse server delegation (well-known): [matrix-org.github.io/synapse/latest/delegate.html](https://matrix-org.github.io/synapse/latest/delegate.html)
- Synapse using Postgres: [matrix-org.github.io/synapse/latest/postgres.html](https://matrix-org.github.io/synapse/latest/postgres.html)
- Synapse Docker Hub: [hub.docker.com/r/matrixdotorg/synapse](https://hub.docker.com/r/matrixdotorg/synapse)
- Synapse ratelimit reload limitation: [github.com/matrix-org/synapse/issues/7794](https://github.com/matrix-org/synapse/issues/7794)
- Synapse authenticated media (1.139+): [github.com/element-hq/synapse/issues/17663](https://github.com/element-hq/synapse/issues/17663)
- Certbot automated renewal patterns: [community.letsencrypt.org](https://community.letsencrypt.org/t/renew-cert-without-stop-start-nginx-docker-container/206250)
- Hetzner CX22 specs: 2 vCPU / 4 GB RAM / 40 GB disk

---
*Feature research for: Production deployment — Synapse + nginx + Let's Encrypt on Hetzner CX22*
*Researched: 2026-03-09*

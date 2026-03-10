# Phase 19: Let's Encrypt Bootstrap + Renewal - Research

**Researched:** 2026-03-10
**Domain:** certbot/certbot Docker, nginx TLS, Let's Encrypt HTTP-01 challenge, docker compose renewal loop
**Confidence:** HIGH

## Summary

Phase 19 solves the Let's Encrypt bootstrap deadlock: nginx won't start without TLS certificate files, but certbot can't issue a certificate without nginx serving HTTP on port 80. The solution is a deliberate two-stage deploy sequence — run the existing HTTP-only nginx first (Phase 18's nginx.conf is already wired for ACME challenges), issue the certificate with `certbot certonly --webroot`, then add the TLS server block to nginx.conf and rebuild the frontend image. The Phase 18 nginx.conf already has `location /.well-known/acme-challenge/ { root /var/www/certbot; }` in place, so Phase 19 only needs to (1) add the certbot service to compose with shared volumes, (2) update nginx.conf with a port 443 server block and HTTP→HTTPS redirect, and (3) expose port 443 on the frontend service. Renewal is a `while :; do certbot renew; sleep 12h & wait $!; done` loop running inside the certbot container — certbot skips renewal when more than 30 days remain, so 12-hour polling is safe.

**Primary recommendation:** Use `certbot/certbot:latest` with webroot plugin, two named volumes (`letsencrypt` and `acme_webroot`), shared between the frontend and certbot services. The deployer runs `docker compose run --rm certbot certonly --webroot ...` once (using `--staging` first), then edits nginx.conf to add TLS, then rebuilds. After first real cert issuance, the certbot service runs permanently for renewal.

**Critical constraint:** Use `--staging` for ALL test runs. Let's Encrypt enforces 5 duplicate certificates per domain per week — a misconfiguration loop will exhaust the real quota fast. Only drop `--staging` for the final production issuance.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| TLS-01 | nginx serves app and Matrix API on HTTPS port 443 with Let's Encrypt certificate | nginx TLS server block pattern documented; ssl_certificate paths from letsencrypt volume |
| TLS-02 | HTTP (port 80) redirects to HTTPS; ACME challenge path served for certbot webroot challenge | return 301 redirect on port 80 server block; acme-challenge location already wired in Phase 18 |
| TLS-03 | certbot service added to compose with shared volumes; 12-hour renewal loop configured | certbot/certbot image renewal loop entrypoint pattern documented |
</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| certbot/certbot | latest (v4.x as of 2025) | Obtain and renew Let's Encrypt certificates | Official EFF image; maintained by Let's Encrypt authors |
| nginx:alpine | (already in Containerfile stage 2) | Serve TLS; nginx.conf baked at build time | Already in use; Phase 19 only edits nginx.conf |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| certbot webroot plugin | (bundled in certbot image) | HTTP-01 challenge via shared directory | When nginx is already serving port 80 — matches this project |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| certbot webroot | certbot standalone | Standalone requires stopping nginx entirely during issuance — worse for bootstrap |
| certbot webroot | acme.sh | acme.sh is lighter but not the EFF reference implementation; webroot is simpler for this use case |
| certbot/certbot service renewal loop | cron on host | Cron requires host-level setup outside compose — violates the "single compose up" deployment model |

**Installation:**
```bash
# No npm install needed. certbot/certbot is a Docker image pulled at compose up.
# In docker-compose.yml:
#   image: certbot/certbot:latest
```

## Architecture Patterns

### Recommended Volume Structure

```
named volumes:
  letsencrypt          # /etc/letsencrypt inside certbot; /etc/letsencrypt (ro) inside frontend
  acme_webroot         # /var/www/certbot inside certbot; /var/www/certbot inside frontend
```

The frontend (nginx:alpine) container gets both volumes:
- `acme_webroot` mounted read-only at `/var/www/certbot` — lets nginx serve ACME challenge files
- `letsencrypt` mounted read-only at `/etc/letsencrypt` — lets nginx read the issued certificate

The certbot container gets both volumes read-write: writes challenge files, writes issued certs.

### Recommended Project Structure

nginx.conf changes for Phase 19:
```
nginx.conf (modified from Phase 18):
├── server block on port 80    # HTTP: ACME challenge + 301 redirect everything else
└── server block on port 443   # HTTPS: all existing proxy logic moved here + TLS directives
```

docker-compose.yml changes:
```
frontend service:
  ports: ["80:80", "443:443"]   # add 443
  volumes: [letsencrypt:ro, acme_webroot:ro]

certbot service (new):
  image: certbot/certbot:latest
  volumes: [letsencrypt:rw, acme_webroot:rw]
  entrypoint: renewal loop

volumes (new):
  letsencrypt:
  acme_webroot:
```

### Pattern 1: Two-Phase Bootstrap Sequence

**What:** The deployer runs commands in order on the Hetzner host to break the bootstrap deadlock.
**When to use:** First deploy only. Renewal handles itself after this.

```
BOOTSTRAP SEQUENCE (deployer runs on Hetzner host):

Step 1 — Start HTTP-only stack (Phase 18 nginx.conf, no port 443 yet)
  docker compose up -d frontend

Step 2 — Issue staging cert first (verify domain + config, no quota burned)
  docker compose run --rm certbot certonly \
    --webroot -w /var/www/certbot \
    --staging \
    --email YOUR_EMAIL \
    --agree-tos \
    --no-eff-email \
    -d YOUR_DOMAIN

Step 3 — Verify staging cert was written
  docker compose run --rm certbot certificates

Step 4 — Delete staging cert
  docker compose run --rm certbot delete --cert-name YOUR_DOMAIN

Step 5 — Issue real cert
  docker compose run --rm certbot certonly \
    --webroot -w /var/www/certbot \
    --email YOUR_EMAIL \
    --agree-tos \
    --no-eff-email \
    -d YOUR_DOMAIN

Step 6 — Edit nginx.conf to add TLS server block (see Pattern 2 below)
Step 7 — Rebuild frontend image
  docker compose build frontend

Step 8 — Restart stack with TLS config
  docker compose up -d
```

### Pattern 2: nginx.conf TLS Server Block

**What:** The final nginx.conf structure after Phase 19. The port 80 server block loses all proxy logic (replaced by 301 redirect + ACME exception); all proxy logic moves to the port 443 server block.
**When to use:** After cert is issued (Step 6 above).

```nginx
# Source: official nginx docs + community-verified pattern
# Phase 19 nginx.conf structure

# HTTP: ACME challenge stays on port 80, everything else redirects
server {
    listen 80;
    server_name YOUR_DOMAIN;

    # ACME challenge — must remain on port 80 for renewal
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    # Redirect all other HTTP traffic to HTTPS
    location / {
        return 301 https://$host$request_uri;
    }
}

# HTTPS: all proxy logic lives here
server {
    listen 443 ssl;
    server_name YOUR_DOMAIN;

    # TLS certificate (written by certbot to letsencrypt volume)
    ssl_certificate /etc/letsencrypt/live/YOUR_DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/YOUR_DOMAIN/privkey.pem;

    # Modern TLS — TLSv1.2 minimum (TLSv1.3 preferred)
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;

    # Session caching (performance)
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    # NOTE: ssl_stapling is intentionally omitted.
    # Let's Encrypt discontinued OCSP support in 2025 — stapling directives
    # produce a warning and have no effect with LE certs.

    # All proxy logic from Phase 18 port 80 block moves here unchanged:
    client_max_body_size 50M;
    gzip on;
    ...Matrix proxy location...
    ...sheets proxy location...
    ...well-known locations...
    ...SPA fallback...
}
```

### Pattern 3: certbot Service Renewal Loop

**What:** The certbot container runs an infinite 12-hour loop calling `certbot renew`. Certbot skips renewal when >30 days remain on the cert — so 12-hour polling is safe and won't burn API quota.
**When to use:** Always running after first cert issuance.

```yaml
# Source: widely-verified community pattern (EFF certbot Docker docs)
certbot:
  image: certbot/certbot:latest
  restart: unless-stopped
  volumes:
    - letsencrypt:/etc/letsencrypt
    - acme_webroot:/var/www/certbot
  entrypoint: >
    /bin/sh -c 'trap exit TERM;
    while :; do
      certbot renew;
      sleep 12h & wait $${!};
    done'
  depends_on:
    - frontend
```

The `trap exit TERM` ensures `docker compose stop` cleanly terminates the loop.
`sleep 12h & wait $!` allows `docker stop` SIGTERM to interrupt the sleep.

### Pattern 4: nginx Reload After Renewal

**What:** After certbot renews a cert, nginx must reload to pick up the new cert files. The nginx:alpine image starts nginx as PID 1. The cleanest approach is a periodic reload loop baked into the nginx container startup, OR a `--deploy-hook` passed to certbot renew.

**Recommended approach for this project:** Periodic nginx reload inside the frontend container via a script in `/docker-entrypoint.d/`. This avoids the certbot container needing Docker socket access (security risk).

```bash
# /docker-entrypoint.d/99-autoreload.sh (mounted into frontend container)
# Source: widely-verified nginx+certbot community pattern
#!/bin/sh
while :; do
  sleep 8h & wait $!
  nginx -t && nginx -s reload
done &
```

The script runs in the background; nginx reloads every 8 hours. Since certbot renews every 12 hours and nginx reloads every 8 hours, the new cert is picked up within 8 hours of renewal — well within the 90-day cert validity window.

**Simpler alternative:** Use a single `nginx -s reload` in a `--deploy-hook` passed to `certbot renew` via the certbot service command. Requires the certbot container to exec into the frontend container, which requires the Docker socket mounted — not recommended for this project's security posture.

**Recommended for this project:** The 8-hour periodic reload via `/docker-entrypoint.d/` script. No Docker socket required.

### Anti-Patterns to Avoid

- **certbot standalone plugin:** Requires nginx to be stopped during issuance. Breaks existing connections. Use webroot instead.
- **`server_name _;` in the TLS server block:** The wildcard catch-all should only be on HTTP. The TLS server block must have the actual domain name for cert matching.
- **Hardcoded cert paths without YOUR_DOMAIN placeholder comments:** Deployer must substitute the actual domain in ssl_certificate paths — make this obvious in nginx.conf comments.
- **Skipping `--staging` on first run:** If the real cert issuance fails 5 times in a week (rate limit), the domain is locked out for 7 days. Always test with `--staging` first.
- **Omitting `trap exit TERM` in renewal loop:** Without it, `docker compose stop` hangs waiting for the sleep subprocess to exit.
- **Port 443 not exposed on frontend service:** docker-compose.yml must add `"443:443"` to the frontend ports — Phase 18 only had `"80:80"`.
- **Forgetting to rebuild frontend after nginx.conf edit:** nginx.conf is baked into the image at build time (`COPY nginx.conf /etc/nginx/conf.d/default.conf` in Containerfile). `docker compose up -d` alone does NOT pick up nginx.conf changes.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Certificate issuance + renewal | Custom ACME client script | certbot/certbot image | EFF reference implementation; handles rate limits, staging, retries, renewal config files |
| 12-hour renewal scheduling | cron on host, systemd timer | While loop in certbot entrypoint | Stays inside compose stack; no host-level setup required |
| nginx autoreload after cert renewal | Custom file watcher | `/docker-entrypoint.d/` script + periodic nginx -s reload | Standard nginx:alpine hook directory; zero-downtime reload built into nginx |

**Key insight:** certbot handles all the ACME protocol complexity — CSR generation, challenge file placement, chain assembly, renewal config persistence, rate-limit awareness, and staging/production switching. The shell renewal loop is 4 lines and is the entire "scheduling system" needed.

## Common Pitfalls

### Pitfall 1: Let's Encrypt Rate Limit Exhaustion
**What goes wrong:** Deployer skips `--staging` and runs `certbot certonly` multiple times debugging config issues. After 5 duplicate certs in one week, domain is rate-limited for 7 days.
**Why it happens:** The real ACME endpoint is used by default. Staging is opt-in.
**How to avoid:** Always use `--staging` until the ACME challenge succeeds (cert written to `/etc/letsencrypt/live/YOUR_DOMAIN/`). Only run without `--staging` once config is verified.
**Warning signs:** certbot output says "too many certificates already issued for exact set of domains."

### Pitfall 2: nginx.conf Not Rebuilt After Edit
**What goes wrong:** Deployer edits nginx.conf to add TLS server block, runs `docker compose up -d`, but nginx still serves the old HTTP-only config.
**Why it happens:** nginx.conf is `COPY`'d into the image at build time in the Containerfile. `docker compose up -d` starts the existing image — it does not rebuild.
**How to avoid:** After every nginx.conf edit, run `docker compose build frontend` before `docker compose up -d`.
**Warning signs:** Browser still gets HTTP (no TLS) after `docker compose up -d`.

### Pitfall 3: acme_webroot Volume Not Mounted on Frontend
**What goes wrong:** certbot writes the challenge file to the `acme_webroot` volume but nginx returns 404 for `/.well-known/acme-challenge/TOKEN`.
**Why it happens:** The acme_webroot named volume must be mounted on BOTH the certbot service (write) and the frontend service (read). If only mounted on certbot, nginx can't serve it.
**How to avoid:** In docker-compose.yml, mount `acme_webroot:/var/www/certbot:ro` on the frontend service AND `acme_webroot:/var/www/certbot:rw` on certbot.
**Warning signs:** certbot output: "Challenge failed" with HTTP 404 on `.well-known/acme-challenge/`.

### Pitfall 4: port 443 Not Exposed on Frontend
**What goes wrong:** TLS nginx config works but browsers get "connection refused" on HTTPS.
**Why it happens:** Phase 18 docker-compose.yml only maps `80:80`. Phase 19 must add `443:443` to the frontend service ports.
**How to avoid:** Add `- "443:443"` to `frontend.ports` in docker-compose.yml alongside the existing `- "80:80"`.
**Warning signs:** `curl -k https://YOUR_DOMAIN` returns "connection refused."

### Pitfall 5: Cert Path in nginx.conf Uses Wrong Domain
**What goes wrong:** nginx fails to start because `ssl_certificate /etc/letsencrypt/live/YOUR_DOMAIN/fullchain.pem` resolves to the placeholder "YOUR_DOMAIN" rather than the real domain.
**Why it happens:** nginx.conf has a `YOUR_DOMAIN` placeholder that the deployer must substitute before building. The cert path must match the domain passed to `certbot certonly -d`.
**How to avoid:** Document clearly in nginx.conf comments that `YOUR_DOMAIN` must be replaced. The same placeholder already exists in the `.well-known/matrix` blocks from Phase 18.
**Warning signs:** `docker compose run --rm frontend nginx -t` fails with "cannot load certificate."

### Pitfall 6: Frontend Service Starts Before Cert Exists
**What goes wrong:** After Phase 19 nginx.conf is baked in, `docker compose up -d` fails because nginx can't find `fullchain.pem` (cert not yet issued).
**Why it happens:** The two-phase bootstrap must be run in order. The full TLS nginx.conf cannot be the default config until the cert exists.
**How to avoid:** The bootstrap sequence (issue cert first, then rebuild with TLS config) must be followed. Consider providing a separate `nginx.conf.http-only` and `nginx.conf.tls` in the repo, or clearly documenting that nginx.conf edits happen in Step 6 of bootstrap.
**Warning signs:** `docker compose up` immediately exits with nginx error "cannot load PEM certificate."

## Code Examples

Verified patterns from official and community sources:

### certbot Service in docker-compose.yml

```yaml
# Source: community-verified pattern; EFF certbot Docker Hub image
certbot:
  image: certbot/certbot:latest
  restart: unless-stopped
  volumes:
    - letsencrypt:/etc/letsencrypt
    - acme_webroot:/var/www/certbot
  entrypoint: >
    /bin/sh -c 'trap exit TERM;
    while :; do
      certbot renew;
      sleep 12h & wait $${!};
    done'
  depends_on:
    - frontend
```

### frontend Service Additions (docker-compose.yml)

```yaml
# Source: this project's docker-compose.yml — additions for Phase 19
frontend:
  # ... existing build/restart config ...
  ports:
    - "80:80"
    - "443:443"   # ADD: Phase 19 TLS
  volumes:
    - letsencrypt:/etc/letsencrypt:ro   # ADD: Phase 19 — read certs
    - acme_webroot:/var/www/certbot:ro  # ADD: Phase 19 — serve ACME challenge

# Also add to top-level volumes:
volumes:
  letsencrypt:
  acme_webroot:
  # ... existing volumes ...
```

### One-Time certbot certonly Command (Bootstrap Step 5)

```bash
# Source: certbot official docs — webroot plugin
# Run on Hetzner host after HTTP-only stack is up:

# STAGING FIRST (test):
docker compose run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  --staging \
  --email YOUR_EMAIL \
  --agree-tos \
  --no-eff-email \
  -d YOUR_DOMAIN

# PRODUCTION (only after staging succeeds):
docker compose run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  --email YOUR_EMAIL \
  --agree-tos \
  --no-eff-email \
  -d YOUR_DOMAIN
```

### nginx.conf Port 80 Block (Phase 19 Final)

```nginx
# Source: nginx docs + certbot community pattern
server {
    listen 80;
    server_name YOUR_DOMAIN;

    # ACME challenge — must stay on HTTP for renewal
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    # Redirect everything else to HTTPS
    location / {
        return 301 https://$host$request_uri;
    }
}
```

### nginx.conf Port 443 Block (Phase 19 Final)

```nginx
# Source: nginx docs, Let's Encrypt community, 2025 TLS recommendations
server {
    listen 443 ssl;
    server_name YOUR_DOMAIN;

    ssl_certificate /etc/letsencrypt/live/YOUR_DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/YOUR_DOMAIN/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    # NOTE: ssl_stapling intentionally omitted — Let's Encrypt discontinued OCSP in 2025

    client_max_body_size 50M;
    gzip on;
    gzip_types text/html text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1024;

    # (all existing location blocks from Phase 18 port 80 server block move here)
    location ~ ^(/_matrix|/_synapse) { ... }
    location /sheets { ... }
    location = /.well-known/matrix/client { ... }
    location = /.well-known/matrix/server { ... }
    root /usr/share/nginx/html;
    location / { try_files $uri $uri/ /index.html; }
}
```

### Verify Cert Was Issued

```bash
# Run on Hetzner host after certbot certonly:
docker compose run --rm certbot certificates
# Expect: Certificate Name: YOUR_DOMAIN, Expiry Date: ~90 days

# After TLS is live, verify from any machine:
curl -I https://YOUR_DOMAIN
# Expect: HTTP/2 200 or 301, no certificate warning
```

### Verify Renewal Dry-Run (TLS-03 success criterion)

```bash
# Run after full stack is up (TLS nginx + certbot renewal service):
docker compose exec certbot certbot renew --dry-run
# Expect: "Congratulations, all simulated renewals succeeded"
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| ssl_stapling with Let's Encrypt | Omit ssl_stapling | 2025 — LE discontinued OCSP | No functional change; removes harmless warning |
| nginx + certbot via host packages | certbot/certbot Docker image | 2019+ | Keeps entire stack containerized |
| Cron on host for renewal | While loop inside certbot container | 2020+ | No host-level setup needed |
| http2 directive in listen line (nginx <1.25) | http2 at server level | nginx 1.25+ | Syntax changed; nginx:alpine ships recent version |

**Deprecated/outdated:**
- `listen 443 ssl http2;`: The `http2` on the `listen` directive is deprecated in nginx 1.25+. Use `http2 on;` as a separate directive in the server block, or simply omit (HTTP/2 is still negotiated via ALPN). The nginx:alpine image ships nginx 1.27+ — use `http2 on;` or omit entirely.
- OCSP stapling (`ssl_stapling on; ssl_trusted_certificate ...`): No effect with Let's Encrypt certificates as of 2025.

## Open Questions

1. **nginx autoreload — script vs. periodic reload**
   - What we know: nginx must reload after cert renewal to load new cert files; certbot writes to the letsencrypt volume
   - What's unclear: Whether a `/docker-entrypoint.d/99-autoreload.sh` script survives the `COPY nginx.conf` image rebuild, or needs to be added to the Containerfile
   - Recommendation: Add a `COPY scripts/99-autoreload.sh /docker-entrypoint.d/` line to the Containerfile stage 2. The script runs once at container start, spawns a background loop. This is cleaner than requiring the deployer to manually reload.

2. **`server_name` in nginx.conf — wildcard vs. domain name**
   - What we know: The Phase 18 nginx.conf uses `server_name _;` (catch-all wildcard). TLS server blocks need the real domain for certificate matching.
   - What's unclear: Whether the Phase 20 DEPLOY.md will handle the `YOUR_DOMAIN` substitution, or Phase 19 should make it a build arg.
   - Recommendation: Keep `YOUR_DOMAIN` as a manual placeholder in nginx.conf with a clear deployer comment, consistent with Phase 18's existing `YOUR_DOMAIN` placeholders in the well-known blocks. DEPLOY.md (Phase 20) documents the substitution step.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Manual / shell verification (no automated test framework in this project) |
| Config file | none |
| Quick run command | `docker compose run --rm certbot certbot renew --dry-run` |
| Full suite command | `curl -I https://YOUR_DOMAIN && docker compose run --rm certbot certbot renew --dry-run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TLS-01 | HTTPS port 443 with valid LE cert; no browser warning | smoke | `curl -I https://YOUR_DOMAIN` (expect HTTP/2 200) | ❌ Wave 0 — manual |
| TLS-02 | HTTP port 80 redirects to HTTPS; ACME path served | smoke | `curl -I http://YOUR_DOMAIN` (expect 301); `curl http://YOUR_DOMAIN/.well-known/acme-challenge/test` (expect 404 or file response) | ❌ Wave 0 — manual |
| TLS-03 | certbot renewal loop running; dry-run succeeds | smoke | `docker compose exec certbot certbot renew --dry-run` (expect "simulated renewals succeeded") | ❌ Wave 0 — manual |

### Sampling Rate

- **Per task commit:** `docker compose run --rm frontend nginx -t` (nginx config syntax check)
- **Per wave merge:** Full smoke suite above
- **Phase gate:** All three TLS-* smoke tests pass before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] No automated test framework — all verification is manual shell commands
- [ ] `docker compose run --rm certbot certbot renew --dry-run` requires live cert to be issued first (staging or real) — Wave 0 must complete bootstrap before this can run

## Sources

### Primary (HIGH confidence)

- certbot official docs (eff-certbot.readthedocs.io) — webroot plugin, `--staging` flag, `--dry-run`, renewal config, rate limits
- nginx official docs — `ssl_certificate`, `ssl_protocols`, `ssl_session_cache`, `listen 443 ssl`, `return 301`
- This project's nginx.conf (Phase 18) — ACME challenge location already present, `YOUR_DOMAIN` placeholder convention established

### Secondary (MEDIUM confidence)

- [Mindsers Blog — nginx + certbot + Docker](https://mindsers.blog/en/post/https-using-nginx-certbot-docker/) — two-phase bootstrap, volume architecture, renewal service pattern; verified against official certbot and nginx docs
- [DEV Community — SSL in Docker Containers](https://dev.to/marrouchi/the-challenge-about-ssl-in-docker-containers-no-one-talks-about-32gh) — `init-letsencrypt.sh` bootstrap pattern with dummy certs; `trap exit TERM` renewal loop; periodic nginx reload script
- [blog.jarrousse.org — Elegant certbot + compose pattern](https://blog.jarrousse.org/2022/04/09/an-elegant-way-to-use-docker-compose-to-obtain-and-renew-a-lets-encrypt-ssl-certificate-with-certbot-and-configure-the-nginx-service-to-use-it/) — initiation compose file pattern, production nginx TLS config

### Tertiary (LOW confidence)

- [KBeezie — ssl_stapling ignored with LE 2025](https://kbeezie.com/nginx-ssl_stapling-ignored-ocsp-letsencrypt/) — OCSP stapling obsolete with LE; single source but consistent with LE public announcements
- [DEV Community — nginx TLS 2025 guide](https://dev.to/addwebsolutionpvtltd/ssltls-certificates-with-certbot-and-nginx-the-2025-guide-57p3) — modern cipher recommendations; not independently verified against nginx docs

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — certbot/certbot is the unambiguous standard; webroot plugin is the correct choice for running-nginx scenario
- Architecture: HIGH — two-phase bootstrap pattern is widely established; matches STATE.md locked decision; nginx TLS config directives are from official nginx docs
- Pitfalls: HIGH — rate limit, rebuild-after-edit, and volume mount issues are verified from both STATE.md and community sources; all rooted in known nginx/certbot mechanics
- nginx http2 deprecation: MEDIUM — nginx 1.25 changelog is clear; nginx:alpine version not pinned so worth confirming at build time

**Research date:** 2026-03-10
**Valid until:** 2026-06-10 (certbot and nginx:alpine are stable; LE rate limits are stable)

# Pitfalls Research

**Domain:** Production deployment — Synapse + nginx + Let's Encrypt on a single Hetzner VPS (v1.3)
**Researched:** 2026-03-09
**Confidence:** HIGH for nginx/Synapse proxy config (official Synapse docs confirmed via multiple sources); HIGH for Docker secrets non-Swarm limitation (Docker official docs); HIGH for Vite build-time env baking (Vite official docs + multiple implementation reports); MEDIUM for Let's Encrypt bootstrap ordering (community-verified patterns); MEDIUM for Synapse homeserver.yaml production hardening (official config docs + community guides)

---

## Critical Pitfalls

### Pitfall 1: nginx proxy_pass Trailing Slash Breaks Matrix Signature Verification

**What goes wrong:**
Writing `proxy_pass http://synapse:8008/;` (with a trailing slash) instead of `proxy_pass http://synapse:8008;` causes nginx to canonicalise the request URI before forwarding it. Matrix federation uses cryptographic signatures over the full request URI. When nginx strips the location prefix and rewrites the path, the URI the signature was computed against no longer matches what Synapse receives. This causes federation signature verification failures — remote servers cannot join rooms, send messages, or accept invites. The client-server API also misbehaves because path-based routing breaks.

**Why it happens:**
nginx documentation treats `proxy_pass` with a URI (including a bare `/`) differently from `proxy_pass` with just a host:port. With a URI present, nginx rewrites the request path. With host:port only, nginx forwards the original URI unchanged. The trailing slash is a natural instinct when writing proxy directives and the error is not obvious from nginx logs.

**How to avoid:**
Use `proxy_pass http://synapse:8008;` — no path, no trailing slash, ever. The official Synapse reverse proxy documentation explicitly warns: "Do not add a path (even a single /) after the port in proxy_pass, otherwise nginx will canonicalise the URI and cause signature verification errors."

Correct location block:
```nginx
location ~ ^(/_matrix|/_synapse) {
    proxy_pass http://synapse:8008;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Host $host;
    client_max_body_size 50M;
    proxy_http_version 1.1;
}
```

**Warning signs:**
- Federation errors: "Invalid signature for server" in Synapse logs
- Remote Matrix users cannot join rooms or messages fail to federate
- `/_synapse/admin/` returns 404 instead of 403/200 (path was rewritten)

**Phase to address:**
nginx configuration phase (Synapse proxy setup).

---

### Pitfall 2: nginx location Block Omits `/_synapse/admin/*` — Admin API Returns 404

**What goes wrong:**
The official Synapse nginx example uses `location ~ ^(/_matrix|/_synapse/client)`. This proxies `/_synapse/client/*` endpoints (used for some client APIs) but NOT `/_synapse/admin/*`. The existing app uses `/_synapse/admin/v1/` for all admin panel calls (`synapseAdminFetch()`). With this location block, admin API requests hit nginx's file-serving logic and return 404 because no file exists at that path.

**Why it happens:**
The Synapse docs example is conservative — it only exposes endpoints needed for a typical client-server setup. The `/_synapse/admin/` path is intentionally omitted in minimal examples because some operators prefer to block admin API access from the public internet. But this app requires the admin API to be reachable from the browser.

**How to avoid:**
Use `/_synapse` (without the `/client` suffix) to cover both client and admin Synapse namespaces:
```nginx
location ~ ^(/_matrix|/_synapse) {
    proxy_pass http://synapse:8008;
    ...
}
```
This proxies all `/_synapse/*` subpaths including admin. If tighter access control is needed, add an `allow`/`deny` block to restrict `/_synapse/admin/` to specific IPs.

**Warning signs:**
- Admin dashboard shows 404 on all API calls in production but works locally
- `curl https://your-domain/_synapse/admin/v1/server_version` returns nginx 404 page (HTML) instead of JSON

**Phase to address:**
nginx configuration phase (Synapse proxy setup).

---

### Pitfall 3: Synapse `x_forwarded: true` Missing in homeserver.yaml — Wrong Client IPs, Rate Limiting Breaks

**What goes wrong:**
Without `x_forwarded: true` in the Synapse listener configuration, Synapse reads the client IP as the nginx container's internal IP (e.g., `172.18.0.3`) instead of the real client IP from `X-Forwarded-For`. This has two consequences: (1) Synapse's IP-based rate limiting applies the same bucket to ALL clients because they all appear to come from the same nginx IP, so one user's burst exhausts the rate limit for everyone; (2) rate limit exemptions for trusted IPs do not apply correctly.

**Why it happens:**
This setting defaults to `false` in freshly generated `homeserver.yaml`. When Synapse runs directly (not behind a proxy), it correctly reads the TCP source IP. Behind nginx in Docker, the source IP is always the nginx container, not the real user.

**How to avoid:**
In `homeserver.yaml`, set:
```yaml
listeners:
  - port: 8008
    tls: false
    type: http
    x_forwarded: true
    resources:
      - names: [client, federation]
        compress: false
```

Do NOT set `bind_addresses: ['127.0.0.1']` in the Docker Synapse container — that is for bare-metal installs and will prevent the nginx container from reaching Synapse. In Docker, Synapse binds to `0.0.0.0` on the internal network and nginx is the only access point.

**Warning signs:**
- All Matrix client requests appear to originate from a single IP in Synapse logs
- Rate limit errors occur for all users simultaneously when one user sends bursts
- `/_matrix/client/v3/account/whoami` returns 429 during normal usage for everyone

**Phase to address:**
Synapse homeserver.yaml production configuration phase.

---

### Pitfall 4: Let's Encrypt Bootstrap Chicken-and-Egg — nginx Won't Start Without Certs, Certbot Needs nginx to Issue Certs

**What goes wrong:**
The standard nginx HTTPS configuration includes `ssl_certificate /etc/letsencrypt/live/domain/fullchain.pem`. On first deploy, this file does not exist. nginx fails to start with "cannot load certificate" and exits immediately. But the ACME HTTP-01 challenge requires nginx to be running on port 80 to serve `/.well-known/acme-challenge/` responses. The two services are mutually blocked.

**Why it happens:**
nginx validates certificate paths at startup and will not start if they are missing. Certbot cannot obtain a certificate without HTTP access to the server. This is a classic circular dependency.

**How to avoid:**
Two-phase deployment approach:

Phase A (first deploy only):
1. Start nginx with an HTTP-only config (no TLS, no certificate references). The nginx.conf already does this. Add a `/.well-known/acme-challenge/` location block that serves from a shared volume.
2. Run certbot as a one-shot container with the webroot authenticator, writing challenge files to the shared volume.
3. Wait for certbot to succeed and write certs to `/etc/letsencrypt/live/`.
4. Switch nginx.conf to the HTTPS config and reload.

In docker-compose.yml:
```yaml
certbot:
  image: certbot/certbot
  volumes:
    - certbot_certs:/etc/letsencrypt
    - certbot_www:/var/www/certbot
  # Run manually: docker compose run certbot certonly --webroot ...

nginx:
  volumes:
    - certbot_certs:/etc/letsencrypt:ro
    - certbot_www:/var/www/certbot:ro
```

nginx location for ACME:
```nginx
location /.well-known/acme-challenge/ {
    root /var/www/certbot;
}
```

For renewal, run certbot as a cron job or scheduled container; then `docker compose exec nginx nginx -s reload`.

**Warning signs:**
- nginx container exits immediately on first deploy (`docker compose logs nginx` shows "PEM_read_bio" error)
- Certbot returns "Connection refused" or "404 Not Found" for the challenge URL
- Certificates volume is empty on first run

**Phase to address:**
nginx TLS + Let's Encrypt setup phase.

---

### Pitfall 5: Docker Secrets with `external: true` Require Swarm — Fails on a Single VPS with `docker compose`

**What goes wrong:**
The existing `docker-compose.yml` declares `secrets` with `external: true`:
```yaml
secrets:
  couch_user:
    external: true
  couch_pw:
    external: true
```
`external: true` means Docker should look up the secret from the Swarm secret store (`docker secret create`). On a non-Swarm single VPS running plain `docker compose`, this fails at `docker compose up` with an error like "secret not found" or requires Swarm to be initialized. Docker Swarm is not appropriate for a single-node VPS deployment without the overhead of Swarm management.

**Why it happens:**
Docker secrets were designed for Swarm. The `external: true` syntax tells Compose to defer to the Swarm secret store. The `sheet-service` container currently reads `/run/secrets/couch_user` and `/run/secrets/couch_pw` via `COUCHDB_USER_FILE` / `COUCHDB_PASSWORD_FILE` environment variables — a valid pattern that works correctly once secrets are available. The problem is only in how secrets are sourced.

**How to avoid:**
Replace `external: true` with `file:`-based secrets pointing to local files not committed to git:
```yaml
secrets:
  couch_user:
    file: ./secrets/couch_user.txt
  couch_pw:
    file: ./secrets/couch_pw.txt
```

Create `./secrets/` directory with `.gitignore` covering it. Populate on the server during first deploy. The container-side `/run/secrets/` path behaviour is identical — Docker Compose mounts the file content at the expected path. The `_FILE` pattern in `sheet-service` continues to work unchanged.

Alternatively, for this project's simplicity needs, directly use environment variables in the compose file read from a `.env` file (already the pattern used by `couchdb` service with `COUCHDB_USER: ${COUCHDB_USER}`). The `.env` file should be in `.gitignore` and created on the server during deploy.

**Warning signs:**
- `docker compose up` fails with "secret 'couch_user' not found" or similar
- Attempting to run `docker secret create couch_user ...` — this command requires Swarm to be active
- `docker info | grep Swarm` shows `inactive`

**Phase to address:**
Docker Compose production configuration phase (secrets and credentials).

---

### Pitfall 6: VITE_HOMESERVER_URL Is Baked Into the JavaScript Bundle at Build Time — Cannot Be Changed at Runtime

**What goes wrong:**
Vite replaces `import.meta.env.VITE_HOMESERVER_URL` with a literal string during `vite build`. The compiled JavaScript bundle contains the hardcoded URL (e.g., `"http://localhost:8008"`). When the same image is deployed to production, the built-in URL points to localhost, not the production domain. The app loads, appears to work, but all Matrix API calls go to `http://localhost:8008` — which is unreachable from the user's browser.

The current docker-compose.yml passes the build arg:
```yaml
args:
  VITE_HOMESERVER_URL: ${VITE_HOMESERVER_URL}
```
This is the correct pattern — but it means the image MUST be rebuilt for each deployment environment. You cannot `docker pull` the same image and change the URL at runtime via `environment:`.

**Why it happens:**
Vite's static analysis replaces `import.meta.env.VITE_*` at build time. This is a feature (enables tree-shaking, dead code elimination) but means the compiled output is environment-specific. Unlike Node.js `process.env`, there is no runtime lookup.

**How to avoid:**
Ensure the production build is always triggered with the correct `VITE_HOMESERVER_URL` set in the `.env` file on the build machine (or VPS). Document this explicitly in DEPLOY.md:

```bash
# On the VPS, .env must contain:
VITE_HOMESERVER_URL=https://your-domain.com

# Then rebuild:
docker compose build frontend
docker compose up -d frontend
```

Never try to override `VITE_HOMESERVER_URL` via `docker compose run -e` — it has no effect on already-built bundles.

Do NOT expose `VITE_HOMESERVER_URL` as a secret or hide it — it is embedded in the JavaScript bundle and visible to any user who inspects the source. It is a public URL, not a credential.

**Warning signs:**
- App loads but immediately fails login with "network error" or "CORS" error
- Browser dev tools Network tab shows requests going to `localhost:8008` or the wrong URL
- `docker compose build --no-cache` resolves the issue after updating `.env`

**Phase to address:**
Frontend build and Docker configuration phase.

---

### Pitfall 7: Synapse `server_name` Is Permanent — Cannot Be Changed Without Losing All Data

**What goes wrong:**
The `server_name` in `homeserver.yaml` is the Matrix identity of the homeserver. All user IDs (`@user:server_name`), room IDs (`!room:server_name`), and event signatures are permanently tied to this value. If the server_name is set to a temporary value during testing (e.g., `localhost`, `192.168.1.100`, or a domain that later changes), the entire database must be wiped and recreated to change it. There is no migration path.

**Why it happens:**
Developers often run `docker run matrixdotorg/synapse generate` on their local machine to quickly generate a config, using whatever hostname is convenient. Then the generated `homeserver.yaml` is committed or copied to the VPS with the wrong `server_name`. The error only becomes visible when users log in and their user IDs contain the wrong domain.

**How to avoid:**
Set `server_name` to the final production domain (e.g., `your-domain.com`) from the very first config generation. Generate the config directly on the VPS or with the final domain explicitly specified:
```bash
docker run -it --rm \
  -v /path/to/synapse/data:/data \
  -e SYNAPSE_SERVER_NAME=your-domain.com \
  -e SYNAPSE_REPORT_STATS=no \
  matrixdotorg/synapse:latest generate
```

Commit the `server_name` value to the DEPLOY.md and make it a deployment checklist item. For this project, all user accounts are pre-provisioned — if `server_name` changes, all accounts must be recreated.

**Warning signs:**
- `homeserver.yaml` contains `server_name: localhost` or an IP address
- User IDs in the app show `@username:localhost` instead of `@username:your-domain.com`
- Synapse startup log warns "Server name does not match"

**Phase to address:**
Synapse homeserver.yaml production configuration phase (first step).

---

### Pitfall 8: nginx `client_max_body_size` Default of 1M Blocks File and Image Uploads

**What goes wrong:**
nginx defaults to `client_max_body_size 1m`. The app supports image uploads (clipboard paste, drag-drop) and file attachments. Synapse's default `max_upload_size` is 50M. Any file over 1MB uploaded through the app hits nginx first, which rejects it with HTTP 413 before the request reaches Synapse. The user sees a generic upload error with no indication that the file size limit is the cause.

**Why it happens:**
nginx's conservative default protects against abuse. The Synapse reverse proxy documentation explicitly notes this must be aligned, but it is easy to miss when focusing on routing configuration.

**How to avoid:**
In nginx config, set `client_max_body_size` to match or exceed Synapse's `max_upload_size`:
```nginx
location ~ ^(/_matrix|/_synapse) {
    proxy_pass http://synapse:8008;
    client_max_body_size 50M;
    ...
}
```

Also set in `homeserver.yaml`:
```yaml
max_upload_size: 50M
```

Keep both values in sync. If Synapse is configured for smaller uploads (e.g., 10M for a low-storage VPS), set nginx to match.

**Warning signs:**
- File uploads fail in the app with a generic error
- `docker compose logs nginx` shows 413 errors on `POST /_matrix/media/`
- Small images upload fine, files over 1MB fail

**Phase to address:**
nginx configuration phase + Synapse homeserver.yaml phase.

---

### Pitfall 9: Synapse Registration Left Enabled in Production — Open to Spam and Abuse

**What goes wrong:**
The dev `homeserver.yaml` has `enable_registration: true` and `enable_registration_without_verification: true` to allow creating test accounts easily. If this config is deployed to production unchanged, anyone who discovers the homeserver URL can self-register. For a private RPG group with pre-provisioned accounts, this means strangers can join the homeserver, read room history (if rooms have default join permissions), and consume server resources.

**Why it happens:**
The config generated for local dev is optimised for ease of account creation. There is no automatic "production hardening" step. The `enable_registration` flag is not prominently highlighted as a security concern in many deployment guides.

**How to avoid:**
The production `homeserver.yaml` template must explicitly set:
```yaml
enable_registration: false
```

Also disable:
```yaml
enable_registration_without_verification: false
```

User accounts are provisioned via the Synapse Admin API using `registration_shared_secret` or `admin` user. Keep `registration_shared_secret` in the production config but do not expose it. Document the account provisioning command in DEPLOY.md.

**Warning signs:**
- `curl https://your-domain/_matrix/client/v3/register` returns a registration flow (not an error)
- Unknown user IDs appear in the Synapse admin user list
- Synapse logs show registration attempts from unknown IPs

**Phase to address:**
Synapse homeserver.yaml production configuration phase.

---

### Pitfall 10: Synapse Data Volume Owned by Root — Container Startup Fails with Permission Denied

**What goes wrong:**
The Synapse Docker image runs as UID 991 (the `synapse` user). When the Docker volume or bind-mount directory is created by the host (or by a previous command run as root), the data directory is owned by root:root. Synapse cannot write its database, media store, or log files and exits immediately with "Permission denied: '/data/homeserver.yaml'" or "Permission denied: '/data/media_store'".

**Why it happens:**
When `docker compose up` creates a named volume for the first time, the volume is owned by root. If a bind mount is used, the host directory created by `mkdir` is owned by the user who ran mkdir (often root or the deploy user, not UID 991). The Synapse container's non-root user cannot write to it.

**How to avoid:**
For named volumes, Docker normally initialises the volume ownership from the container's declared `VOLUME` directive — but this only works reliably when the container is the first to write. The safest approach: before starting Synapse for the first time, run the config generation step (which runs as root and sets up the volume), then confirm the data directory is writable by UID 991.

For bind mounts: explicitly `chown 991:991 /path/to/synapse/data` on the host before starting the container.

Alternatively, use the `SYNAPSE_UID` and `SYNAPSE_GID` environment variables supported by the official Synapse Docker image to run Synapse as the host user:
```yaml
environment:
  SYNAPSE_UID: "1000"
  SYNAPSE_GID: "1000"
```

**Warning signs:**
- `docker compose logs synapse` shows "PermissionError" or "Permission denied" immediately at startup
- `ls -la /path/to/synapse/data` on host shows `root root` ownership
- Container restarts immediately (restart policy catches the crash)

**Phase to address:**
Synapse Docker volume and first-deploy setup phase.

---

### Pitfall 11: SQLite Database Used in Production — Will Not Handle Concurrent Writes, Causes Corruption Under Load

**What goes wrong:**
The Synapse Docker image defaults to SQLite for the database. For a small private group (~8 users), SQLite works initially. However, Matrix's event flow generates many concurrent writes — message sends, read receipts, presence updates, media uploads, sync polling from multiple clients. SQLite's file-level locking causes "database is locked" errors under concurrent access. Over time this leads to data corruption, dropped events, or Synapse crashes.

**Why it happens:**
SQLite is the default because it requires zero setup. The dev homeserver.yaml uses it. Guides often skip the database migration step for "small servers." At 8 users with the Synapse default config, problems may not manifest immediately but will appear once multiple users are actively chatting simultaneously.

**How to avoid:**
Use PostgreSQL from the first production deploy. Add a postgres service to docker-compose.yml. Configure homeserver.yaml with:
```yaml
database:
  name: psycopg2
  args:
    user: synapse
    password: ${POSTGRES_PASSWORD}
    database: synapse
    host: postgres
    port: 5432
    cp_min: 5
    cp_max: 10
```

Important: PostgreSQL for Synapse MUST be created with `LC_COLLATE='C'` and `LC_CTYPE='C'` and `ENCODING='UTF8'`. Without this, Synapse will refuse to start. The `POSTGRES_INITDB_ARGS` environment variable in the postgres service must be set:
```yaml
postgres:
  image: postgres:16-alpine
  environment:
    POSTGRES_INITDB_ARGS: "--lc-collate=C --lc-ctype=C --encoding=UTF8"
```

**Warning signs:**
- `homeserver.yaml` contains `name: sqlite3`
- Synapse logs show "database is locked" during active use
- Events stop appearing in chat intermittently

**Phase to address:**
Synapse Docker Compose integration phase (database setup).

---

### Pitfall 12: Synapse Rate Limits Block WebRTC ICE Candidate Signaling — Voice Chat Breaks in Production

**What goes wrong:**
WebRTC signaling in this app sends custom Matrix events (`net.shadownet.webrtc`) for offer, answer, and ICE candidates. ICE candidate gathering generates a burst of events — often 10–20 events in under a second per peer connection. Synapse's default `rc_message` rate limit (typically ~10 messages/second burst, 1/second sustained) throttles these events and returns 429. With 4+ users connecting to voice simultaneously, the burst of ICE events triggers rate limiting, candidates are dropped, and voice connections fail to establish.

The dev `homeserver.yaml` already raises these limits (`rc_message: per_second: 100, burst_count: 500` per PROJECT.md). This config must be carried forward to production — it is easy to forget when creating a fresh production config from the Synapse generate command.

**Why it happens:**
Fresh `homeserver.yaml` generation restores default rate limits. The production template needs to explicitly include the elevated limits. The failure mode (voice doesn't connect, or connects for some users but not others) is not obviously rate-limit related.

**How to avoid:**
The production `homeserver.yaml` template must include:
```yaml
rc_message:
  per_second: 100
  burst_count: 500

rc_join:
  per_second: 10
  burst_count: 50
```

Verify these settings survive the config generation step. Document in DEPLOY.md that default Synapse rate limits break the WebRTC signaling.

**Warning signs:**
- Voice chat works in local dev but not in production
- Synapse logs show 429 responses to `PUT /_matrix/client/v3/rooms/{roomId}/send/net.shadownet.webrtc/`
- ICE candidate events missing in browser dev tools during connection attempt

**Phase to address:**
Synapse homeserver.yaml production configuration phase.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Keep SQLite for production | No PostgreSQL setup overhead | Database locking under concurrent writes; no supported migration path later without wiping | Never for production — switch from day one |
| Use `.env` instead of file secrets | Simpler compose file; removes Swarm dependency | Credentials visible in process environment; leaked `.env` = full access | Acceptable for single-VPS private deployment if `.env` has 600 permissions and is not in git |
| HTTP-only nginx (skip Let's Encrypt) | No bootstrap complexity | Matrix clients reject insecure connections; authenticated media requires HTTPS in modern browsers | Never for any network-accessible deployment |
| Copy dev homeserver.yaml to production verbatim | Fast first deploy | Registration enabled, debug logging on, SQLite database, wrong rate limits | Never — always use a production-specific config |
| Rebuild frontend image on VPS | Avoid separate build pipeline | VPS build requires all dev dependencies and ~2+ min compile time; Hetzner CX22 (2 vCPU) will be slow | Acceptable for this project's scale; proper CI/CD is overkill for 8 users |
| Manual certificate renewal | No cronjob setup | Certificates expire after 90 days; service goes down silently | Never — always automate renewal on first deploy |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| nginx → Synapse | `proxy_pass http://synapse:8008/;` with trailing slash | `proxy_pass http://synapse:8008;` — no path, no slash |
| nginx → Synapse | Location block `/_synapse/client` only | Use `/_synapse` to cover admin API at `/_synapse/admin/` |
| nginx → Synapse | Default `client_max_body_size 1m` | Set `client_max_body_size 50M` in location block |
| certbot → nginx | nginx config references SSL cert on first deploy | Use HTTP-only nginx config for cert issuance; switch to HTTPS config after certs exist |
| Docker Compose → secrets | `external: true` on non-Swarm host | Use `file:` secrets pointing to gitignored local files, or plain `.env` variables |
| Vite → production URL | Setting `VITE_HOMESERVER_URL` in `environment:` at runtime | Must be an `ARG` at build time; document in DEPLOY.md that `.env` must be set before `docker compose build` |
| Synapse → nginx network | `bind_addresses: ['127.0.0.1']` in homeserver.yaml | Omit or use `['0.0.0.0']` — 127.0.0.1 is for bare-metal; in Docker the nginx container is not localhost |
| PostgreSQL → Synapse | Creating PostgreSQL without C locale | Must use `LC_COLLATE=C LC_CTYPE=C ENCODING=UTF8` — Synapse refuses to start otherwise |
| sheet-service → Synapse | sheet-service verifying Matrix tokens against `localhost:8008` | In Docker, Synapse is reachable at `http://synapse:8008` (service name), not localhost |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Synapse SQLite under concurrent sync | "database is locked" log errors; events dropped | Use PostgreSQL from first deploy | With 3+ users actively chatting simultaneously |
| nginx serving Synapse media without proxy buffering | Long response times for media; nginx worker processes blocked | Set `proxy_buffering off` for media endpoints or ensure adequate proxy buffer sizes | With multiple users viewing images concurrently |
| Let's Encrypt rate limit (5 certs/domain/week) | "too many certificates already issued" from certbot | Use `--staging` flag during initial testing; only run production cert issuance when config is confirmed working | After 5 failed issuance attempts in 7 days |
| Synapse media store on ephemeral volume | All uploaded images lost on container recreate | Mount media store to a persistent named volume | First time container is recreated (deploy, restart, etc.) |
| No nginx keepalive to Synapse | High connection overhead for Matrix clients with many sync requests | Add `proxy_http_version 1.1` and `proxy_set_header Connection ""` to Synapse location block | Under active use with 8 clients all long-polling |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| `enable_registration: true` in production | Any external user can create accounts and access rooms | Set `enable_registration: false` in production homeserver.yaml template |
| CouchDB port 5984 bound to `0.0.0.0` in production | CouchDB admin interface publicly accessible | Keep `127.0.0.1:5984:5984` binding from existing compose file; never change to `5984:5984` |
| `registration_shared_secret` committed to git | Anyone with repo access can create admin accounts | Keep homeserver.yaml out of git or use environment variable substitution for the secret value |
| Synapse data volume readable by other containers | Adjacent compromise reaches Matrix data | Use named volumes, not bind mounts to shared directories; ensure volume ownership is restricted |
| HTTP redirect missing — site accessible on port 80 | Matrix clients and browsers may use HTTP; tokens sent in cleartext | nginx must redirect all port 80 traffic to HTTPS; no exceptions except `/.well-known/acme-challenge/` |
| `VITE_HOMESERVER_URL` containing internal hostname | Bundle exposes internal network topology | Use the public domain in `VITE_HOMESERVER_URL`; never use docker service names or internal IPs |
| PostgreSQL port exposed to host | Database accessible without nginx or Synapse auth | Do not map PostgreSQL port in compose file; it should have no `ports:` entry |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| App deployed with wrong VITE_HOMESERVER_URL (localhost) | App loads but login fails with no explanation | Build checklist item: verify HOMESERVER_URL in `.env` before build; test login immediately after deploy |
| HTTP redirect not working — browser shows "not secure" | Users may share the HTTP URL which bypasses HTTPS | Test both `http://domain` (should redirect) and `https://domain` (should work) as deploy verification step |
| Synapse not in compose until after nginx is configured | Nginx starts, serves app, but all Matrix API calls return 502 | Add Synapse to compose and verify `/_matrix/client/versions` returns 200 before announcing deploy |
| Certificate auto-renewal not set up — expires after 90 days | Sudden TLS errors; all users locked out | Add renewal cron + nginx reload to deploy checklist as mandatory step, not optional |

---

## "Looks Done But Isn't" Checklist

- [ ] **server_name:** Confirm `homeserver.yaml` server_name matches the production domain — `grep server_name /path/to/homeserver.yaml` should NOT show `localhost` or an IP
- [ ] **Registration disabled:** `curl https://your-domain/_matrix/client/v3/register` should return `{"errcode":"M_FORBIDDEN","error":"Registration has been disabled"}` or similar, NOT a registration flow
- [ ] **nginx proxy_pass:** Verify no trailing slash — `grep proxy_pass nginx.conf` should show `http://synapse:8008;` without `/` at end
- [ ] **Admin API reachable:** `curl https://your-domain/_synapse/admin/v1/server_version` with admin token returns JSON, not nginx 404
- [ ] **Upload size:** Upload a 5MB image in chat — it should succeed without 413 error
- [ ] **HTTPS redirect:** `curl -I http://your-domain` should return 301/302 to HTTPS, not serve content
- [ ] **VITE_HOMESERVER_URL:** Open browser dev tools, search bundle JS for the URL string — confirm it contains the production domain, not localhost
- [ ] **Docker secrets:** `docker compose up` succeeds without Swarm — no "secret not found" errors; `docker info | grep Swarm` shows inactive
- [ ] **PostgreSQL locale:** Synapse startup log shows "Connected to PostgreSQL" without errors about collation
- [ ] **Media persistence:** Upload an image, `docker compose restart synapse`, reload app — image still loads
- [ ] **Rate limits:** With 4 users joining voice simultaneously, connections establish within 5 seconds — no ICE candidate 429 errors in Synapse logs
- [ ] **Certificate renewal test:** Run `docker compose run certbot renew --dry-run` — should report "simulating renewal" success
- [ ] **Well-known (if needed):** If using delegation, `curl https://your-domain/.well-known/matrix/client` returns correct JSON

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Wrong VITE_HOMESERVER_URL baked into bundle | LOW | Update `.env`, rebuild frontend image (`docker compose build frontend`), redeploy (`docker compose up -d frontend`); no data loss |
| server_name wrong in homeserver.yaml | HIGH | Wipe Synapse data directory, regenerate config with correct server_name, reprovision all user accounts; all room history lost |
| SQLite corruption | HIGH | Stop Synapse, attempt `sqlite3 homeserver.db ".recover"`, migrate to PostgreSQL using `synapse_port_db` tool; partial data recovery likely |
| Certbot rate-limited (too many cert attempts) | MEDIUM | Wait 7 days for rate limit reset; use `--staging` for all testing in the interim; domain-specific limit is 5 certs/7 days |
| nginx 413 blocking uploads | LOW | Add `client_max_body_size 50M` to nginx location block, reload nginx (`docker compose exec nginx nginx -s reload`); no data loss |
| Docker secrets external:true failing | LOW | Replace `external: true` with `file: ./secrets/name.txt`, create secrets files, `docker compose up -d`; no data loss |
| Let's Encrypt cert expired (no auto-renewal) | LOW-MEDIUM | Run `docker compose run certbot renew`, reload nginx; recovery is fast but user access was blocked |
| PostgreSQL locale wrong (Synapse won't start) | HIGH | Drop and recreate the PostgreSQL database with correct locale; all Synapse data in that DB is lost; reprovision from backup |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| proxy_pass trailing slash | nginx configuration | `curl https://domain/_synapse/admin/v1/server_version` returns JSON |
| Admin API 404 from wrong location block | nginx configuration | Admin dashboard functions in production |
| x_forwarded missing | Synapse homeserver.yaml | Synapse logs show real client IPs, not nginx container IP |
| Let's Encrypt bootstrap deadlock | nginx TLS + certbot setup | HTTPS works; HTTP redirects to HTTPS |
| Docker secrets external:true non-Swarm | Docker Compose production config | `docker compose up` completes without Swarm errors |
| VITE_HOMESERVER_URL baked wrong | Frontend build documentation | Login succeeds; bundle contains production domain |
| server_name set incorrectly | Synapse first-deploy checklist | User IDs show production domain |
| nginx 1M upload limit | nginx configuration | 5MB file upload succeeds |
| Registration left enabled | Synapse homeserver.yaml | Registration endpoint returns M_FORBIDDEN |
| Synapse volume permission denied | Synapse Docker setup | Synapse starts cleanly, no PermissionError in logs |
| SQLite in production | Synapse Docker Compose + database setup | PostgreSQL connected; no SQLite config in homeserver.yaml |
| Rate limits break WebRTC signaling | Synapse homeserver.yaml | Voice chat connects with 4+ users; no 429 in Synapse logs during ICE exchange |

---

## Sources

- Synapse Reverse Proxy official docs: https://matrix-org.github.io/synapse/latest/reverse_proxy.html
- Synapse Configuration Manual: https://matrix-org.github.io/synapse/latest/usage/configuration/config_documentation.html
- Synapse Docker Hub README: https://hub.docker.com/r/matrixdotorg/synapse
- Synapse reverse_proxy.md (GitHub): https://github.com/matrix-org/synapse/blob/develop/docs/reverse_proxy.md
- Synapse issue #12064 (admin API 404 with default location block): https://github.com/matrix-org/synapse/issues/12064
- Synapse issue #3294 (invalid signature from trailing slash): https://github.com/matrix-org/synapse/issues/3294
- Synapse issue #15202 (permission denied on data volume): https://github.com/matrix-org/synapse/issues/15202
- Docker Compose Secrets official docs: https://docs.docker.com/compose/how-tos/use-secrets/
- Docker Swarm Secrets (external: true requires Swarm): https://docs.docker.com/engine/swarm/secrets/
- Docker secrets non-Swarm community discussion: https://forums.docker.com/t/secrets-in-docker-without-swarm-does-not-work/127401
- Vite env variables and modes (official): https://vite.dev/guide/env-and-mode
- Vite runtime environment variables workaround (DEV Community): https://dev.to/dutchskull/setting-up-dynamic-environment-variables-with-vite-and-docker-5cmj
- Let's Encrypt + nginx + Docker bootstrap problem: https://mindsers.blog/en/post/https-using-nginx-certbot-docker/
- nginx + certbot Docker volume setup: https://pentacent.medium.com/nginx-and-lets-encrypt-with-docker-in-less-than-5-minutes-b4b8a60d3a71
- Synapse delegation / well-known: https://matrix-org.github.io/synapse/latest/delegate.html

---
*Pitfalls research for: Production deployment — Synapse + nginx + Let's Encrypt on Hetzner CX22 (v1.3)*
*Researched: 2026-03-09*

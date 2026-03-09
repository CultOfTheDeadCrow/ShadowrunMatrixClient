# Stack Research

**Domain:** ShadowrunMatrixClient — v1.3 Production Deployment (Hetzner CX22)
**Researched:** 2026-03-09
**Confidence:** HIGH for tooling choices; MEDIUM for Synapse version pin (Docker Hub not directly fetchable, based on GitHub releases search); LOW for PostgreSQL requirement (see note)

---

## Scope

This document covers ONLY what needs to be ADDED or CHANGED for production deployment on Hetzner CX22. The existing stack (React/Vite frontend, matrix-js-sdk, CouchDB, Node/Express sheet-service, docker-compose.yml with nginx/sheet-service/CouchDB) is already built and validated.

**Existing compose services (do not re-research):**

| Service | Current State | Production Change Needed |
|---------|--------------|--------------------------|
| `frontend` (nginx + React static) | Serves on port 80 only | Add TLS, port 443, Matrix proxy locations |
| `sheet-service` (Node/Express) | Port 8080, localhost-bound | No change needed |
| `couchdb` (CouchDB 3) | Healthy, localhost-bound | No change needed |
| Synapse | Run separately via `dev-server.sh`; NOT in compose | Must be added to `docker-compose.yml` |

---

## What to ADD for Production

### Core Stack Additions

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Docker Engine | `27.x` (latest stable) | Replace Podman for prod runtime | The existing `docker-compose.yml` is Docker Compose v2 format. Dev uses Podman but the compose file already references Docker conventions (`external: true` secrets). Hetzner Ubuntu/Debian images ship Docker cleanly; Podman requires extra rootless setup that adds complexity for a VPS that just needs `docker compose up`. Pick one runtime and commit — Docker on the server, Podman for local dev is a reasonable split but requires discipline. See alternatives. |
| Docker Compose v2 | `2.x` (bundled with Docker) | Orchestrate all services in one file | Already used. The `docker compose` plugin (not `docker-compose` standalone) is the current standard. Docker Engine 27 bundles Compose v2 as a plugin. No separate install needed. |
| `matrixdotorg/synapse` | `v1.146.0` | Synapse homeserver container | GitHub releases confirm v1.146.0 as the latest stable as of March 2026. The image is published to both `ghcr.io/element-hq/synapse` (primary, maintained by Element) and `matrixdotorg/synapse` (Docker Hub mirror). Pin a specific version tag in compose — never use `latest` in production. The project has already been using Synapse 1.146+ (PROJECT.md references authenticated media requiring 1.146+). |
| nginx | `1.27.x` (alpine) | Reverse proxy + TLS termination + static serving | Already used as the frontend container. For production, the same nginx container needs: (1) Let's Encrypt certs mounted in, (2) port 443 with TLS, (3) `/_matrix/` and `/_synapse/` proxy_pass to Synapse, (4) port 80 HTTP→HTTPS redirect. No new container needed — extend the existing nginx config and compose service. Use `nginx:1.27-alpine` for a small image. |
| Certbot | `3.x` (via host install, NOT Docker container) | Let's Encrypt certificate issuance + renewal | See rationale below. Install certbot on the host via `apt` (Ubuntu snap or apt package). Use the standalone or webroot plugin. Run renewal via host cron (`0 3 * * * certbot renew --quiet --deploy-hook "docker compose restart frontend"`). This is simpler than a certbot container for a single-domain setup. |

### Secrets Management Additions

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Docker Compose file-based secrets | Built-in to Compose v2 | Pass CouchDB credentials and Synapse secrets to containers | Already partially used: `couch_user` and `couch_pw` are declared as `external: true` secrets. For production, switch from `external: true` (requires `docker secret create` which is Swarm-only) to `file:` secrets pointing to files in a `secrets/` directory (git-ignored, created during deploy). This is the correct non-Swarm approach. |
| `.env` file (host, git-ignored) | — | Non-secret runtime configuration (URLs, domain name) | Environment substitution in docker-compose.yml for values that are not secrets: `VITE_HOMESERVER_URL`, `ALLOWED_ORIGIN`, `DOMAIN`. Never put passwords in `.env` — use compose secrets for those. |

---

## nginx Configuration Requirements

The existing `nginx.conf` only serves the React SPA on port 80. For production it must be extended to handle:

### Required nginx Additions

| Addition | nginx Directive | Notes |
|----------|----------------|-------|
| TLS on port 443 | `listen 443 ssl;` | Certs from certbot mounted into container at `/etc/letsencrypt/` |
| HTTP → HTTPS redirect | `return 301 https://$host$request_uri;` | Port 80 server block kept only for Let's Encrypt webroot challenge + redirect |
| Matrix API proxy | `location ~ ^(/_matrix|/_synapse/) { proxy_pass http://synapse:8008; }` | Synapse listens on 8008 inside the network. Match both `/_matrix/` (client API) and `/_synapse/` (admin API). |
| Proxy headers | `proxy_set_header X-Forwarded-For`, `X-Forwarded-Proto https`, `Host` | Required by Synapse's `x_forwarded: true` setting in homeserver.yaml |
| WebSocket upgrade | `proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";` | Matrix sync long-polling and WebSocket connections require HTTP/1.1 upgrade support |
| Upload size | `client_max_body_size 50M;` | Media uploads (images, files) already ship in v1.1. Default nginx 1MB limit will break them in production. |
| TLS protocols | `ssl_protocols TLSv1.2 TLSv1.3;` | Drop TLS 1.0/1.1, which are deprecated |
| OCSP stapling | `ssl_stapling on; ssl_stapling_verify on;` | Standard hardening, reduces handshake time |
| Matrix well-known | `location /.well-known/matrix/ { ... }` | Serve Matrix server discovery JSON so other servers can federate (even if federation is disabled, clients use this). |

No additional nginx modules are needed. The standard `nginx:1.27-alpine` image includes `ngx_http_proxy_module` and `ngx_http_ssl_module` by default. Do NOT use `nginx-proxy` or similar auto-config containers — the Matrix proxy locations require specific headers that automated tools don't set correctly.

---

## Synapse in docker-compose.yml

### What to add to docker-compose.yml

```
services:
  synapse:
    image: matrixdotorg/synapse:v1.146.0
    volumes:
      - synapse_data:/data
    environment:
      - SYNAPSE_SERVER_NAME=${DOMAIN}
      - SYNAPSE_REPORT_STATS=no
    restart: unless-stopped
    # No ports exposed to host — nginx proxies to synapse:8008 on the internal network
    depends_on:
      - postgres   # if using PostgreSQL; see note below
```

The Synapse container does NOT need a host port binding. nginx reaches it via the `shadowrun-net` Docker network using DNS name `synapse`. Only nginx needs ports 80 and 443 exposed to the host.

### SQLite vs PostgreSQL for Synapse

**Decision: SQLite is acceptable for this deployment.**

The official Synapse docs say SQLite is not recommended for production and PostgreSQL is preferred. However, the actual concern is scale — large rooms, federation, many users. For a private group of ~8 users with no federation and no large public rooms, SQLite will work fine and avoids adding a fourth database container alongside CouchDB.

PostgreSQL would add ~200-300MB RAM overhead on a 4GB machine where Synapse + CouchDB + nginx + sheet-service are already running. The CX22 has 4GB RAM — that's tight if PostgreSQL is included.

**Recommendation: Start with SQLite. The `synapse_port_db` migration script exists if you ever need to move to PostgreSQL.**

If you observe Synapse performance issues (slow sync, high CPU), switch to PostgreSQL at that point. For 8 users over a single private homeserver, it will not be needed.

---

## Hetzner CX22 Specific Considerations

### Firewall

**Use Hetzner Cloud Firewall (NOT UFW) for inbound rules.**

The Docker/UFW bypass is a well-documented pitfall: Docker modifies iptables directly, creating `DOCKER` chains that take priority over UFW. Published container ports become publicly reachable even when UFW denies them. The fix is non-trivial (requires editing `/etc/ufw/after.rules` to insert rules into the `DOCKER-USER` chain).

The simpler solution for a single Hetzner VPS: use Hetzner's Cloud Firewall (configured in the Hetzner console or via `hcloud` CLI). It operates at the network level before packets reach the server, so Docker's iptables manipulation is irrelevant. Allow only:

| Port | Protocol | Reason |
|------|----------|--------|
| 22 | TCP | SSH |
| 80 | TCP | HTTP (Let's Encrypt challenge + redirect) |
| 443 | TCP | HTTPS (all app traffic) |

No other ports should be open. CouchDB (5984), sheet-service (8080), and Synapse (8008) are on the internal Docker network only — the `ports:` mappings in docker-compose.yml for those services should be removed or bound to `127.0.0.1:` for production.

### Snapshots / Backups

Hetzner offers two mechanisms:

| Mechanism | Cost | Retention | Use For |
|-----------|------|-----------|---------|
| Automated Backups | +20% of server price | Last 7 daily snapshots | Enable for the VPS — one-click in console |
| Manual Snapshots | ~€0.012/GB/month | Indefinite | Take a snapshot before major changes (deploys, upgrades) |

**Recommendation:** Enable automated backups on the CX22 (adds ~€0.75/month). Take a manual snapshot before the first production deploy and before any Synapse version upgrade. Synapse's SQLite database and CouchDB data are in named Docker volumes — the Hetzner snapshot captures the whole disk including volumes.

### Swap

CX22 has 4GB RAM. Synapse idles at ~300-500MB, CouchDB (with ulimit fix) at ~150-250MB, nginx at ~30MB, sheet-service at ~50MB. Total idle: ~600-850MB, leaving ~3GB headroom. Swap is not strictly required but adding 2GB swap (`fallocate -l 2G /swapfile`) provides a safety net for Synapse memory spikes during initial sync.

### SSH Hardening (required, not optional)

```
PasswordAuthentication no
PermitRootLogin no
```

These belong in `/etc/ssh/sshd_config` before the server goes public. Hetzner's cloud IPs are constantly scanned.

---

## Certbot: Host Install vs Docker Container

**Decision: Install certbot on the host via apt, NOT as a Docker container.**

Rationale:

- The certbot-in-Docker approach requires a separate container, shared volumes for webroot challenge files, post-renewal hooks to reload nginx, and managing container restart timing. It works but adds complexity.
- For a single domain on a single VPS, host-install certbot is 3 commands and a cron entry.
- Certbot's systemd timer (installed by the `certbot` apt package on Ubuntu) handles auto-renewal without any cron configuration.
- The Let's Encrypt webroot challenge works by serving a file at `http://yourdomain.com/.well-known/acme-challenge/`. nginx already serves port 80 — add a `location /.well-known/acme-challenge/` block pointing to the webroot directory (mounted into the nginx container as a volume).

**Issuance flow:**

1. On first deploy, run certbot in standalone mode (temporarily stop nginx) OR use the webroot plugin with nginx already running.
2. Certs land in `/etc/letsencrypt/live/DOMAIN/` on the host.
3. Mount the `/etc/letsencrypt/` directory into the nginx container as a read-only volume.
4. Renewal: host certbot timer runs automatically; add a deploy hook that reloads nginx config: `docker exec <nginx_container> nginx -s reload`.

**Why not acme.sh:** Both certbot and acme.sh are valid. Certbot is the Let's Encrypt reference client, has better Ubuntu integration (official PPA, systemd timer), and is better documented. acme.sh is superior for DNS challenges, wildcard certs, and minimal-dependency environments. Neither advantage applies here.

**Why not Traefik or nginx-proxy:** These auto-configure TLS but require either swapping out the nginx container entirely (Traefik) or ceding control of nginx config to a third-party tool (nginx-proxy). Given that the Matrix proxy locations need specific headers (`X-Forwarded-Proto`, `Upgrade`, `Connection`) and precise `client_max_body_size` settings, automated TLS tools introduce invisible configuration that is hard to debug when Matrix clients fail. Manual certbot + manual nginx config is the right call for this domain.

---

## Compose Secrets: Fix the External Secret Problem

The existing `docker-compose.yml` uses `secrets: external: true`, which is Swarm-only. Running `docker compose up` on a single node without Swarm will fail with "secret not found".

**Fix: Switch to file-based secrets.**

```yaml
secrets:
  couch_user:
    file: ./secrets/couch_user.txt
  couch_pw:
    file: ./secrets/couch_pw.txt
  synapse_registration_key:
    file: ./secrets/synapse_registration_key.txt
```

The `secrets/` directory is created on the server during deploy, files written with proper permissions (`chmod 600`), and the directory is git-ignored. Compose mounts each file at `/run/secrets/<name>` inside the container. Services already read from `COUCHDB_USER_FILE` / `COUCHDB_PASSWORD_FILE` env vars — this pattern continues to work unchanged.

This is NOT the same security as Docker Swarm secrets (which are stored in the Raft log and distributed in memory). On a single VPS, file-based secrets in a `chmod 700 secrets/` directory are the correct non-Swarm approach. The threat model here is git leaks and accidental `docker inspect` — both are addressed by this pattern.

**Do NOT use:** `.env` files for passwords (visible in `docker inspect`), environment variables hardcoded in docker-compose.yml (committed to git), or Docker Swarm mode (requires Swarm init, not needed for one node).

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Docker Engine on server | Podman rootless on server | If the team prioritizes daemonless/rootless container security or needs systemd Quadlet integration. Requires more setup on Hetzner: user lingering, rootless networking, `podman-compose` or Quadlets. Not worth it for a simple single-node deploy where Docker is the path of least resistance. |
| `matrixdotorg/synapse:v1.146.0` (pinned) | `matrixdotorg/synapse:latest` | Never in production. `latest` will silently upgrade Synapse on `docker compose pull`, which can break the homeserver.yaml schema between major versions. |
| Hetzner Cloud Firewall | UFW | UFW works if you add rules to `/etc/ufw/after.rules` targeting the DOCKER-USER chain. Valid approach but more complex. Hetzner Cloud Firewall is simpler and operates at network level. |
| SQLite for Synapse (start) | PostgreSQL for Synapse | Use PostgreSQL if: federation is enabled, rooms exceed ~1000 events, or you observe slow sync/high CPU. Easy to migrate via `synapse_port_db`. PostgreSQL adds ~250MB RAM on an already-constrained 4GB machine. |
| Certbot via host apt | Certbot as Docker container | Use certbot container if the host OS makes host certbot install difficult (e.g., non-Ubuntu), or if you want a fully containerized stack with no host dependencies. The JonasAlfredsson `docker-nginx-certbot` image is the most polished option in that case. |
| Manual nginx config | Traefik / nginx-proxy | Use Traefik if you're running many apps on the same VPS and want automatic TLS for all of them. For a single app with Matrix-specific proxy requirements, manual nginx is more reliable. |

---

## What NOT to Add

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Docker Swarm mode | Single node — Swarm adds complexity (Raft consensus, node management) with no benefit. The existing `external: true` secret syntax is the only Swarm-ism in the codebase; remove it. | file-based secrets in Compose v2 |
| Kubernetes / k3s | Massive overkill for a private 8-person app. Resource overhead alone (k3s uses ~500MB RAM minimum) would constrain the CX22. | docker-compose on a single node |
| Portainer | Nice UI but adds a container, a management daemon, and an attack surface. For a project with a DEPLOY.md, direct SSH + docker compose commands are sufficient. | `docker compose ps/logs/restart` via SSH |
| Let's Encrypt wildcard certs | Requires DNS challenge, which requires Hetzner DNS API integration. Single-domain cert via HTTP challenge is simpler for one domain. | Standard certbot HTTP challenge |
| TURN server | Already out of scope per PROJECT.md. Voice uses WebRTC peer-to-peer; the group is assumed to be on the same network. | (not needed for v1.3) |
| Fail2ban | Valid security tool but optional for a private app with no public registration. SSH brute force is the main risk — mitigated by SSH key-only auth (`PasswordAuthentication no`). | Strong SSH key policy |
| Watchtower (auto-updates) | Auto-updating Synapse in production is dangerous — homeserver.yaml schema changes between versions. Manual `docker compose pull && docker compose up -d` on a schedule is safer. | Manual version bumps with changelog review |

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| `matrixdotorg/synapse:v1.146.0` | nginx 1.27, Docker Engine 27 | Uses SQLite 3.x bundled in image. homeserver.yaml must set `x_forwarded: true` when behind nginx. |
| nginx 1.27-alpine | certbot 3.x (Let's Encrypt) | certbot writes certs to `/etc/letsencrypt/live/` on host; nginx reads via volume mount. |
| Docker Compose v2 file-based secrets | Docker Engine 24+ | `file:` secrets have been in Compose v2 since early versions. No Swarm required. |
| CouchDB 3 (existing) | Docker Engine 27 | No change. Already working. |
| Node 22-alpine (sheet-service) | Docker Engine 27 | No change. Already working. |

---

## Sources

- [element-hq/synapse GitHub releases](https://github.com/element-hq/synapse/releases) — v1.146.0 confirmed as latest stable March 2026. MEDIUM confidence (search result; Docker Hub not directly checked).
- [Synapse reverse proxy documentation](https://matrix-org.github.io/synapse/latest/reverse_proxy.html) — nginx proxy headers, `x_forwarded` setting, `client_max_body_size`. HIGH confidence (official docs).
- [Docker Compose secrets documentation](https://docs.docker.com/compose/how-tos/use-secrets/) — file-based secrets, `/run/secrets/` mount behavior. HIGH confidence (official docs).
- [Docker UFW bypass issue](https://github.com/docker/for-linux/issues/690) — confirmed Docker bypasses UFW iptables chains. HIGH confidence (Docker GitHub issue, multiple corroborating sources).
- [Hetzner Cloud Backups/Snapshots documentation](https://docs.hetzner.com/cloud/servers/backups-snapshots/overview/) — backup retention (7 slots), snapshot pricing. HIGH confidence (official Hetzner docs).
- [Synapse postgres.md](https://matrix-org.github.io/synapse/latest/postgres.html) — SQLite "not recommended for production" language; PostgreSQL preference. HIGH confidence (official docs). Decision to use SQLite anyway is based on scale constraints — LOW confidence that this won't cause issues (monitor post-deploy).
- WebSearch: certbot vs acme.sh comparison 2026 — certbot is better integrated on Ubuntu, acme.sh better for DNS/wildcard. MEDIUM confidence (multiple sources agree on this characterization).
- WebSearch: Docker Compose file-based secrets security model 2026 — secrets mounted world-readable at `/run/secrets/`, better than env vars for `docker inspect` visibility. MEDIUM confidence.

---

*Stack research for: ShadowrunMatrixClient v1.3 (Production Deployment — Hetzner CX22)*
*Researched: 2026-03-09*

# Requirements: ShadowrunMatrixClient

**Defined:** 2026-03-09
**Milestone:** v1.3 Production Ready
**Core Value:** Real-time communication that feels like jacking into a dystopian megacorp's internal network

## v1 Requirements

### Compose Foundation

- [x] **STACK-01**: `docker-compose.yml` secrets migrated from `external: true` to file-based (`file: ./secrets/name.txt`) — fixes blocking bug that prevents `docker compose up` on non-Swarm host
- [x] **STACK-02**: `secrets/` directory with placeholder files for `couch_user`, `couch_pw`, and `pg_password` committed (gitignored actual values); PostgreSQL password mounted into both `postgres` and `synapse` containers
- [x] **STACK-03**: `.env.example` documents all required environment variables for production (`VITE_HOMESERVER_URL`, `VITE_SHEET_SERVICE_URL`, `ALLOWED_ORIGIN`); CouchDB credentials are documented via `secrets/*.txt.example` files (CouchDB 3.x does not support `_FILE` env vars natively — credentials are injected via custom entrypoint from `/run/secrets/`)

### Synapse & Database

- [x] **SYN-01**: Synapse added to `docker-compose.yml` (`matrixdotorg/synapse:v1.146.0`) with persistent `synapse_data` named volume and no host port binding
- [x] **SYN-02**: PostgreSQL added to `docker-compose.yml` with `POSTGRES_INITDB_ARGS: "--encoding=UTF8 --lc-collate=C --lc-ctype=C"` (Synapse refuses to start without correct locale)
- [x] **SYN-03**: `homeserver.yaml.template` committed to repo with production settings: `server_name` placeholder, `public_baseurl` placeholder, `enable_registration: false`, `x_forwarded: true`, `registration_shared_secret` placeholder, `rc_message` rate limits raised (100/s burst 500), `max_upload_size: 50M`, PostgreSQL database config block
- [x] **SYN-04**: Synapse healthcheck configured in compose (`/_matrix/client/versions` endpoint)
- [x] **SYN-05**: `SYNAPSE_INTERNAL_URL` env var wired to sheet-service in compose (for backend Matrix token validation)

### User Provisioning

- [x] **USER-01**: `scripts/provision-users.sh` bulk-creates Matrix accounts via `register_new_matrix_user`; reads from `scripts/users.txt` (gitignored); `scripts/users.example.txt` committed as template showing format

### nginx Proxy

- [x] **PROXY-01**: nginx proxies `/_matrix/*` and `/_synapse/*` to Synapse via `location ~ ^(/_matrix|/_synapse)` with no trailing slash on `proxy_pass http://synapse:8008`
- [x] **PROXY-02**: nginx proxies `/sheets/*` to sheet-service internal endpoint
- [x] **PROXY-03**: nginx serves `.well-known/matrix/client` and `.well-known/matrix/server` JSON endpoints
- [x] **PROXY-04**: `client_max_body_size 50M` configured in nginx (default 1M blocks all image/file uploads)
- [x] **PROXY-05**: WebSocket upgrade headers configured (`Connection: upgrade`, `Upgrade: $http_upgrade`) for Matrix long-poll sync

### TLS / HTTPS

- [x] **TLS-01**: nginx serves app and Matrix API on HTTPS port 443 with Let's Encrypt certificate
- [x] **TLS-02**: HTTP (port 80) redirects to HTTPS; ACME challenge path (`/.well-known/acme-challenge/`) served for certbot webroot challenge
- [x] **TLS-03**: certbot service added to compose with shared volumes (`letsencrypt`, `acme_webroot`); 12-hour renewal loop configured

### Deployment Guide

- [x] **DOCS-01**: `DEPLOY.md` step-by-step first-deploy guide covering: Hetzner Cloud Firewall setup (ports 22/80/443 only), Docker Engine install, DNS A record, `secrets/` population, two-phase cert bootstrap sequence (HTTP-only nginx → issue cert → full TLS config), `docker compose build` with correct env vars, `docker compose up`, user provisioning script, verification checklist
- [x] **DOCS-02**: DEPLOY.md includes backup documentation (enable Hetzner automated backups, manual snapshot procedure before upgrades)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Prometheus / Grafana monitoring | Overkill for 8 users on 4GB RAM |
| Synapse workers | Not relevant below ~1000 concurrent users |
| TURN server | Deferred — only needed for cross-network voice (users assumed same-network for now) |
| Federation (port 8448) | Private server, no federation needed |
| Email / SMTP | No email notifications needed; accounts pre-provisioned |
| fail2ban | Hetzner Cloud Firewall + registration disabled provides sufficient protection |
| SQLite for Synapse | Rejected: concurrent write risk under 8-client load; PostgreSQL chosen |
| Kubernetes / container orchestration | Single VPS, single node |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| STACK-01 | Phase 16 | Complete |
| STACK-02 | Phase 16 | Complete |
| STACK-03 | Phase 16 | Complete |
| SYN-01 | Phase 17 | Complete |
| SYN-02 | Phase 17 | Complete |
| SYN-03 | Phase 17 | Complete |
| SYN-04 | Phase 17 | Complete |
| SYN-05 | Phase 17 | Complete |
| USER-01 | Phase 20 | Complete |
| PROXY-01 | Phase 18 | Complete |
| PROXY-02 | Phase 18 | Complete |
| PROXY-03 | Phase 18 | Complete |
| PROXY-04 | Phase 18 | Complete |
| PROXY-05 | Phase 18 | Complete |
| TLS-01 | Phase 19 | Complete |
| TLS-02 | Phase 19 | Complete |
| TLS-03 | Phase 19 | Complete |
| DOCS-01 | Phase 20 | Complete |
| DOCS-02 | Phase 20 | Complete |

**Coverage:**
- v1 requirements: 19 total
- Mapped to phases: 19 (100%)
- Unmapped: 0

---
*Requirements defined: 2026-03-09*

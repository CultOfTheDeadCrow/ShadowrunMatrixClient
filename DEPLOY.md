# DEPLOY.md — ShadowrunMatrixClient Production Deployment Guide

First-deploy guide for a fresh Hetzner CX22: zero to production.

---

## Prerequisites

- Hetzner Cloud account
- A domain name you control (e.g. `matrix.example.com`)
- SSH key pair (public key available to paste into Hetzner)
- This repo cloned locally (to push any nginx.conf edits to the server)

---

## 1. Provision the Server

In the [Hetzner Cloud Console](https://console.hetzner.cloud/):

1. Click **New Server**
2. Choose region (pick one close to your players)
3. Select **Ubuntu 24.04**
4. Select **CX22** (2 vCPU, 4 GB RAM — sufficient for 8 concurrent Matrix clients)
5. Under **SSH Keys**, attach your public SSH key
6. Click **Create & Buy Now**
7. Note the server's **public IPv4 address** — you will use it in every step below

---

## 2. Configure Hetzner Cloud Firewall

> **WARNING:** Do this **before** installing Docker. Docker bypasses UFW by inserting iptables rules directly. A Hetzner Cloud Firewall operates at the hypervisor level and cannot be bypassed this way. If you skip this and use UFW instead, Docker will expose all container ports to the internet.

In the Hetzner Cloud Console:

1. Click **Firewalls** in the left sidebar
2. Click **Create Firewall**
3. Add these **Inbound** rules:

```
Protocol  Port  Source
TCP       22    0.0.0.0/0, ::/0   (SSH)
TCP       80    0.0.0.0/0, ::/0   (HTTP — required for certbot ACME challenge)
TCP       443   0.0.0.0/0, ::/0   (HTTPS)
```

All other inbound traffic is blocked by default. Do **not** open port 5984 (CouchDB), 5432 (Postgres), or 8008 (Synapse) — nginx proxies all external access.

4. Under **Apply to Servers**, select your new server
5. Click **Create Firewall**

---

## 3. Install Docker Engine

SSH into the server:

```sh
ssh root@YOUR_SERVER_IP
```

Remove any conflicting packages:

```sh
for pkg in docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc; do
  apt-get remove -y $pkg 2>/dev/null || true
done
```

Add Docker's official GPG key and APT repository:

```sh
apt-get update
apt-get install -y ca-certificates curl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
  https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | tee /etc/apt/sources.list.d/docker.list > /dev/null

apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Verify the install (use `docker compose` — the v2 plugin, no hyphen):

```sh
docker compose version
```

---

## 4. Set DNS A Record

In your DNS provider, add an A record:

```
Type:  A
Name:  YOUR_DOMAIN  (e.g. matrix.example.com)
Value: YOUR_SERVER_IP
TTL:   300 (or your provider's minimum)
```

Wait for propagation (typically 5–30 minutes). Verify:

```sh
dig +short YOUR_DOMAIN
```

The command should return your server's IPv4 address.

> **WARNING:** DNS must fully resolve to this server **before** running certbot. certbot verifies domain ownership via an HTTP request to `http://YOUR_DOMAIN/.well-known/acme-challenge/`. If DNS has not propagated, the ACME challenge fails and the certificate is not issued.

---

## 5. Clone the Repository

On the server:

```sh
git clone <repo-url> shadowrun
cd shadowrun
```

All subsequent commands in this guide are run from inside the `shadowrun/` directory.

---

## 6. Populate Secrets

The `secrets/` directory holds credential files. These are gitignored — **never commit them**.

```sh
echo "your_couchdb_username" > secrets/couch_user.txt
echo "your_couchdb_password" > secrets/couch_pw.txt
echo "your_postgres_password" > secrets/pg_password.txt
```

Use strong random strings for passwords:

```sh
openssl rand -hex 20
```

> **WARNING:** `secrets/pg_password.txt` **must** be set before the first `docker compose up`. PostgreSQL reads and sets the database password only on first initialization. If you change `secrets/pg_password.txt` after the `postgres_data` volume has been created, the running database will still use the original password and authentication will fail. To recover: `docker compose down -v` (destroys all volumes — data loss) and reprovision from this step.

---

## 7. Configure Environment Variables

```sh
cp .env.example .env
```

Edit `.env`:

```
VITE_HOMESERVER_URL=https://YOUR_DOMAIN
VITE_SHEET_SERVICE_URL=https://YOUR_DOMAIN/sheets
ALLOWED_ORIGIN=https://YOUR_DOMAIN
```

> **WARNING:** `ALLOWED_ORIGIN` must have **no trailing slash**. `https://YOUR_DOMAIN/` (with trailing slash) causes CORS errors — the sheet service will reject browser requests and character sheets will not load.

---

## 8. Configure Synapse (homeserver.yaml)

> **WARNING: PERMANENT** — `server_name` and `public_baseurl` in homeserver.yaml **cannot be changed** after the first `docker compose up` without destroying all data (users, rooms, messages, signing keys). Set these to your final production domain now, before starting anything.

Copy the template:

```sh
cp synapse/homeserver.yaml.template synapse/homeserver.yaml
```

Edit `synapse/homeserver.yaml` and replace every `YOUR_*` placeholder:

| Placeholder | Value | Notes |
|---|---|---|
| `YOUR_SERVER_NAME` | `matrix.example.com` | Your domain — **PERMANENT** |
| `YOUR_PUBLIC_BASEURL` | `https://matrix.example.com` | Your domain with https — **PERMANENT** |
| `YOUR_PG_PASSWORD` | contents of `secrets/pg_password.txt` | Must match exactly — copy-paste, do not retype |
| `YOUR_REGISTRATION_SHARED_SECRET` | `openssl rand -hex 32` output | Keep secret — required for provision-users.sh |

`YOUR_SERVER_NAME` also appears in the `signing_key_path` and `log_config` lines — replace it in those lines too:

```yaml
signing_key_path: "/data/YOUR_SERVER_NAME.signing.key"
log_config: "/data/YOUR_SERVER_NAME.log.config"
```

After substitution, those lines should read (example):

```yaml
signing_key_path: "/data/matrix.example.com.signing.key"
log_config: "/data/matrix.example.com.log.config"
```

On first start, Synapse auto-generates the signing key and log config files in the volume. No manual action needed for those — this is expected behavior.

Copy homeserver.yaml into the Docker volume before the first start:

```sh
# Create the volume so it exists before we copy into it
docker volume create $(basename "$PWD")_synapse_data

# Find the volume mount path on disk
docker volume inspect $(basename "$PWD")_synapse_data | grep Mountpoint

# Copy the file — replace /var/lib/docker/volumes/... with the actual Mountpoint value
cp synapse/homeserver.yaml /var/lib/docker/volumes/$(basename "$PWD")_synapse_data/_data/homeserver.yaml
```

> **WARNING:** If you start Synapse before copying homeserver.yaml, Synapse auto-generates a minimal configuration using SQLite. The stack will then fail to start because the PostgreSQL locale (`LC_COLLATE=C LC_CTYPE=C`) check will fail. To recover: `docker compose down -v` (destroys all volumes — data loss) and start over from Step 6.

---

## 9. Configure nginx

In `nginx/nginx.conf`, replace every `YOUR_DOMAIN` occurrence with your actual domain. The placeholders appear in:

- `server_name YOUR_DOMAIN;` (port 443 block)
- `ssl_certificate /etc/letsencrypt/live/YOUR_DOMAIN/fullchain.pem;`
- `ssl_certificate_key /etc/letsencrypt/live/YOUR_DOMAIN/privkey.pem;`
- The `.well-known/matrix/client` JSON response
- The `.well-known/matrix/server` JSON response

Use a global find-and-replace in your editor or:

```sh
sed -i 's/YOUR_DOMAIN/matrix.example.com/g' nginx/nginx.conf
```

(Replace `matrix.example.com` with your actual domain.)

---

## 10. Two-Phase TLS Bootstrap

nginx cannot start without TLS certificates (it will exit if the `ssl_certificate` path doesn't exist). certbot cannot issue certificates without nginx serving port 80. This is a bootstrapping deadlock — solve it in two phases.

### Phase A — Issue the Certificate

> **WARNING:** Use `--staging` for **all test runs**. Let's Encrypt enforces a hard limit of **5 real certificate issuances per domain per week**. Exhausting this limit blocks production deployment for up to 7 days. The staging environment has no such limit and produces untrusted certificates that exercise the same ACME flow.

**Step A1:** Temporarily switch nginx to HTTP-only mode. Comment out the `listen 443 ssl` server block in `nginx/nginx.conf` so nginx starts with only the port 80 block (ACME challenge + redirect). Then bring up just the frontend:

```sh
docker compose up -d frontend
```

Verify nginx is running and port 80 is reachable:

```sh
curl -sI http://YOUR_DOMAIN | head -5
```

**Step A2:** Issue the certificate — staging first:

```sh
# TEST RUN — use --staging (produces untrusted cert, verify the process works)
docker compose run --rm certbot certbot certonly --webroot \
  --webroot-path /var/www/certbot \
  -d YOUR_DOMAIN \
  --email YOUR_EMAIL \
  --agree-tos \
  --non-interactive \
  --staging
```

Once you confirm the staging run succeeds, delete the staging cert and issue the real one:

```sh
# Remove staging cert
docker compose run --rm certbot certbot delete --cert-name YOUR_DOMAIN

# PRODUCTION — only run once per domain per week
docker compose run --rm certbot certbot certonly --webroot \
  --webroot-path /var/www/certbot \
  -d YOUR_DOMAIN \
  --email YOUR_EMAIL \
  --agree-tos \
  --non-interactive
```

**Step A3:** Confirm the certificate was issued:

```sh
docker compose run --rm certbot ls /etc/letsencrypt/live/YOUR_DOMAIN/
```

Expected output:

```
cert.pem  chain.pem  fullchain.pem  privkey.pem  README
```

### Phase B — Enable Full TLS

**Step B1:** Restore the full TLS `nginx/nginx.conf` — uncomment the `listen 443 ssl` server block that you commented out in Step A1. The `ssl_certificate` paths now point to the certs certbot just wrote.

**Step B2:** Build and start the full stack:

```sh
docker compose build \
  --build-arg VITE_HOMESERVER_URL=https://YOUR_DOMAIN \
  --build-arg VITE_SHEET_SERVICE_URL=https://YOUR_DOMAIN/sheets

docker compose up -d
```

The `--build-arg` values bake the URLs into the React SPA at build time (Vite replaces `import.meta.env.*` at compile time, not runtime).

---

## 11. Verify the Stack

Run all checks before provisioning users. All should pass.

```sh
# All services should show "healthy" or "running"
docker compose ps

# Synapse is responding (expect JSON with supported versions)
curl -sf https://YOUR_DOMAIN/_matrix/client/versions | head -c 100

# TLS certificate is valid (no curl error = valid cert and trusted CA)
curl -sI https://YOUR_DOMAIN | grep -i 'HTTP/'

# HTTP redirects to HTTPS (expect: Location: https://YOUR_DOMAIN)
curl -sI http://YOUR_DOMAIN | grep -i 'location'

# certbot renewal dry-run (verifies the renewal process works before the cert expires)
docker compose exec certbot certbot renew --dry-run

# Matrix .well-known client discovery endpoint
curl -sf https://YOUR_DOMAIN/.well-known/matrix/client

# Matrix .well-known server discovery endpoint (federation)
curl -sf https://YOUR_DOMAIN/.well-known/matrix/server

# Sheet service is reachable (expect: 200)
curl -sf https://YOUR_DOMAIN/sheets/ -o /dev/null -w "%{http_code}\n"
```

---

## 12. Provision Users

```sh
cp scripts/users.example.txt scripts/users.txt
```

Edit `scripts/users.txt`. One `username:password` entry per line. Lines starting with `#` and blank lines are ignored.

Example:

```
# Shadowrun crew
gm_handle:StrongPassphrase1
player_one:AnotherPass2
player_two:YetAnotherPass3
```

Provision regular users (no admin privileges):

```sh
bash scripts/provision-users.sh
```

Provision the admin user separately (needed for the Synapse Admin Dashboard):

```sh
docker compose exec synapse register_new_matrix_user \
  --config /data/homeserver.yaml \
  --user admin_username \
  --password "strong_admin_password" \
  --admin
```

> **WARNING:** `registration_shared_secret` in homeserver.yaml **must** be set to a real value (not the `YOUR_REGISTRATION_SHARED_SECRET` placeholder) before running either provisioning command. Both `provision-users.sh` and `register_new_matrix_user` authenticate against this secret. If the placeholder was not replaced, provisioning will fail with an authentication error. Fix: edit `synapse/homeserver.yaml`, replace the placeholder, copy the updated file to the volume, and restart Synapse: `docker compose restart synapse`.

---

## 13. Backup

### Automated Backups (Hetzner)

In the Hetzner Cloud Console:

1. Select your server
2. Click **Backups** in the left sidebar
3. Enable **Automatic Backups**

Hetzner takes a daily backup (retained for 7 days) and charges 20% of the server's hourly cost. This captures the entire disk, including all Docker volumes.

### Manual Snapshot Before Upgrades

Before any upgrade or destructive operation:

1. In the Hetzner Cloud Console, select your server
2. Click **Snapshots** in the left sidebar
3. Click **Take Snapshot** — creates a point-in-time disk image (charged per GB stored)
4. After the upgrade, verify the stack is healthy with the checks in Section 11
5. Delete the old snapshot to avoid ongoing storage charges

### What Is Backed Up

Hetzner backups and snapshots capture the entire server disk, including all Docker named volumes:

| Volume | Contents |
|---|---|
| `postgres_data` | All Matrix messages, users, rooms, event history |
| `synapse_data` | Signing key, media store, log config |
| `couchdb_data` | Character sheets |
| `letsencrypt` | TLS certificate (auto-renewed; backup is a safety net) |
| `acme_webroot` | certbot ACME challenge files (ephemeral, safe to lose) |

### Manual Volume Export (Optional)

For an off-server backup of a specific volume:

```sh
# Export postgres_data to a local tar archive
docker run --rm \
  -v $(basename "$PWD")_postgres_data:/data \
  -v "$PWD":/backup \
  alpine \
  tar czf /backup/postgres_data_backup.tar.gz -C /data .
```

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| Synapse fails with locale error on startup | `postgres_data` volume initialized without `POSTGRES_INITDB_ARGS` | `docker compose down -v` (data loss), reprovision from Step 6 |
| CORS errors in browser; character sheets don't load | `ALLOWED_ORIGIN` has trailing slash or wrong domain | Fix `.env`, restart: `docker compose restart sheet-service` |
| certbot ACME challenge fails | DNS not propagated, or nginx not serving port 80 | Verify: `dig +short YOUR_DOMAIN`; check: `docker compose ps frontend` |
| nginx fails to start (exit 1, no cert error) | TLS cert paths don't exist yet — full TLS config started before Phase A | Follow two-phase bootstrap: complete Phase A before Phase B |
| `register_new_matrix_user` authentication error | `registration_shared_secret` placeholder not replaced | Edit `synapse/homeserver.yaml`, replace `YOUR_REGISTRATION_SHARED_SECRET`, copy to volume, `docker compose restart synapse` |
| Sheet service returns 401/403 | Token validation against wrong Synapse URL | Check `SYNAPSE_INTERNAL_URL` in `docker-compose.yml` is `http://synapse:8008` |
| Matrix federation failing | Trailing slash on `proxy_pass` or wrong location regex | Verify `nginx/nginx.conf`: `proxy_pass http://synapse:8008;` (no slash), location `~ ^(/_matrix|/_synapse)` |

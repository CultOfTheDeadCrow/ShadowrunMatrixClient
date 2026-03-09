# Shadowrun Matrix Client

A cyberpunk-themed Matrix chat client for Shadowrun tabletop RPG groups. Real-time communication that feels like jacking into a megacorp's internal network — text channels, threaded forums, voice, and SR5 character sheets in one immersive interface.

## Stack

| Layer | Tech |
|-------|------|
| Frontend | React 19 + TypeScript + Vite |
| Chat protocol | Matrix (matrix-js-sdk) |
| Sheet backend | Node.js + Express 5 + CouchDB |
| State | Zustand |
| Container | nginx:alpine (SPA) |

## Prerequisites

- A running [Synapse](https://github.com/element-hq/synapse) homeserver
- Docker or Podman with Compose support

## Deployment (VPS)

### 1. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
VITE_HOMESERVER_URL=https://matrix.yourdomain.com
VITE_SHEET_SERVICE_URL=https://sheets.yourdomain.com
COUCHDB_USER=admin
COUCHDB_PASSWORD=your-secure-password
ALLOWED_ORIGIN=https://shadowrun.yourdomain.com
```

> **Note:** `VITE_*` vars are baked into the JS bundle at build time. Changing them requires a rebuild (`docker compose build`).

### 2. Start services

```bash
docker compose up -d
```

This starts three services:

| Service | Port | Description |
|---------|------|-------------|
| `frontend` | 80 | Vite SPA served via nginx |
| `sheet-service` | 8080 | SR5 character sheet REST API |
| `couchdb` | 5984 | Sheet data persistence |

The `sheet-service` waits for CouchDB to pass its healthcheck before starting. Put a reverse proxy (nginx, Caddy, Traefik) in front to handle TLS.

### 3. Rebuild after config changes

```bash
docker compose build
docker compose up -d
```

## Local development

```bash
npm install
npm run dev
```

The dev server runs at `http://localhost:5173`. Set your env vars in a local `.env` file pointing at your Synapse instance.

For the sheet service:

```bash
cd sheet-service
npm install
npm run dev   # nodemon, port 8080
```

Requires CouchDB running locally or via container.

## Architecture

```
Browser → nginx (port 80)
            └─ serves React SPA

React SPA → Matrix homeserver (Synapse) — chat, presence, voice signaling
         → sheet-service (port 8080)  — character sheet CRUD

sheet-service → CouchDB (port 5984) — sheet storage
             → Synapse              — token validation
```

All three containers run on the `shadowrun-net` network, so service-to-service communication uses container hostnames (`couchdb:5984`).

## Features

- Cyberpunk boot-sequence login with CRT scanline effects
- Text channels with real-time sync, editing, redaction, and media attachments
- Threaded forum rooms
- WebRTC voice chat (mesh, Matrix signaling)
- SR5 character sheets with GM access controls
- Shadowrun 5e dice roller
- Admin dashboard (Synapse server admins)

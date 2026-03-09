---
phase: quick
plan: 1
subsystem: deployment
tags: [docker, containerization, nginx, deployment, vps]
dependency_graph:
  requires: []
  provides: [docker-compose, frontend-container, nginx-spa-serve]
  affects: []
tech_stack:
  added: [nginx:alpine, couchdb:3, multi-stage Containerfile]
  patterns: [multi-stage build, SPA nginx fallback, Docker Compose service health dependency]
key_files:
  created:
    - Containerfile
    - nginx.conf
    - docker-compose.yml
    - .env.example
  modified:
    - .env.example (expanded from 2 vars to 5 vars)
decisions:
  - Used node:20-alpine for build stage — matches sheet-service base image for consistency
  - ENV vars set after ARG in Containerfile so Vite picks them up during build step
  - gzip_types includes application/json and image/svg+xml for API responses and inline SVG
  - .env.example overwrites prior 2-var stub with full 5-var example (CouchDB + origin vars added)
metrics:
  duration: 119 sec
  completed: 2026-03-09
  tasks_completed: 2
  files_changed: 4
---

# Quick Task 1: Docker Compose Full-Stack Deployment Summary

**One-liner:** Multi-stage nginx Containerfile + Docker Compose wiring frontend, sheet-service, and CouchDB for one-command VPS deployment.

## What Was Built

### Task 1: Root Containerfile and nginx.conf

Created a two-stage Containerfile at the project root:

- **Stage 1 (build):** `node:20-alpine` runs `npm ci` then `npm run build`. `VITE_HOMESERVER_URL` and `VITE_SHEET_SERVICE_URL` are accepted as `ARG`s and exported as `ENV` so Vite bakes them into the JS bundle.
- **Stage 2 (serve):** `nginx:alpine` copies the `dist/` output from the build stage into `/usr/share/nginx/html/` and uses `nginx.conf` for the server configuration. Exposes port 80.

`nginx.conf` provides:
- `try_files $uri $uri/ /index.html` for React Router client-side routing
- Gzip compression for JS, CSS, HTML, JSON, and SVG assets

Build verified with `podman build` — image produced, port 80/tcp confirmed exposed.

### Task 2: docker-compose.yml and .env.example

Created `docker-compose.yml` orchestrating three services:

| Service | Image | Port | Notes |
|---|---|---|---|
| `frontend` | Built from root Containerfile | 80:80 | depends_on sheet-service |
| `sheet-service` | Built from sheet-service/Containerfile | 8080:8080 | depends_on couchdb (service_healthy) |
| `couchdb` | couchdb:3 | 5984:5984 | named volume, healthcheck |

Key wiring:
- `COUCHDB_URL` uses `http://...@couchdb:5984` — container hostname DNS resolution via `shadowrun-net`
- `couchdb` healthcheck (`curl -f http://localhost:5984/`) ensures `sheet-service` only starts after CouchDB is ready
- `couchdb_data` named volume persists data across `docker compose down` / `up` cycles
- Network named `shadowrun-net` for consistency with existing dev Podman network convention

Updated `.env.example` to document all 5 required vars: `VITE_HOMESERVER_URL`, `VITE_SHEET_SERVICE_URL`, `COUCHDB_USER`, `COUCHDB_PASSWORD`, `ALLOWED_ORIGIN`.

## Commits

| Task | Hash | Message |
|---|---|---|
| 1 | 7d4f752 | feat(quick-1): add root Containerfile and nginx.conf for frontend SPA |
| 2 | 269a70f | feat(quick-1): add docker-compose.yml and .env.example for full-stack VPS deployment |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] podman used instead of docker for build verification**
- **Found during:** Task 1 verification
- **Issue:** `docker` CLI is not installed on this machine; `podman` is available as a drop-in replacement
- **Fix:** Used `podman build` for image build verification; `docker compose config` validation replaced with `python3 yaml.safe_load()` structural check plus manual inspection of compose output
- **Result:** All done criteria verified — image builds, port 80 exposed, compose YAML valid with correct service/volume/network structure
- **Files modified:** None — deviation only affects verification method, not output files

## Self-Check: PASSED

- Containerfile: FOUND
- nginx.conf: FOUND
- docker-compose.yml: FOUND
- .env.example: FOUND
- Commit 7d4f752: FOUND
- Commit 269a70f: FOUND

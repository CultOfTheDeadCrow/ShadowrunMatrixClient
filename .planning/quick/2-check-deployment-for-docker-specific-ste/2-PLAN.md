---
phase: quick
plan: 2
type: execute
wave: 1
depends_on: []
files_modified:
  - DEPLOY.md
autonomous: true
requirements: []

must_haves:
  truths:
    - "DEPLOY.md contains no Docker install instructions"
    - "All `docker compose` commands are replaced with `podman compose`"
    - "All `docker volume` commands are replaced with `podman volume`"
    - "Volume path references use Podman paths, not /var/lib/docker"
    - "`docker run` in the backup section is replaced with `podman run`"
  artifacts:
    - path: "DEPLOY.md"
      provides: "Podman-based deployment guide"
  key_links:
    - from: "DEPLOY.md Section 3"
      to: "Ubuntu 24.04 Podman install"
      via: "apt install podman podman-compose"
---

<objective>
Replace all Docker-specific instructions in DEPLOY.md with Podman equivalents.

Purpose: The project uses Podman (compose file already uses `Containerfile`), but DEPLOY.md still instructs deployers to install Docker Engine and use `docker compose` / `docker volume` / `docker run` commands throughout.

Output: Updated DEPLOY.md with Podman install instructions and all `docker` CLI calls replaced with `podman` equivalents.
</objective>

<execution_context>
@/home/reset/.claude/get-shit-done/workflows/execute-plan.md
@/home/reset/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
</context>

<tasks>

<task type="auto">
  <name>Task 1: Replace Docker install section and all docker CLI references in DEPLOY.md</name>
  <files>DEPLOY.md</files>
  <action>
Edit DEPLOY.md to replace all Docker-specific content with Podman equivalents. Make the following changes:

**Section 2 firewall warning (line ~32):**
Change the warning from Docker-specific to Podman rootful context. The warning about UFW bypass applies to rootful container engines generally. Update to:
> **WARNING:** Do this **before** starting containers. Rootful container engines (including `podman` run as root) can insert iptables rules that bypass UFW. A Hetzner Cloud Firewall operates at the hypervisor level and cannot be bypassed this way.

**Section 3 heading and content — replace entirely:**
Replace "## 3. Install Docker Engine" with "## 3. Install Podman"

Replace the entire section body (remove conflicting packages block, GPG/APT repo setup, and docker-ce install) with:

```sh
apt-get update
apt-get install -y podman podman-compose
```

Replace the verify step with:
```sh
podman compose version
```

**`docker volume create` (line ~210):**
`docker volume create` → `podman volume create`

**`docker volume inspect` (line ~213):**
`docker volume inspect` → `podman volume inspect`

**Volume path note (line ~215-216):**
Change the comment and copy command path. Podman rootful stores volumes at `/var/lib/containers/storage/volumes/`. Update the comment from:
`# Copy the file — replace /var/lib/docker/volumes/... with the actual Mountpoint value`
to:
`# Copy the file — replace /var/lib/containers/storage/volumes/... with the actual Mountpoint value`

Update the cp command from:
`cp synapse/homeserver.yaml /var/lib/docker/volumes/$(basename "$PWD")_synapse_data/_data/homeserver.yaml`
to:
`cp synapse/homeserver.yaml /var/lib/containers/storage/volumes/$(basename "$PWD")_synapse_data/_data/homeserver.yaml`

**All remaining `docker compose` occurrences:**
Replace every `docker compose` with `podman compose` throughout the entire file. This covers:
- `docker compose up -d frontend`
- `docker compose run --rm certbot ...` (all three occurrences)
- `docker compose build ...`
- `docker compose up -d`
- `docker compose ps`
- `docker compose exec certbot ...`
- `docker compose exec synapse ...`
- `docker compose down -v` (all occurrences in warnings)
- `docker compose restart sheet-service`
- `docker compose restart synapse`
- `docker compose ps frontend`

**`docker run --rm` in backup section (line ~430):**
`docker run --rm` → `podman run --rm`

**Section 13 backup prose (line ~414):**
Where it says "all Docker named volumes", change to "all named container volumes".

**Troubleshooting table (line ~448):**
The reference to `docker-compose.yml` filename in the last row stays as-is — the file is literally named `docker-compose.yml`.
  </action>
  <verify>
    <automated>grep -c "docker compose\|docker volume\|docker run\|docker-ce\|docker\.asc\|docker\.list\|download\.docker\.com\|Install Docker\|## 3. Install Docker\|/var/lib/docker/volumes" DEPLOY.md; echo "Should be 0"</automated>
  </verify>
  <done>
All `docker compose`, `docker volume`, `docker run`, Docker install steps, and `/var/lib/docker` paths are gone from DEPLOY.md. Section 3 installs podman and podman-compose via apt. `podman compose version` is the verify command. All warnings referencing Docker are reworded for Podman. Zero grep hits for the legacy Docker patterns listed in the verify command.
  </done>
</task>

</tasks>

<verification>
Run the automated verify command — it must output `0`:
```sh
grep -c "docker compose\|docker volume\|docker run\|docker-ce\|docker\.asc\|docker\.list\|download\.docker\.com\|Install Docker\|## 3. Install Docker\|/var/lib/docker/volumes" DEPLOY.md
```

Manual spot-check:
- Section 3 heading reads "Install Podman"
- Section 3 body contains `apt-get install -y podman podman-compose`
- Section 8 volume copy path reads `/var/lib/containers/storage/volumes/`
- Section 10 certbot commands use `podman compose run --rm`
- Section 11 health checks use `podman compose ps` and `podman compose exec`
- Section 13 backup uses `podman run --rm`
</verification>

<success_criteria>
DEPLOY.md guides a deployer to install Podman (not Docker) and use `podman compose` for all lifecycle operations. No `docker` CLI command appears anywhere in the deploy instructions (the filename `docker-compose.yml` in the troubleshooting table is acceptable — it is the literal filename).
</success_criteria>

<output>
After completion, create `.planning/quick/2-check-deployment-for-docker-specific-ste/2-SUMMARY.md` with what was changed.
</output>
```

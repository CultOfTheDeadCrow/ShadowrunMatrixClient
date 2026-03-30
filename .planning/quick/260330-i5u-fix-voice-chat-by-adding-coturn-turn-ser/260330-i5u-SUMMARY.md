---
phase: quick
plan: 260330-i5u
subsystem: voice/webrtc
tags: [coturn, turn-server, webrtc, voice-chat, nat-traversal, docker-compose, synapse]
dependency_graph:
  requires: []
  provides: [VOICE-TURN]
  affects: [voice-chat, docker-compose, synapse-config]
tech_stack:
  added: [coturn/coturn:4]
  patterns: [HMAC-auth TURN, Synapse TURN credential delegation, RTCIceServer parameter injection]
key_files:
  created:
    - infrastructure/turnserver.conf
    - secrets/turn_secret.txt.example
  modified:
    - docker-compose.yml
    - synapse/homeserver.yaml.template
    - src/lib/voice/webrtc.ts
    - src/hooks/useVoiceSession.ts
decisions:
  - coturn uses network_mode: host — Docker bridge NATs relay addresses; coturn must bind directly to host ports
  - no-tls and no-dtls in turnserver.conf — TLS termination handled by nginx
  - TURN credentials cached in cachedIceServers module variable — credentials are valid for turn_user_lifetime (24h), no need to re-fetch per peer
  - Google STUN prepended to fetched TURN server list — fastest resolution on open NATs
  - fetchTurnCredentials returns null on failure — createPeer falls back to FALLBACK_ICE_SERVERS (Google STUN only)
metrics:
  duration: 298 sec
  completed: "2026-03-30"
  tasks_completed: 2
  files_changed: 6
---

# Phase quick Plan 260330-i5u: Fix Voice Chat by Adding coturn TURN Server Summary

**One-liner:** coturn TURN server added to compose stack with HMAC auth, Synapse wired to delegate credentials via turn_uris, WebRTC client fetches TURN credentials from Synapse before establishing peer connections.

## What Was Built

Voice chat previously used hardcoded Google STUN-only ICE servers, which fails for ~30% of connections (symmetric NAT) and 100% of mobile hotspot users. This fix adds a full TURN relay path without changing any voice UI, signaling, or peer connection lifecycle logic.

### Task 1: Infrastructure — coturn + Synapse TURN config

- `infrastructure/turnserver.conf`: coturn config with `use-auth-secret` + `static-auth-secret=YOUR_TURN_SECRET` (HMAC auth), relay port range 49152-50000, `no-tls`/`no-dtls` (nginx handles TLS), `no-cli`, `no-software-attribute`
- `docker-compose.yml`: coturn service with `network_mode: host` (critical — bridge mode NATs relay addresses), `depends_on: synapse: condition: service_healthy`
- `synapse/homeserver.yaml.template`: `turn_uris`, `turn_shared_secret: "YOUR_TURN_SECRET"`, `turn_user_lifetime: 86400000`, `turn_allow_guests: false`
- `secrets/turn_secret.txt.example`: follows existing `*.txt.example` pattern for secrets documentation

### Task 2: WebRTC client — fetch TURN credentials from Synapse

- `src/lib/voice/webrtc.ts`: Renamed `ICE_SERVERS` to `FALLBACK_ICE_SERVERS`, added optional `iceServers?: RTCIceServer[]` parameter to `createPeer` (6th argument), RTCPeerConnection now uses `iceServers ?? FALLBACK_ICE_SERVERS`
- `src/hooks/useVoiceSession.ts`: Added module-level `cachedIceServers: RTCIceServer[] | null`, added `fetchTurnCredentials()` that calls `client.turnServer()` (matrix-js-sdk method for `GET /_matrix/client/v3/voip/turnServer`), prepends Google STUN to TURN server list, caches result; `joinVoice` calls `fetchTurnCredentials()` after acquiring mic stream; both `createPeer` call sites in `handleSignal` pass `cachedIceServers ?? undefined`

## Key Link: Shared Secret

`infrastructure/turnserver.conf` `static-auth-secret=YOUR_TURN_SECRET` MUST match `synapse/homeserver.yaml.template` `turn_shared_secret: "YOUR_TURN_SECRET"` — deployer replaces both placeholders with the same secret before first start.

## Deployer Action Required

Before starting the stack:
1. Copy `secrets/turn_secret.txt.example` to `secrets/turn_secret.txt` and replace with a long random string
2. In `infrastructure/turnserver.conf`: replace `YOUR_TURN_SECRET` and `YOUR_DOMAIN`
3. In `synapse/homeserver.yaml.template`: replace `YOUR_TURN_SECRET` and `YOUR_DOMAIN` in the turn_uris/turn_shared_secret block (same values as step 2)
4. Open port 3478 (UDP+TCP) and 49152-50000 (UDP) on the host firewall (Hetzner Cloud Firewall)

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

- `YOUR_TURN_SECRET` in `infrastructure/turnserver.conf` and `synapse/homeserver.yaml.template` — intentional deployer placeholder, same as existing `YOUR_DOMAIN` / `YOUR_PG_PASSWORD` pattern. Not a functional stub; deployer fills before first start.
- `YOUR_DOMAIN` in `infrastructure/turnserver.conf` and the TURN URIs in `homeserver.yaml.template` — same intentional placeholder pattern.

## Self-Check: PASSED

Files exist:
- infrastructure/turnserver.conf: FOUND
- secrets/turn_secret.txt.example: FOUND
- docker-compose.yml (coturn service): FOUND
- synapse/homeserver.yaml.template (turn_uris): FOUND
- src/lib/voice/webrtc.ts (iceServers parameter): FOUND
- src/hooks/useVoiceSession.ts (turnServer call): FOUND

Commits:
- ff2cf9b: feat(quick-260330-i5u): add coturn TURN server and configure Synapse TURN
- 7d30de2: feat(quick-260330-i5u): fetch TURN credentials from Synapse for WebRTC peers

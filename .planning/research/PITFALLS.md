# Pitfalls Research

**Domain:** CouchDB-backed character sheet service + SR5/SR6 dice mechanics — added to existing React/Synapse Matrix client
**Researched:** 2026-03-06
**Confidence:** HIGH for CouchDB/CORS/Podman (official docs + known browser constraints); HIGH for SR dice edge cases (rules text confirmed via community analysis); MEDIUM for Matrix token auth caching patterns (official spec + inference from Synapse rate-limit docs)

---

## Critical Pitfalls

### Pitfall 1: CouchDB CORS Wildcard + Credentials Incompatibility

**What goes wrong:**
Setting `origins = *` in CouchDB's CORS config while also needing `credentials = true` causes all credentialed browser requests to be rejected with a CORS error. The browser will refuse to use credentials (cookies or Authorization headers) when the server responds with `Access-Control-Allow-Origin: *`. Since the Node middleware talks to CouchDB server-side (not from the browser), this is only a problem if anyone tries to expose CouchDB directly to the browser — but it is a trap that gets hit when debugging: a developer opens the CouchDB Fauxton admin UI from a different origin, or tests directly from a browser dev console, and gets CORS failures that lead them to set `origins = *`, which then silently breaks credentialed requests.

**Why it happens:**
This is a browser CORS spec constraint, not a CouchDB bug. `Access-Control-Allow-Origin: *` explicitly prohibits `Access-Control-Allow-Credentials: true` per the CORS spec. CouchDB enforces this by refusing to set both simultaneously. Many tutorials set `origins = *` as a "just make it work" step without noting that this disables any credential-based auth from the browser.

**How to avoid:**
CouchDB should NOT be directly exposed to the browser at all. The Node middleware is the only consumer of CouchDB. Configure CouchDB to bind only to `127.0.0.1` (or the pod-internal network interface) and disable CORS entirely on CouchDB — CORS is irrelevant when the only client is a same-host Node process. The Vite dev server or the React app never contacts CouchDB directly.

**Warning signs:**
- `credentials = true` and `origins = *` appearing together in `local.ini`
- A mapped port for CouchDB in `podman-compose.yml` / `dev-server.sh` that is accessible from the browser's origin
- Developer console showing CORS errors on requests to port 5984

**Phase to address:**
CouchDB + Node middleware service setup phase (first backend phase).

---

### Pitfall 2: Node Middleware Calling Synapse `/account/whoami` on Every Request — No Token Cache

**What goes wrong:**
The Node middleware must verify that each incoming request's Matrix Bearer token is valid. The naïve implementation calls `GET /_matrix/client/v3/account/whoami` on every API request. At ~8 users, a user with the sheet panel open triggers a verification call on every sheet read, every skill update, and every dice roll submission — potentially dozens per minute. Synapse's default `rc_message` rate limiter applies to authenticated requests from a user, including admin API calls. Under burst conditions the middleware's own whoami calls can trigger 429 responses, breaking auth verification.

**Why it happens:**
The `whoami` endpoint is the simplest way to verify a Matrix access token without maintaining a token database. It also returns the `user_id` needed for permission checks (own sheet vs. others' sheets). But with no caching, the middleware has O(n_requests) calls to Synapse, and Synapse's rate limiter does not distinguish "app-level auth verification" from user traffic.

**How to avoid:**
Cache verified tokens in the middleware process with a short TTL (e.g., 60 seconds). Use a Map keyed by token string, storing `{ userId, expiresAt }`. On each request: if token is in cache and not expired, skip the whoami call. On 401 from CouchDB or explicit logout, evict the cache entry. The TTL should be shorter than Matrix's default session expiry (which is effectively infinite until logout) — 60s is a reasonable balance between freshness and call reduction. Importantly, do NOT use a long TTL: if a user is deactivated via the admin panel, the middleware would continue accepting their requests for the TTL duration.

**Warning signs:**
- Middleware logs showing a whoami call on every `GET /sheet/:userId` request
- 429 responses from Synapse appearing in middleware error logs during normal usage
- Latency on all sheet endpoints dominated by the Synapse round-trip

**Phase to address:**
Node middleware auth layer phase.

---

### Pitfall 3: CouchDB Document Conflicts from Concurrent Sheet Edits — Blind Retry Overwrites Other User's Changes

**What goes wrong:**
CouchDB uses optimistic concurrency: every `PUT` requires the current `_rev`. If two users (e.g., a player and the GM) update a sheet within the same second, the second `PUT` returns `409 Conflict`. A naïve retry pattern — fetch the latest `_rev`, re-apply the same update, then re-PUT — silently overwrites changes made by the other user between the two writes. For a character sheet this means one user's attribute edits are lost.

**Why it happens:**
CouchDB's MVCC model is correct for replication scenarios. In a single-node middleware, 409 means "someone wrote between your read and your write." The correct response is to merge changes, not to fetch-and-overwrite. Most Node tutorials show simple retry-until-success loops that do exactly the wrong thing.

**How to avoid:**
Implement conflict resolution as a field-level merge, not a document-level overwrite. The middleware should:
1. Catch 409 on `PUT`
2. Fetch the latest document
3. Apply only the specific fields that were changed in this request to the latest document (delta-merge, not replace-all)
4. Retry the `PUT` with the new `_rev`

For character sheets, a field-level merge is safe because SR attributes are independent values — a GM editing Initiative does not conflict with a player editing Agility. Limit retries to 3 attempts; after that, return 409 to the client with a "sheet was modified, refresh and retry" message.

**Warning signs:**
- Sheet saves silently dropping changes reported by users
- `conflicts` array appearing in `GET /sheet/:id?conflicts=true` responses
- "Oops, I just overrode your edit" appearing in playtesting

**Phase to address:**
CouchDB document design and middleware write endpoints phase.

---

### Pitfall 4: Podman Rootless Networking — Containers Cannot Reach Each Other via `localhost`

**What goes wrong:**
In Podman rootless mode (the standard for non-root dev setups), containers in separate pods/containers do NOT share a network namespace. `localhost` inside the Node middleware container resolves to that container's loopback, not the host or the CouchDB container. A Node middleware configured with `COUCHDB_URL=http://localhost:5984` will get connection refused at runtime even though CouchDB is running on the same host.

**Why it happens:**
Podman rootless uses `pasta` (since Podman 5.0; previously `slirp4netns`) for network isolation. Unlike Docker's default bridge where all containers share a `docker0` bridge with routable IPs, rootless Podman containers are isolated. Within the same Podman pod (not just the same host), containers share a network namespace and CAN use localhost — but only if they are explicitly in the same pod.

**How to avoid:**
Use a Podman pod: `podman pod create --name shadowrun-backend` then start both CouchDB and the Node middleware in the same pod. Within a pod, `localhost:5984` works as expected. Alternatively, create a custom Podman network with DNS enabled (`podman network create shadowrun-net`) and address containers by name (`http://couchdb:5984`). The `dev-server.sh` approach already used for Synapse should be extended with the same pattern. Synapse is likely in its own container — it does not need to be co-podded with CouchDB; only the middleware needs to reach CouchDB.

**Warning signs:**
- `ECONNREFUSED` in Node middleware logs when targeting `localhost:5984`
- `podman ps` shows all containers running, but middleware health check fails
- Works when run directly on host with `node server.js`, fails inside container

**Phase to address:**
Containerization and Podman networking phase.

---

### Pitfall 5: SR5 Glitch Calculation with a 1-Die Pool Always Flags Critical Glitch

**What goes wrong:**
SR5 glitch rule: glitch = more than half the dice show 1. Critical glitch = glitch AND zero hits. With a dice pool of 1: rolling a 1 satisfies "more than half" (1 > 0.5), AND a 1 is not a hit, so it is simultaneously a glitch and a zero-hits result — flagged as a critical glitch. This is mathematically correct per the rules, but startling: a 16.67% chance of critical glitch on a single die is much higher than most players expect. Implementations that use `Math.floor(pool / 2)` as the threshold get it wrong for odd-numbered pools.

**The correct formula:**
```
glitch_threshold = Math.floor(pool / 2) + (pool % 2 === 0 ? 0 : 0)
// WRONG — this gives floor(1/2)=0, so ≥1 ones triggers glitch on a 1-die pool ✓
// Actually: threshold = strictly more than half = pool / 2
// ones_count > pool / 2  (using strict >, not >=)
// For pool=1: ones_count > 0.5 → ones_count >= 1 → any 1 is a glitch ✓
// For pool=2: ones_count > 1 → need 2 ones → both dice must be 1 ✓
// For pool=3: ones_count > 1.5 → need 2 ones ✓
```

Use `ones > pool / 2` (strict greater-than with floating point comparison).

**Why it happens:**
Developers use integer division `Math.floor(pool / 2)` as the threshold and compare with `>=`, which gives a different result on odd pools. On pool=3: `Math.floor(3/2)=1`, `ones >= 1` triggers glitch with a single 1 — WRONG (should require 2).

**How to avoid:**
Use `ones > pool / 2` directly. Do not use integer division. Add unit tests for pools 1, 2, 3, 4, 5 covering the boundary cases. Separately handle the `pool <= 0` case before rolling (see Pitfall 6).

**Warning signs:**
- Pool-3 tests showing glitch rates of ~42% instead of the expected ~14%
- Players complaining that the dice roller is "too harsh"

**Phase to address:**
SR dice math implementation phase.

---

### Pitfall 6: Zero or Negative Dice Pool — Auto-Fail vs. Long Shot Ambiguity

**What goes wrong:**
SR5 rules specify that a pool reduced to 0 or below is an automatic failure — unless the player spends an Edge point to make a Long Shot Test (rolling Edge dice instead). A naive implementation that passes `pool = 0` or `pool = -2` to a `rollDice(pool)` function will either crash (`Array(0)` is valid but confusing), return an empty result treated as success, or call `Math.random()` zero times and return no hits (which is technically a critical glitch: zero hits, and "more than half" of zero dice showing 1 is undefined).

**Why it happens:**
Dice modifiers (wound penalties, environmental modifiers, gear penalties) stack. It is entirely possible in play for a pool to go negative. The dice engine is typically implemented as "roll N d6, count 5s and 6s" — there is no natural guard for N ≤ 0.

**How to avoid:**
Add an explicit pre-roll check:
```typescript
if (effectivePool <= 0) {
  return {
    hits: 0,
    ones: 0,
    isGlitch: false,
    isCriticalGlitch: false,
    isAutoFail: true,
    longShotAvailable: true,
    rawPool: effectivePool,
  };
}
```
The UI should detect `isAutoFail` and offer the Long Shot dialog (roll Edge dice) separately. Never pass a zero or negative value to the roll function. In SR6, limits are removed, but the zero-pool rule still applies.

**Warning signs:**
- JavaScript `Array(-1)` error in dice engine
- "NaN hits" displayed in chat
- A pool showing 0 counting as a success because `ones > 0 / 2 = 0` → false → no glitch → 0 hits treated as clean zero

**Phase to address:**
SR dice math implementation phase.

---

### Pitfall 7: SR5 Limit of 0 Produces No Hits Regardless of Roll

**What goes wrong:**
SR5 limits cap the maximum hits on a test. A limit of 0 means NO hits are counted regardless of the roll — the result is always 0 hits. This is rules-correct but counterintuitive. If the implementation applies `Math.min(hits, limit)` and `limit = 0`, every roll returns 0 hits. A user rolling 8 dice with 6 actual hits, against a limit of 0, scores 0 hits — which then appears to be a critical glitch if they also have no other successes. Implementations often forget to handle this as a display concern: "you scored 6 hits, but your limit of 0 reduced it to 0" needs to be surfaced to the player, not silently zeroed.

**Why it happens:**
Limits of 0 can arise from extremely damaged or improvised gear, or from stacked penalties. Developers testing with normal limits (2–8) never hit this case.

**How to avoid:**
After applying the limit cap, store both raw hits and limited hits separately in the result:
```typescript
const rawHits = dice.filter(d => d >= 5).length;
const cappedHits = limit !== null ? Math.min(rawHits, limit) : rawHits;
```
Display both in the chat result when `cappedHits < rawHits`. In SR6 (no limits), this whole calculation is skipped; the edition flag must gate this logic.

**Warning signs:**
- Chat messages showing "0 hits" with no explanation on large dice pools
- Players thinking the dice roller is broken when limit is 0 or 1

**Phase to address:**
SR dice math implementation phase.

---

### Pitfall 8: SR5 vs SR6 Edition Switch — Limit Field Silently Ignored in SR6

**What goes wrong:**
Character sheets stored for SR5 include a `limit` field on skills and attributes. When the group switches to SR6 (or tests with SR6 config), the limits field is still present in documents but should be ignored. If the dice engine reads `limit` unconditionally, SR6 rolls will be incorrectly capped. Conversely, if a sheet is created in SR6 mode and the `limit` field is omitted, loading it in SR5 mode causes `undefined` limit → `Math.min(hits, undefined) = NaN`.

**Why it happens:**
The edition config is global (per group), not per-document. Documents don't know which edition they were created under. The dice engine is called with whatever is in the sheet document without edition-gating.

**How to avoid:**
The edition flag should be in the middleware's config (or a top-level config document in CouchDB), not derived from document fields. The dice roll API endpoint should accept `edition` as a parameter and apply limits only when `edition === 'sr5'`. Sheet documents should store limits as a field regardless of edition — they're simply ignored in SR6. Validate that when `edition === 'sr5'`, limit is a non-negative integer; default to `Infinity` (no cap) if missing.

**Warning signs:**
- `NaN` hits in chat when loading SR6 sheets in SR5 mode
- SR6 rolls returning fewer hits than expected (limit field still being applied)

**Phase to address:**
SR dice math implementation phase, edition config design.

---

### Pitfall 9: Matrix Chat Roll Message — Markdown/Special Characters in `body` vs `formatted_body`

**What goes wrong:**
Matrix `m.room.message` events have two text fields: `body` (plain text fallback) and `formatted_body` (HTML, used when `format: "org.matrix.custom.html"`). SR dice results contain characters that markdown-render differently than intended: `≥`, `→`, backticks, asterisks, and brackets. In the `body` field, the existing react-markdown renderer in the chat timeline will interpret `**6 hits**` as bold and `[crit glitch]` as a link attempt. Unescaped `<` characters in the `formatted_body` break HTML parsing.

**Why it happens:**
The dice result string is generated programmatically and injected directly into the message body without escaping. The existing message renderer applies markdown to all `m.text` messages. Dice results were not designed as user-typed markdown.

**How to avoid:**
Use the `org.matrix.custom.html` format for dice result messages: provide a clean `formatted_body` with explicit HTML (no markdown) and a plain-text `body` with no markdown syntax. In `formatted_body`, escape `<`, `>`, `&` in all dynamic strings. In `body`, avoid `*`, `_`, `[`, `]`, `` ` `` characters — use plain ASCII equivalents (e.g., `>>` instead of `→`, parentheses instead of brackets for the result summary). The existing `react-markdown` renderer will apply to `body` if `formatted_body` is absent; with `format: "org.matrix.custom.html"` present, clients should prefer the HTML version.

**Warning signs:**
- Dice results in chat showing raw asterisks as bold text
- "NaN" or "undefined" in formatted dice results (unrelated escaping bug, caught early)
- Bracket pairs in roll descriptions rendering as empty links

**Phase to address:**
Dice roll chat posting phase.

---

### Pitfall 10: Sheet Panel Z-Index Conflict with Existing DossierModal and Lightbox

**What goes wrong:**
The existing z-index hierarchy is: CRT scanlines (9998), Lightbox portal (10000), DossierModal portal (10001), Admin modals (10002). A new character sheet panel implemented as a side-panel (not a portal) will live in the normal DOM flow at whatever z-index its CSS module assigns. If the sheet panel's container has `position: relative` or `overflow: hidden`, it creates a new stacking context that isolates the panel's z-index from the global hierarchy — the panel can appear under the CRT scanline overlay (9998) even if the panel itself has `z-index: 9999`.

**Why it happens:**
CSS transforms, `opacity < 1`, `overflow: hidden`, `isolation: isolate`, and `will-change` all create new stacking contexts. Any parent element of the sheet panel with one of these properties resets z-index scope. CSS Modules obscure this because the generated class names don't reveal the stacking context they create.

**How to avoid:**
For the sheet panel (non-modal sliding panel), set it to render at the same DOM level as the main layout, not inside a deeply nested component. Assign it a z-index below 9997 (i.e., below CRT effects that must overlay everything). If the panel needs to appear above the chat timeline but below the CRT scanlines, `z-index: 100` is sufficient. For any sheet-triggered modal (e.g., dice roll dialog), use `ReactDOM.createPortal` targeting `document.body`, and assign z-index 10003 (above existing admin modals). Document the new z-index in PROJECT.md under the z-index hierarchy.

**Warning signs:**
- Sheet panel content appearing under the CRT scanline CSS overlay
- Dice roll dialog hidden behind DossierModal
- Glitch hover effect not firing on sheet panel elements (glitch-flash at 9999 may be occluded)

**Phase to address:**
Character sheet panel React component phase.

---

### Pitfall 11: CouchDB Proxy Authentication Secret Not Configured — Identity Spoofing Risk

**What goes wrong:**
CouchDB supports "proxy authentication" where the Node middleware passes a trusted `X-Auth-CouchDB-UserName` header to identify the user, and CouchDB accepts it without the user providing a password. If `proxy_use_secret` is NOT enabled in CouchDB's config, any process with network access to CouchDB can impersonate any user by sending arbitrary `X-Auth-CouchDB-UserName` headers. Since CouchDB is on the pod-internal network (not exposed to the internet), the threat is lower — but if a user finds a way to call CouchDB directly (e.g., via a misconfigured port), they can read or overwrite anyone's sheet.

**Why it happens:**
The default CouchDB config has `proxy_use_secret = false`. Documentation tutorials show the proxy auth pattern without always enabling the secret. The shared-secret validation (HMAC of username + secret) requires generating and storing a `chttpd_auth/secret` value in both CouchDB config and the Node middleware's env.

**How to avoid:**
Enable `proxy_use_secret = true` in CouchDB's `local.ini`. Generate a random secret at container init time and share it via environment variable between the CouchDB container and the Node middleware container (e.g., `COUCHDB_PROXY_SECRET`). The middleware generates the HMAC-SHA1 of the username and includes it as `X-Auth-CouchDB-Token`. Without this, never expose the CouchDB port outside the pod. For this project's scale (~8 users), the secret approach is straightforward and should be the default from day one.

**Warning signs:**
- CouchDB `local.ini` shows `proxy_use_secret = false` (or omitted, defaulting false)
- CouchDB port 5984 is mapped to host in `podman-compose.yml` without firewall restriction
- No `COUCHDB_PROXY_SECRET` in the middleware's env configuration

**Phase to address:**
CouchDB + Node middleware security configuration phase.

---

### Pitfall 12: Character Sheet Schema — SR5/SR6 Attribute Differences Baked Into Document Structure Too Early

**What goes wrong:**
SR5 and SR6 share most attributes (Body, Agility, Reaction, Strength, Willpower, Logic, Intuition, Charisma, Edge, Magic/Resonance) but differ in derived values and the presence of limits. Designing a document schema that embeds SR5 limits as top-level required fields makes SR6 documents invalid by that schema — or forces null/undefined values everywhere in SR6 mode. Conversely, designing for SR6 first and adding limits as optional fields causes type errors in SR5 mode when limits are expected to be numbers.

**Why it happens:**
Schema design during an initial sprint tends to optimise for the first edition implemented. When the second edition is added (even just as a config toggle), structural assumptions break and require either a migration or a messy union type.

**How to avoid:**
Design documents with a `schemaVersion` field from day one (start at `1`). Separate the invariant core (attributes shared by both editions) from edition-specific extensions:
```json
{
  "_id": "sheet::userId",
  "schemaVersion": 1,
  "userId": "...",
  "edition": "sr5",
  "core": { "body": 4, "agility": 5, ... },
  "sr5": { "limits": { "physical": 6, "mental": 5, "social": 4 } },
  "sr6": {},
  "skills": [...],
  "gear": [...],
  "augmentations": [...]
}
```
The middleware reads `edition` from the document and applies edition-specific logic. Future schema changes increment `schemaVersion` and the middleware handles migration on read (lazy migration pattern). CouchDB has no schema enforcement — the discipline is entirely in the middleware.

**Warning signs:**
- `limit` fields appearing in SR6 character sheet TypeScript types as `number | undefined`
- A "migration script" being discussed before v1.2 ships (too early — schema should be designed to avoid it)
- Different document shapes for different users depending on which edition was selected at creation time

**Phase to address:**
CouchDB document design phase (before any sheets are created).

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| No token cache in middleware | Simpler auth code, no TTL logic | 429 rate-limit errors under normal use; latency on every request | Never — add cache from the start |
| Direct CouchDB admin credentials in middleware (instead of proxy auth) | Skip HMAC setup | Admin account has unrestricted DB access; leaked env var = full DB compromise | Never for production; OK for throwaway local dev only |
| `schemaVersion` omitted from first document design | Saves one field | Impossible to migrate documents later without scanning all docs for heuristic type detection | Never — one field costs nothing |
| Dice roll math without unit tests | Faster to ship | Silent wrong results that players notice but can't diagnose; subtle float/integer bugs invisible without tests | Never — dice math is the core correctness requirement |
| Sheet panel as modal rather than slide-in panel | Easier z-index management | Users cannot reference sheet while typing in chat | Acceptable for MVP if labeled as temporary |
| No conflict retry logic (return 409 to client) | Simpler middleware | User sees "save failed" on simultaneous GM + player edits | Acceptable for MVP; must be resolved before group play |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| CouchDB ↔ Node middleware | Using CouchDB admin credentials in middleware instead of proxy auth | Use proxy auth (`X-Auth-CouchDB-UserName` + HMAC secret); admin creds have unrestricted access and cannot be scoped per-user |
| Synapse `whoami` ↔ middleware | Calling whoami on every request | Cache token → userId mapping with 60s TTL; evict on logout or 401 |
| Matrix SDK ↔ dice roll post | Using `client.sendTextMessage()` for dice results | Use `client.sendMessage()` with `format: "org.matrix.custom.html"` and explicit `body` + `formatted_body`; sendTextMessage does not support formatted_body |
| Podman ↔ CouchDB + middleware | Separate containers addressing each other via `localhost` | Use a shared Podman pod or named network with DNS; `localhost` in rootless containers is container-local |
| CouchDB `_rev` ↔ concurrent writes | Fetch-latest-rev then overwrite on 409 | Delta-merge: apply only changed fields to latest doc, retry PUT; full-document replacement silently drops concurrent changes |
| SR dice engine ↔ zero pool | Passing `pool = 0` to roll function | Guard before calling roll engine: return `isAutoFail: true` result immediately; never pass ≤ 0 to roll |
| React sheet panel ↔ existing z-index | Inline panel using high z-index to appear above chat | Keep panel below 9997; use portal + z-index 10003 for dice modal overlay |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Whoami call per request | Latency on all sheet API calls; Synapse 429 under burst | Token cache with 60s TTL in middleware process | With 8 users, burst during session start (all users reload) |
| Full document fetch before every field update | Double read-write on every attribute change | Use a single `PATCH`-style middleware endpoint that applies a delta internally; batch small field updates | Even at 8 users if sheet auto-saves on every keystroke |
| CouchDB design docs with complex map functions | Slow index build on first query after restart | Keep views simple; for this scale (8 users × 1 sheet each) a scan is acceptable | Not a concern at 8 docs total; would matter at 1000+ |
| Polling CouchDB from React for live sheet updates | Polling interval × open tabs drains connections | Use CouchDB `_changes` feed via middleware SSE or WebSocket; or accept that sheet updates require manual refresh for v1.2 | At 8 users, polling every 5s is fine; SSE is cleaner but not critical for MVP |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| CouchDB port exposed to host without firewall | Any user on LAN reads/writes all sheets directly | Bind CouchDB to pod-internal interface only; never publish port 5984 to host |
| Matrix token forwarded to CouchDB | CouchDB does not understand Matrix tokens; silently treats request as anonymous | Middleware must consume Matrix token for auth, then use proxy auth headers for CouchDB — two separate auth layers |
| GM designation stored client-side only | Client sends `isGM: true` field that middleware trusts | GM role must be stored in CouchDB (e.g., a `gm-roles` document per room) and verified server-side on every write |
| No rate limit on dice roll POST endpoint | A user could spam dice results to a room (Matrix rate limits apply, but middleware adds extra surface) | Middleware should enforce per-user rate limit on the roll endpoint (e.g., 10 rolls/10s) independent of Synapse |
| `proxy_use_secret = false` with CouchDB | Anything on the pod network can impersonate any user | Enable `proxy_use_secret = true` and shared HMAC secret from first deployment |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Dice roll dialog blocks navigation until dismissed | Player opens roll dialog, then needs to check another room — is stuck | Use a floating, dismissible dice tray or allow background dismiss; auto-dismiss after posting roll to chat |
| Sheet save failure is silent | Player edits attributes, 409 conflict discards changes with no feedback | Show a visible "save conflict — sheet was modified by another user, refresh to see latest" toast |
| "Critical glitch" shown on every 1-die roll of 1 | Player with a 1-die pool rolling a 1 sees "CRITICAL GLITCH" and thinks the roller is wrong | Add a tooltip or note: "1-die pool: any 1 is a glitch (you had 1 of 1 dice show 1)" to explain the math |
| SR5 limit display when limit = 0 or 1 | "You scored 4 hits — limit 0 — result: 0 hits" looks like a bug | Show "Limit 0 applied — all hits suppressed" explicitly; consider warning when limit is unusually low |
| Sheet panel opens over the chat area on narrow screens | Desktop-only, but still: panel overlay obscures recent rolls | Sheet panel should slide in alongside the member panel, not over the chat timeline |
| Dice result in chat has no roll breakdown on hover | Players can't verify the result | Include individual dice face values in `formatted_body` as a collapsible detail or a fixed-width monospace array: `[1,3,5,6,2,5]` |

---

## "Looks Done But Isn't" Checklist

- [ ] **CouchDB CORS:** Verify CouchDB binds only to internal interface — run `curl http://localhost:5984` from the browser host; it should refuse connection on port 5984 if not port-published
- [ ] **Token cache eviction:** Verify that after admin deactivates a user, their subsequent sheet requests return 401 within the TTL window (not instantly, but within 60s)
- [ ] **Conflict handling:** Verify simultaneous GM + player sheet write produces a merged result, not a 409 visible to the user or a silent data loss
- [ ] **Zero pool guard:** Run unit test: `rollDice(0)` and `rollDice(-3)` both return `isAutoFail: true` without executing any random calls
- [ ] **Glitch math:** Run unit test confirming `pool=1, ones=1` is critical glitch; `pool=2, ones=1` is NOT a glitch; `pool=3, ones=2` IS a glitch
- [ ] **SR5 limit=0:** Verify roll with limit=0 returns 0 hits with an explicit message, not silent zero
- [ ] **SR6 no limit:** Verify that with `edition=sr6`, limit field is not read and does not cap hits
- [ ] **Dice chat message:** Verify asterisks, brackets, and `>=` signs in dice result body do not render as markdown artifacts
- [ ] **Z-index stack:** Open DossierModal, then open dice roll dialog — dice dialog should appear above DossierModal (z-index 10003 > 10001)
- [ ] **Proxy auth secret:** Verify `proxy_use_secret=true` is set; attempt a direct CouchDB request with a fake X-Auth-CouchDB-UserName header — it should be rejected
- [ ] **GM designation:** Verify that a non-GM user sending `{ isGM: true }` to the middleware is still denied edit access to another user's sheet
- [ ] **Schema version field:** Every created sheet document has `schemaVersion: 1` and a read-back produces identical structure

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| CouchDB CORS misconfiguration | LOW | Update `local.ini`, restart CouchDB container; no data affected |
| Conflicted documents from no-merge retry | MEDIUM | Use `GET /sheet/:id?conflicts=true` to find conflicted revisions; write a one-time script to merge winning + losing rev fields; delete losing revision |
| Schema mismatch after structural change | HIGH | Write a migration endpoint in middleware: `POST /admin/migrate-schema`; scan all sheet docs, apply transformation, save with incremented `schemaVersion`; must be run before app restart |
| Dice math wrong results shipped | MEDIUM | Fix formula, add unit tests, redeploy middleware; any roll results already posted to Matrix chat are historical and cannot be recalled |
| Proxy auth secret not set + direct CouchDB access discovered | HIGH | Rotate CouchDB admin password, set `proxy_use_secret=true`, generate new HMAC secret, redeploy; audit CouchDB `_changes` feed for unauthorized writes |
| Z-index conflict (panel under CRT overlay) | LOW | CSS-only fix; adjust z-index value in CSS module, no logic change |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| CouchDB CORS wildcard + credentials | Phase: CouchDB service setup | `curl` from browser host to CouchDB port fails; middleware can reach CouchDB internally |
| No token cache → Synapse 429 | Phase: Node middleware auth layer | Middleware logs show single whoami call per token within TTL window |
| 409 conflict overwrites data | Phase: CouchDB document design + write endpoints | Simultaneous write test produces merged result |
| Podman rootless localhost isolation | Phase: Containerization + networking | `podman exec middleware curl http://couchdb:5984` succeeds; `curl http://localhost:5984` from outside pod fails |
| SR5 glitch wrong integer division | Phase: SR dice math | Unit tests pass for pools 1–5 boundary cases |
| Zero/negative pool crash | Phase: SR dice math | Unit tests: `rollDice(0)` returns auto-fail, no exception |
| Limit=0 silent zeroing | Phase: SR dice math | Unit test + chat message shows explicit limit-applied notice |
| SR5/SR6 edition flag gate | Phase: Dice roll API + edition config | SR6 rolls ignore limit field; SR5 rolls apply it |
| Markdown in dice chat body | Phase: Dice roll chat posting | Dice result chat messages render cleanly in existing react-markdown renderer |
| Sheet panel z-index conflict | Phase: Sheet panel React component | Dice modal appears above DossierModal; panel does not clip under CRT overlay |
| Proxy auth no secret | Phase: CouchDB security config | Fake username header rejected by CouchDB; `proxy_use_secret=true` in config |
| Schema SR5/SR6 baked-in too early | Phase: CouchDB document design | `schemaVersion` present in all documents; SR6 and SR5 sheets have identical top-level structure |

---

## Sources

- CouchDB 3.5 Authentication docs: https://docs.couchdb.org/en/stable/config/auth.html
- CouchDB 3.5 HTTP Server (CORS config): https://docs.couchdb.org/en/stable/config/http.html
- MDN CORS credentials with wildcard origin: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS/Errors/CORSNotSupportingCredentials
- CouchDB wildcard + credentials incompatibility (GitHub): https://github.com/pouchdb/add-cors-to-couchdb/issues/2
- CouchDB replication and conflict model: https://docs.couchdb.org/en/stable/replication/conflicts.html
- CouchDB proxy authentication Node.js reverse proxy: https://www.npmjs.com/package/couchdb-auth-proxy
- Podman basic networking docs: https://github.com/containers/podman/blob/main/docs/tutorials/basic_networking.md
- Podman pasta DNS TCP resolution issue: https://github.com/containers/podman/issues/23239
- Podman host unreachable from container bridge (v5): https://github.com/containers/podman/issues/22653
- Shadowrun 5e Dice Mechanics (Fandom SRD): https://shadowrun-5th-srd.fandom.com/wiki/Dice_Mechanics
- SR5 zero dice pool ruling (Shadowrun official forums): https://forums.shadowruntabletop.com/index.php?topic=2880.0
- SR6 limits removal and Edge system overhaul: https://www.shadowrunsixthworld.com/shadowrun-sixth-world-faq/
- SR6 errata August 2019: https://www.shadowrunsixthworld.com/wp-content/uploads/SR6-Core-Rulebook-Errata-Aug-2019.pdf
- Matrix spec m.room.message formatting: https://spec.matrix.org/unstable/client-server-api/
- Synapse rate limiting configuration: https://matrix-org.github.io/synapse/latest/usage/configuration/config_documentation.html
- Neighbourhoodie CouchDB automatic conflict resolution (2024): https://neighbourhood.ie/blog/2024/12/11/automatic-conflict-resolution
- Josh W. Comeau CSS stacking contexts: https://www.joshwcomeau.com/css/stacking-contexts/

---
*Pitfalls research for: CouchDB + SR dice + Matrix token auth integration (v1.2 Runner Sheets & Dice)*
*Researched: 2026-03-06*

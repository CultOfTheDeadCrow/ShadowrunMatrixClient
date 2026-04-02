---
status: awaiting_human_verify
trigger: "Matrix sync loses access token after extended polling session, resulting in M_MISSING_TOKEN error."
created: 2026-04-02T00:00:00Z
updated: 2026-04-02T00:10:00Z
---

## Current Focus
<!-- OVERWRITE on each update - reflects NOW -->

hypothesis: CONFIRMED AND FIXED
test: TypeScript tsc --noEmit passed, vitest run passed (26 files, 150 tests)
expecting: Human verification that Matrix sync no longer drops the token mid-session
next_action: Await human confirmation

## Symptoms
<!-- Written during gathering, then IMMUTABLE -->

expected: Matrix sync long-poll loop continues indefinitely while the user is logged in
actual: After several minutes of successful 30s long-polls, the next sync request fails with errcode "M_MISSING_TOKEN" / error "Missing access token"
errors: |
  errcode: "M_MISSING_TOKEN"
  error: "Missing access token"
  The error occurs on a GET to /_matrix/client/v3/sync
  Prior to the error, events were being sent successfully and sync was returning 200s
reproduction: Run the app, log in, leave it running — sync eventually drops the token
started: Unknown when this started; observed in browser console logs

## Eliminated
<!-- APPEND only - prevents re-investigating -->

- hypothesis: matrix-js-sdk internally clears the access token
  evidence: SDK client is a simple wrapper; createMatrixClient always passes in the token at construction. No SDK-internal logout handlers registered.
  timestamp: 2026-04-02T00:02:00Z

- hypothesis: SessionExpiredScreen triggers clearAuth()
  evidence: SessionExpiredScreen is never rendered in App.tsx routing — it is dead code.
  timestamp: 2026-04-02T00:03:00Z

- hypothesis: localStorage being externally cleared causes rehydration with null credentials
  evidence: Possible but not the primary cause — the sheet API 401 handler is a concrete, always-present code path that clears credentials unconditionally.
  timestamp: 2026-04-02T00:04:00Z

## Evidence
<!-- APPEND only - facts discovered -->

- timestamp: 2026-04-02T00:01:00Z
  checked: src/lib/matrix/client.ts
  found: createMatrixClient() is a module-level singleton. Stops existing client, creates a fresh one with the provided accessToken.
  implication: Token loss at the SDK level cannot come from within this function alone.

- timestamp: 2026-04-02T00:01:00Z
  checked: src/lib/matrix/auth.ts
  found: logoutFromMatrix() calls client.logout(true) to invalidate the server-side token, then destroyMatrixClient().
  implication: Only called from AppLayout's manual logout button — not an automated path.

- timestamp: 2026-04-02T00:01:00Z
  checked: src/hooks/useMatrixClient.ts
  found: Effect depends on [accessToken, userId, deviceId, homeserverUrl]. isInitialSync read from store but NOT in deps — stale closure. The `isReady` React state captured in the startSync callback is also stale after first render — setIsReady(true) fires on every sync state event unnecessarily.
  implication: Stale closures are a correctness bug. The token-loss cause is credentials going null in the auth store.

- timestamp: 2026-04-02T00:02:00Z
  checked: src/stores/auth-store.ts
  found: clearAuth() sets all credentials to null. Persisted to localStorage.
  implication: Calling clearAuth() mid-session destroys the sync client on next render.

- timestamp: 2026-04-02T00:03:00Z
  checked: src/lib/sheets/api.ts lines 64-66, 87-89 (original)
  found: Both fetchSheet() and saveSheet() called useAuthStore.getState().clearAuth() unconditionally on HTTP 401 from the sheet service.
  implication: ROOT CAUSE — any 401 from the sheet service wipes all Matrix credentials. This destroys the sync client. The M_MISSING_TOKEN error appears when the in-flight 30s long-poll completes after the client is destroyed.

- timestamp: 2026-04-02T00:04:00Z
  checked: src/stores/sheet-store.ts + src/components/sheet/SheetPanel.tsx
  found: fetchSheet() called automatically on sheet panel open. saveSheet() called on user save.
  implication: Simply opening a character sheet while the sheet service is down/returning 401 would silently kill the Matrix session.

- timestamp: 2026-04-02T00:09:00Z
  checked: TypeScript build and full test suite after fixes
  found: tsc --noEmit: zero errors. vitest run: 26 files, 150 tests — all passed.
  implication: Fixes are type-safe and do not break any existing tests.

## Resolution
<!-- OVERWRITE as understanding evolves -->

root_cause: |
  src/lib/sheets/api.ts (lines 64-66 and 87-89 in original) called
  useAuthStore.getState().clearAuth() on any HTTP 401 from the sheet service.
  The sheet service uses the Matrix access token as its Bearer token. When the
  sheet service is unavailable, restarts, or rejects the token for any reason,
  this wiped all Matrix credentials from the auth store. The useMatrixClient
  effect then re-ran (because accessToken changed to null), stopped and destroyed
  the SDK client. Any in-flight 30s long-poll received M_MISSING_TOKEN because
  the client was stopped while the request was pending.

  Secondary bug: useMatrixClient.ts captured `isReady` React state in the
  startSync closure instead of using a ref, causing setIsReady(true) to fire
  on every sync state event after the first one (harmless but incorrect).

fix: |
  Primary fix (src/lib/sheets/api.ts): Removed both clearAuth() calls. Sheet
  service 401 errors now throw a normal Error (caught by sheet-store.ts and
  surfaced in the UI error state) just like any other non-OK response. The
  Matrix session is independent of the sheet service.

  Secondary fix (src/hooks/useMatrixClient.ts): Replaced stale `isReady` local
  state in the sync callback with a `useRef` (isReadyRef) so the callback always
  sees the current value. Also removed the unused `isInitialSync` import from
  useConnectionStore.

verification: |
  TypeScript tsc --noEmit: zero errors.
  vitest run: 26 test files, 150 tests — all passed.
  Awaiting human confirmation that M_MISSING_TOKEN no longer occurs during
  extended polling sessions.

files_changed:
  - src/lib/sheets/api.ts
  - src/hooks/useMatrixClient.ts

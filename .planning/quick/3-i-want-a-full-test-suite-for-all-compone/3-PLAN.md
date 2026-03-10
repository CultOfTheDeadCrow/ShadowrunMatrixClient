---
phase: quick-3
plan: 3
type: execute
wave: 1
depends_on: []
files_modified:
  - package.json
  - vite.config.ts
  - vitest.config.ts
  - src/test/setup.ts
  - src/lib/dice/sr5.test.ts
  - src/lib/utils/colors.test.ts
  - src/stores/message-store.test.ts
  - src/stores/room-store.test.ts
  - src/components/chat/DateSeparator.test.tsx
  - src/components/chat/TypingIndicator.test.tsx
  - src/components/chat/MessageItem.test.tsx
  - src/components/chat/MessageActions.test.tsx
  - src/components/rooms/RoomListItem.test.tsx
  - src/components/shared/GlitchEffect.test.tsx
  - src/components/shared/TypingText.test.tsx
  - src/components/chat/MessageComposer.test.tsx
  - src/components/chat/MessageList.test.tsx
autonomous: true
requirements: []

must_haves:
  truths:
    - "npm test runs without errors and all tests pass"
    - "Pure logic functions (sr5 dice, colors) are tested with deterministic assertions"
    - "Zustand store mutations are tested in isolation without a Matrix server"
    - "React components render without crashing under representative props"
    - "Integration tests cover MessageComposer submit flow wired to the message store"
  artifacts:
    - path: "vitest.config.ts"
      provides: "Vitest configuration with jsdom + @ alias"
    - path: "src/test/setup.ts"
      provides: "RTL jest-dom matchers globally extended"
    - path: "src/lib/dice/sr5.test.ts"
      provides: "Unit tests for countHits, isGlitch, isCritGlitch, applyLimit, deriveStats"
    - path: "src/stores/message-store.test.ts"
      provides: "Store tests for addMessage, prependMessages, applyEdit, applyRedaction"
    - path: "src/components/chat/MessageItem.test.tsx"
      provides: "Component render test for sent, optimistic, failed, edited, redacted states"
    - path: "src/components/chat/MessageComposer.test.tsx"
      provides: "Integration test: user types + submits, store receives sendMessage call"
  key_links:
    - from: "vitest.config.ts"
      to: "src/test/setup.ts"
      via: "setupFiles option"
      pattern: "setupFiles.*setup"
    - from: "src/components/chat/MessageComposer.test.tsx"
      to: "src/stores/message-store.ts"
      via: "vi.mock + store spy"
      pattern: "vi\\.mock.*message-store"
---

<objective>
Install Vitest and React Testing Library, then write a comprehensive test suite covering pure logic, Zustand stores, UI components, and one integration test for the MessageComposer send flow.

Purpose: Establish a test baseline before the v1.3 production-ready milestone ships. Zero tests exist today — this plan brings the project from 0% to full coverage of the stable, testable surface.
Output: Configured test runner, ~17 test files, all green on `npm test`.
</objective>

<execution_context>
@/home/reset/.claude/get-shit-done/workflows/execute-plan.md
@/home/reset/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.planning/PROJECT.md
</context>

<tasks>

<task type="auto">
  <name>Task 1: Install Vitest + RTL and configure the test runner</name>
  <files>package.json, vitest.config.ts, src/test/setup.ts</files>
  <action>
Install test dependencies:

```
npm install --save-dev vitest @vitest/ui jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

Create `vitest.config.ts` in the project root (do NOT fold into vite.config.ts — keeps dev config clean):

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

Create `src/test/setup.ts`:

```ts
import '@testing-library/jest-dom'
```

Add test scripts to package.json scripts:
- `"test": "vitest run"`
- `"test:watch": "vitest"`
- `"test:ui": "vitest --ui"`

Verify the runner starts by running `npm test` — it will report "no test files found" which is a passing exit code in vitest (the suite is empty yet).
  </action>
  <verify>
    <automated>cd /home/reset/Dev/Repos/ShadowrunMatrixClient && npm test 2>&1 | tail -5</automated>
  </verify>
  <done>npm test exits 0 and vitest reports 0 test files or all pass (no error about missing config or unresolved @).</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Unit tests for pure logic and Zustand stores</name>
  <files>
    src/lib/dice/sr5.test.ts,
    src/lib/utils/colors.test.ts,
    src/stores/message-store.test.ts,
    src/stores/room-store.test.ts
  </files>
  <behavior>
    sr5.test.ts:
    - countHits([5, 6, 1, 3]) === 2
    - countHits([1, 2, 3, 4]) === 0
    - isGlitch([1,1,1,1,5,5,5], 7) === true (4 ones > floor(7/2)=3)
    - isGlitch([1,1,5,5,5,5,5], 7) === false (2 ones not > 3)
    - isCritGlitch(0, true) === true
    - isCritGlitch(1, true) === false
    - applyLimit(5, 3) === 3
    - applyLimit(5, null) === 5
    - deriveStats with known attrs produces expected physicalLimit, stunMonitor values
    - limitTypeForAttr('BOD') === 'physical'
    - limitTypeForAttr('EDG') === null

    colors.test.ts:
    - getUserColor('@alice:matrix.org') returns string starting with 'hsl('
    - Same userId always returns same color (deterministic)
    - Two distinct userIds produce different colors (statistical — pick two well-separated hashes)

    message-store.test.ts (use zustand store directly, no React needed):
    - addMessage adds to empty room
    - addMessage skips echo: if sentEventIds contains msg.id, message not added
    - addMessage skips duplicate id already in room
    - prependMessages filters out duplicates already in room
    - applyEdit updates body and sets isEdited=true for matching eventId
    - applyRedaction sets isRedacted=true, body='[message deleted]', isEdited=false
    - reset clears messagesByRoom and sentEventIds

    room-store.test.ts:
    - setActiveRoom sets activeRoomId
    - markUnread adds roomId to unreadRooms set
    - markRead removes roomId from unreadRooms set
    - reset returns to initial state
  </behavior>
  <action>
Write test files using the vitest `describe/it/expect` API with globals:true (no imports needed for describe/it/expect/vi).

For store tests, import the store and call actions directly — Zustand stores are plain JS objects, no React provider needed. Call `useMessageStore.setState({ messagesByRoom: {}, sentEventIds: new Set() })` in beforeEach to reset between tests.

For sr5 tests, mock `Math.random` only in rollPool tests if tested; the other functions take inputs directly so no mocking needed.

Mock `@/lib/matrix/client` and `@/lib/matrix/messaging` modules for message-store sendMessage tests to avoid live network calls — or simply test the pure state-mutation actions (addMessage, prependMessages, applyEdit, applyRedaction, reset) which have no external dependencies.

Use `vi.mock` at the top of store files that import matrix modules:
```ts
vi.mock('@/lib/matrix/client', () => ({ getMatrixClient: vi.fn() }))
vi.mock('@/lib/matrix/messaging', () => ({ sendTextMessage: vi.fn(), loadInitialTimeline: vi.fn(() => []) }))
```
  </action>
  <verify>
    <automated>cd /home/reset/Dev/Repos/ShadowrunMatrixClient && npm test -- src/lib src/stores 2>&1 | tail -20</automated>
  </verify>
  <done>All unit and store tests pass. sr5 dice functions, colors utility, and all pure store mutations covered.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: Component tests and MessageComposer integration test</name>
  <files>
    src/components/chat/DateSeparator.test.tsx,
    src/components/chat/TypingIndicator.test.tsx,
    src/components/chat/MessageItem.test.tsx,
    src/components/chat/MessageActions.test.tsx,
    src/components/rooms/RoomListItem.test.tsx,
    src/components/shared/GlitchEffect.test.tsx,
    src/components/shared/TypingText.test.tsx,
    src/components/chat/MessageComposer.test.tsx,
    src/components/chat/MessageList.test.tsx
  </files>
  <behavior>
    DateSeparator: renders the provided date label text
    TypingIndicator: renders "typing..." text when given non-empty typers list; renders nothing when list is empty
    GlitchEffect: renders children without crashing
    TypingText: renders the provided text (static snapshot — no animation assertion needed in jsdom)
    RoomListItem: renders room name; applies unread indicator class when unread=true
    MessageActions: renders edit and delete buttons when isOwn=true and isAdmin=false; hides them when isOwn=false
    MessageItem (sent state): renders body text, sender name, timestamp string
    MessageItem (optimistic state): renders with "sending" visual indicator (aria or class)
    MessageItem (failed state): renders error state, retry button present
    MessageItem (redacted state): renders "[message deleted]"
    MessageItem (edited state): renders "(edited)" marker
    MessageList: renders all messages passed to it; shows empty state when messages=[]
    MessageComposer integration: user types text and presses Enter; sendMessage action on the message store is called with correct roomId and body (vi.mock the store's sendMessage)
  </behavior>
  <action>
Use `@testing-library/react` render + `@testing-library/user-event` for interactions. Import from `@testing-library/react`: `{ render, screen }`. Import `userEvent` from `@testing-library/user-event`.

Mock heavy dependencies at the top of each file that imports matrix-js-sdk or lib/matrix modules:
```ts
vi.mock('@/lib/matrix/presence', () => ({ getUserPresence: vi.fn(() => null) }))
vi.mock('@/lib/matrix/messaging', () => ({ sendEditMessage: vi.fn(), sendRedaction: vi.fn(), sendTextMessage: vi.fn() }))
vi.mock('@/lib/matrix/client', () => ({ getMatrixClient: vi.fn() }))
```

For MessageComposer integration test, mock the message store's sendMessage:
```ts
vi.mock('@/stores/message-store', () => ({
  useMessageStore: vi.fn((selector) => selector({ sendMessage: mockSendMessage }))
}))
```

Build a minimal `makeMessage` factory helper at the top of MessageItem.test.tsx:
```ts
const makeMessage = (overrides = {}): DisplayMessage => ({
  id: 'evt-1', body: 'Hello', sender: '@alice:server', senderName: 'Alice',
  timestamp: Date.now(), status: 'sent', isOptimistic: false, ...overrides
})
```

Each test file focuses on one component. Do not write snapshot tests — use `screen.getByText` and `screen.getByRole` assertions for resilience.

Components that import `react-markdown` or `date-fns` need no mocking — these work in jsdom.

If any component imports CSS modules or image files, add a vitest alias in vitest.config.ts:
```ts
// in test config
css: true
```
Or add `moduleNameMapper` equivalents — Vitest handles CSS imports by default in jsdom mode without special config.
  </action>
  <verify>
    <automated>cd /home/reset/Dev/Repos/ShadowrunMatrixClient && npm test 2>&1 | tail -30</automated>
  </verify>
  <done>All tests in all 17 test files pass. npm test exits 0. No "cannot find module" or "failed to resolve" errors.</done>
</task>

</tasks>

<verification>
Run the full suite after each task:

```bash
cd /home/reset/Dev/Repos/ShadowrunMatrixClient && npm test
```

All tests should exit 0. Check:
- Task 1: vitest resolves, @ alias works
- Task 2: sr5 dice math assertions hit expected numeric values; store mutations produce correct state shapes
- Task 3: component renders pass; MessageComposer integration confirms sendMessage is called with correct args
</verification>

<success_criteria>
- `npm test` exits 0 with all test files collected and passing
- sr5.ts dice functions fully covered by deterministic assertions
- Zustand store mutations (add, prepend, edit, redact, reset) tested without a live Matrix server
- All listed components render without crashing under representative prop sets
- MessageComposer submit flow tested end-to-end through the store interface
- No test relies on a live network connection or Matrix homeserver
</success_criteria>

<output>
After completion, create `.planning/quick/3-i-want-a-full-test-suite-for-all-compone/3-SUMMARY.md` following the summary template.
</output>

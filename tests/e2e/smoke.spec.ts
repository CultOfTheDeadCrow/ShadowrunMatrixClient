import { test, expect } from './fixtures'
import { USERS, SMOKE_ROOM } from './config'

/**
 * End-to-end smoke test: the critical happy path through the real stack.
 *
 *   log in (real terminal flow) -> open the seeded room -> send a message ->
 *   see it land in the timeline.
 *
 * If this passes, auth + sync + room list + send + timeline are all wired up
 * against a live Synapse.
 */
test('runner logs in, opens a room, and sends a message', async ({
  page,
  loginViaUI,
}) => {
  await loginViaUI(USERS.runner)

  // The seeded room shows up in the room list once initial sync completes.
  const room = page
    .getByTestId('room-list-item')
    .filter({ has: page.locator(`[data-room-name="${SMOKE_ROOM.name}"]`) })
    .or(page.locator(`[data-room-name="${SMOKE_ROOM.name}"]`))
  await room.first().waitFor({ state: 'visible', timeout: 30_000 })
  await room.first().click()

  // Composer is focused on room open; type a unique message and send with Enter.
  const message = `e2e ping w${test.info().workerIndex} ${Date.now()}`
  const composer = page.getByTestId('composer-input')
  await composer.waitFor({ state: 'visible' })
  await composer.fill(message)
  await composer.press('Enter')

  // The optimistic message should appear in the timeline almost immediately.
  await expect(
    page.getByTestId('message-item').filter({ hasText: message })
  ).toBeVisible({ timeout: 15_000 })
})

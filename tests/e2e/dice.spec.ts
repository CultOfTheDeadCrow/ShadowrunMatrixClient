import { test, expect } from './fixtures'
import { USERS, SMOKE_ROOM } from './config'

/**
 * Dice roll spec: open character sheet → click the seeded Pistols skill row →
 * dice dialog appears → roll → result renders in the dialog AND in the
 * active room's message timeline.
 *
 * Requires: e2e-runner has a seeded sheet (global-setup seeds it) and the
 * smoke room is active (so the dialog has an activeRoomId to post to).
 */
test('runner rolls dice via character sheet and sees result', async ({
  page,
  loginViaStorage,
}) => {
  await loginViaStorage(USERS.runner)

  // Open the smoke room first so there is an active room for the dice post.
  const room = page
    .getByTestId('room-list-item')
    .filter({ has: page.locator(`[data-room-name="${SMOKE_ROOM.name}"]`) })
    .or(page.locator(`[data-room-name="${SMOKE_ROOM.name}"]`))
  await room.first().waitFor({ state: 'visible', timeout: 30_000 })
  await room.first().click()

  // Open the character sheet from the status bar (title attr distinguishes it from
  // member-panel [SHEET] buttons).
  await page.locator('button[title="Open character sheet"]').click()

  // The seeded Pistols skill row should be visible.
  const skillRow = page.getByTestId('skill-row').filter({
    has: page.locator('[data-skill-name="Pistols"]'),
  })
  await skillRow.waitFor({ state: 'visible', timeout: 20_000 })
  await skillRow.click()

  // The dice dialog opens.
  await expect(page.getByTestId('dice-dialog')).toBeVisible({ timeout: 5_000 })

  // Hit [ROLL].
  await page.getByTestId('dice-roll-btn').click()

  // Result appears inside the dialog.
  await expect(page.getByTestId('dice-result')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('dice-result')).toContainText('Pistols')

  // The roll is also posted to the timeline as an optimistic message.
  await expect(
    page.getByTestId('message-item').filter({ hasText: 'Pistols' })
  ).toBeVisible({ timeout: 10_000 })
})

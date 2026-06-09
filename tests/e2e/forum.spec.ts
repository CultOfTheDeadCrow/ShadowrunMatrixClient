import { test, expect } from './fixtures'
import { USERS, FORUM_ROOM } from './config'

test('runner creates a forum thread and sees it in the thread list', async ({
  page,
  loginViaStorage,
}) => {
  await loginViaStorage(USERS.runner)

  // Open the seeded forum room from the sidebar.
  const forumRoom = page
    .getByTestId('room-list-item')
    .filter({ has: page.locator(`[data-room-name="${FORUM_ROOM.name}"]`) })
    .or(page.locator(`[data-room-name="${FORUM_ROOM.name}"]`))
  await forumRoom.first().waitFor({ state: 'visible', timeout: 30_000 })
  await forumRoom.first().click()

  // The forum view renders the [NEW THREAD] button.
  await expect(page.getByTestId('new-thread-btn')).toBeVisible({ timeout: 10_000 })
  await page.getByTestId('new-thread-btn').click()

  // The new-thread form appears.
  await expect(page.getByTestId('new-thread-form')).toBeVisible()

  const title = `e2e thread w${test.info().workerIndex} ${Date.now()}`
  await page.getByTestId('thread-title-input').fill(title)
  await page.getByTestId('thread-body-input').fill('>> test body from e2e runner')
  await page.getByTestId('thread-post-btn').click()

  // The form closes and the new thread appears in the list.
  await expect(page.getByTestId('new-thread-form')).not.toBeVisible({ timeout: 5_000 })
  await expect(
    page.getByTestId('thread-list-item').filter({ hasText: title })
  ).toBeVisible({ timeout: 15_000 })
})

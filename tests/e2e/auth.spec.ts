import { test, expect } from './fixtures'
import { USERS } from './config'

test.describe('auth flows', () => {
  test('bad credentials shows ACCESS DENIED and resets to username prompt', async ({
    page,
    loginViaUI,
  }) => {
    // loginViaUI wires up the full terminal flow; here we replicate it manually
    // so we can supply wrong credentials.
    await page.goto('/')
    await page.locator('body').click()

    const username = page.getByTestId('login-username')
    await username.waitFor({ state: 'visible' })
    await username.fill(USERS.runner.username)
    await username.press('Enter')

    const password = page.getByTestId('login-password')
    await password.waitFor({ state: 'visible' })
    await password.fill('WRONG_PASSWORD')
    await password.press('Enter')

    // Error banner appears.
    await expect(page.getByTestId('login-error')).toContainText('ACCESS DENIED', {
      timeout: 10_000,
    })

    // After ~2 s the form auto-resets to the username prompt.
    await expect(page.getByTestId('login-username')).toBeVisible({ timeout: 5_000 })
  })

  test('session persists across page reload', async ({ page, loginViaStorage }) => {
    await loginViaStorage(USERS.runner)

    // Reload — the persisted localStorage auth should skip login entirely.
    await page.reload()

    // App shell (sidebar disconnect button) reappears without going through login.
    await expect(
      page.getByRole('button', { name: '[DISCONNECT]' })
    ).toBeVisible({ timeout: 30_000 })
  })

  test('logout returns to login screen', async ({ page, loginViaStorage }) => {
    await loginViaStorage(USERS.runner)

    await page.getByRole('button', { name: '[DISCONNECT]' }).click()

    // Login username prompt should be visible again.
    await expect(page.getByTestId('login-username')).toBeVisible({ timeout: 10_000 })
  })
})

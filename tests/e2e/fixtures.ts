import { test as base, expect, type Page } from '@playwright/test'
import { HOMESERVER_URL, type TestUser } from './config'
import { login } from './helpers/matrix-api'

/**
 * Custom fixtures providing two ways to authenticate:
 *
 *  - loginViaUI:      drives the real terminal login flow (banner -> username ->
 *                     password -> sync). Use this for auth specs and the smoke test.
 *  - loginViaStorage: logs in over the API and injects the persisted zustand auth
 *                     blob into localStorage, skipping the UI. Use this for specs
 *                     where auth is setup, not the thing under test.
 */
interface AuthFixtures {
  loginViaUI: (user: TestUser) => Promise<void>
  loginViaStorage: (user: TestUser) => Promise<void>
}

export const test = base.extend<AuthFixtures>({
  loginViaUI: async ({ page }, use) => {
    await use(async (user: TestUser) => {
      await page.goto('/')

      // The banner types boot lines, but any key/click skips straight to the
      // username prompt. Click the screen to trigger the one-shot skip handler.
      await page.locator('body').click()

      const username = page.getByTestId('login-username')
      await username.waitFor({ state: 'visible' })
      await username.fill(user.username)
      await username.press('Enter')

      const password = page.getByTestId('login-password')
      await password.waitFor({ state: 'visible' })
      await password.fill(user.password)
      await password.press('Enter')

      // Login -> SyncScreen -> AppLayout. The sidebar disconnect button is a
      // stable signal that the authenticated shell has rendered.
      await page
        .getByRole('button', { name: '[DISCONNECT]' })
        .waitFor({ state: 'visible', timeout: 30_000 })
    })
  },

  loginViaStorage: async ({ page }, use) => {
    await use(async (user: TestUser) => {
      const session = await login(user.username, user.password)

      // Mirror auth-store's persist() shape (partialized state + version).
      const persisted = {
        state: {
          accessToken: session.accessToken,
          userId: session.userId,
          deviceId: session.deviceId,
          homeserverUrl: HOMESERVER_URL,
          isAuthenticated: true,
        },
        version: 0,
      }

      // Inject before any app code runs on first navigation.
      await page.addInitScript(
        ([key, value]) => {
          window.localStorage.setItem(key as string, value as string)
        },
        ['shadowrun-auth-storage', JSON.stringify(persisted)] as const
      )

      await page.goto('/')
      await page
        .getByRole('button', { name: '[DISCONNECT]' })
        .waitFor({ state: 'visible', timeout: 30_000 })
    })
  },
})

export { expect, type Page }

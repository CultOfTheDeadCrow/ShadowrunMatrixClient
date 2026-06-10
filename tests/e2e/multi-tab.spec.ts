import { test, expect } from '@playwright/test'
import { USERS, HOMESERVER_URL } from './config'
import { login } from './helpers/matrix-api'

/**
 * Multi-tab detection: when the same user opens the app in two pages that
 * share a browser context (and therefore the same BroadcastChannel), the
 * second page must show the TabBlockedScreen.
 *
 * This test requires two pages within the *same* browser context —
 * that's what makes them share localStorage and BroadcastChannel.
 * Playwright's default is one context per test; here we use the context
 * fixture directly to create the second page inside it.
 */
test('second tab in same context is blocked', async ({ context }) => {
  // Authenticate once over the API and inject auth into the context storage
  // state so both pages start as the same user.
  const session = await login(USERS.runner.username, USERS.runner.password)
  const persisted = JSON.stringify({
    state: {
      accessToken: session.accessToken,
      userId: session.userId,
      deviceId: session.deviceId,
      homeserverUrl: HOMESERVER_URL,
      isAuthenticated: true,
    },
    version: 0,
  })

  // Open the first page and inject auth.
  const page1 = await context.newPage()
  await page1.addInitScript(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    ['shadowrun-auth-storage', persisted] as const
  )
  await page1.goto('/')
  await page1
    .getByRole('button', { name: '[DISCONNECT]' })
    .waitFor({ state: 'visible', timeout: 30_000 })

  // Open a second page in the same context — same localStorage, same BroadcastChannel.
  // When page 2 loads it broadcasts TAB_ACTIVE; page 1 receives it and becomes the
  // "duplicate" (the app blocks whichever tab receives the other's announcement first).
  const page2 = await context.newPage()
  await page2.addInitScript(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    ['shadowrun-auth-storage', persisted] as const
  )
  await page2.goto('/')

  // Page 1 receives page 2's TAB_ACTIVE broadcast and shows the blocked screen.
  await expect(page1.getByText('SESSION ACTIVE IN ANOTHER TAB')).toBeVisible({
    timeout: 15_000,
  })
})

import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright config for the ShadowNet Matrix client.
 *
 * Tests run against a real local Synapse stack (Synapse + CouchDB + sheet-service)
 * brought up by ./dev-server.sh. The matrix-js-sdk /sync protocol is impractical to
 * mock faithfully, so we exercise the genuine backend with deterministic seeded data.
 *
 * The dev server is started in `--mode e2e`, which loads .env.e2e and points
 * VITE_HOMESERVER_URL at http://localhost:8008.
 */
export default defineConfig({
  testDir: './tests/e2e',
  // global-setup ensures the Synapse stack is up and seeds users/rooms.
  globalSetup: './tests/e2e/global-setup.ts',

  // Each test gets its own browser context (separate localStorage + BroadcastChannel),
  // which keeps the app's multi-tab detection from falsely blocking parallel tests.
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  timeout: 60_000,
  // Local Synapse has tight login rate limits; cap at 2 workers to avoid 429s.
  workers: process.env.CI ? 1 : 2,

  reporter: process.env.CI
    ? [['html', { open: 'never' }], ['list']]
    : [['html', { open: 'never' }], ['list']],

  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Firefox/WebKit can be enabled once the suite is broader.
  ],

  // Serve the SPA in e2e mode. Reuses an already-running dev server locally.
  webServer: {
    command: 'npm run dev:e2e',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})

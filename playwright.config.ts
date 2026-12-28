import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 5'], viewport: { width: 360, height: 800 } },
    },
  ],
  webServer: {
    // Build once for all projects; never reuse a server with a stale build.
    command: [
      'pnpm build',
      'node --import ./e2e/fixtures/match-database.mts node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100',
    ].join(' && '),
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
    // Keep the component showcase available; time tests use a different browser zone.
    env: {
      DATABASE_URL: '',
      VERCEL_ENV: 'preview',
      TZ: 'UTC',
      UDALOV_E2E_ROUTES: '1',
    },
  },
});

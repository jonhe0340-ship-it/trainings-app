import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const iphone = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } };

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    {
      // Safari-Engine im iPhone-Format. Service Worker aus, damit jeder Test frisch startet.
      name: 'iphone-webkit',
      use: { ...iphone, browserName: 'webkit', serviceWorkers: 'block' },
      testIgnore: /offline\.spec/,
    },
    {
      // Offline-Test braucht den Service Worker; den kann Playwright nur in Chromium zuverlässig prüfen.
      name: 'offline-chromium',
      use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      testMatch: /offline\.spec/,
    },
  ],
});

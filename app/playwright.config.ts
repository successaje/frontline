import { defineConfig } from '@playwright/test'

// Needs the local fork running (`npm run demo` at the repo root). CHROME_PATH may point at any Chromium.
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5180',
    trace: 'retain-on-failure',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: { command: 'npx vite --port 5180', url: 'http://localhost:5180', reuseExistingServer: true, timeout: 60_000 },
})

import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end smoke tests against the real API and a seeded database.
 * The web app is the production build (vite build + preview): tests check what ships, including
 * layout-shift and font loading, which differ in the dev server. The API runs from source.
 * Prerequisite: `npm run db:migrate -w backend && npm run db:seed -w backend`.
 */
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:4173';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false, // tests share one seeded database
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    // WebKit is the closest automated stand-in for Safari; real iOS Safari still needs a manual pass.
    { name: 'webkit-mobile', use: { ...devices['iPhone 13'] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        { command: 'npm run dev:backend', cwd: '..', url: 'http://localhost:4000/api/health', reuseExistingServer: !process.env.CI, timeout: 120_000 },
        { command: 'npm run build -w frontend && npm run preview -w frontend -- --port 4173 --strictPort', cwd: '..', url: BASE_URL, reuseExistingServer: !process.env.CI, timeout: 240_000 },
      ],
});

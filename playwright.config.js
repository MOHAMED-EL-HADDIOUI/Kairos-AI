import { defineConfig } from '@playwright/test';

/**
 * Playwright Configuration for Kairos AI E2E Tests
 * Tests run against the Electron application
 */
export default defineConfig({
  testDir: './tests/e2e',

  // Only `.spec.js` files are Playwright tests. Playwright's default testMatch
  // also picks up `*.test.js`, which would drag in tests/e2e/workflows.test.js —
  // a Vitest suite that happens to live in this directory and imports `vitest`,
  // so Playwright cannot run it.
  testMatch: '**/*.spec.js',

  // Test timeout
  timeout: 60000,

  // Expect timeout for assertions
  expect: {
    timeout: 10000,
  },

  // Run tests in parallel
  fullyParallel: true,

  // Fail fast on CI
  forbidOnly: !!process.env.CI,

  // Retry on CI
  retries: process.env.CI ? 2 : 0,

  // Reporter
  reporter: [
    ['html', { outputFolder: 'playwright-report' }],
    ['list'],
  ],

  // Shared test configuration
  use: {
    // Screenshot on failure
    screenshot: 'only-on-failure',

    // Video on retry
    video: 'retain-on-failure',

    // Trace on retry
    trace: 'retain-on-failure',
  },

  // Test projects for different scenarios
  projects: [
    {
      name: 'electron',
      use: {
        // Electron-specific configuration
        viewport: { width: 1440, height: 920 },
      },
    },
  ],
});

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      // Playwright e2e specs — run via `npx playwright test`, not Vitest.
      // Note: tests/e2e/workflows.test.js intentionally stays (it is a Vitest file).
      '**/*.spec.js',
    ],
  },
});

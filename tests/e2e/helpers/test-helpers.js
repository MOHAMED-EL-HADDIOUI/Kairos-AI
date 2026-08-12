/**
 * Kairos AI - E2E Test Helpers
 * Utilities for Electron app testing with Playwright
 */

import { _electron as electron } from 'playwright';
import path from 'path';
import fs from 'fs';
import os from 'os';

// Resolved from the working directory rather than from `import.meta.url`.
// package.json declares no `"type": "module"`, so Playwright transpiles these
// files to CommonJS, where `import.meta` is a syntax error — it made all three
// specs fail to load at all. Both Playwright and Vitest are launched from the
// repository root, so cwd is the stable reference that works under either.
const REPO_ROOT = process.cwd();

/**
 * Launch the Electron application against a throwaway profile directory.
 *
 * Every launch gets its own userData directory via KAIROS_USER_DATA, so these
 * tests never touch the installed app's kairos.db. Without it, creating a
 * profile or a job application here would write into the real user's data.
 */
export async function launchElectronApp() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kairos-e2e-'));

  const app = await electron.launch({
    args: [path.join(REPO_ROOT, 'src', 'main', 'main.js')],
    env: {
      ...process.env,
      NODE_ENV: 'test',
      KAIROS_USER_DATA: userDataDir,
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true',
    },
  });

  const window = await firstAppWindow(app);
  await window.waitForLoadState('domcontentloaded');

  // Remember the directory so close() can clean it up.
  app.__kairosUserDataDir = userDataDir;

  return { app, window };
}

/**
 * Resolve the application window, skipping any DevTools window.
 *
 * `app.firstWindow()` returns whichever window Playwright saw first, and when
 * DevTools is open that is sometimes the inspector (`devtools://…`) rather than
 * the app. Tests then waited on selectors in a window that would never contain
 * them. The app no longer opens DevTools under NODE_ENV=test, but filtering
 * here keeps the harness correct if it is ever re-enabled.
 */
async function firstAppWindow(app, timeout = 30000) {
  const deadline = Date.now() + timeout;

  // Ensure at least one window exists before inspecting the list.
  await app.firstWindow();

  while (Date.now() < deadline) {
    for (const win of app.windows()) {
      if (!win.url().startsWith('devtools://')) return win;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  throw new Error('No application window appeared (only DevTools windows were found)');
}

/**
 * Close the Electron application and remove its throwaway profile directory.
 */
export async function closeElectronApp(app) {
  const dir = app.__kairosUserDataDir;
  await app.close();

  if (dir) {
    // Best-effort: on Windows the SQLite handle can linger a moment after the
    // process exits, and a failed cleanup of a temp dir must not fail a test.
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      /* leave it to the OS temp sweeper */
    }
  }
}

/**
 * Sign in to the application.
 *
 * schema.sql seeds one passwordless `default` profile, so a fresh profile
 * directory opens on the profile-select screen with exactly one card. Clicking
 * a passwordless card logs straight in; the view then reloads the window, so
 * the wait is for the auth screen to go away rather than for any one element.
 */
export async function login(window) {
  // Generous: each test boots a fresh Electron process that also has to create
  // and migrate a brand-new SQLite database before the view renders.
  await window.waitForSelector('.auth-view', { timeout: 45000, state: 'visible' });

  const card = window.locator('.profile-card').first();
  if (await card.isVisible()) {
    await card.click();
  } else {
    // No seeded profile: fall through to the create-profile form.
    await window.locator('#btnCreateProfile').click();
    await window.locator('#username').fill('e2euser');
    await window.locator('#createProfileForm button[type="submit"]').click();
  }

  await window.waitForSelector('.auth-view', { timeout: 20000, state: 'detached' });

  // First run on a fresh profile shows the onboarding wizard, which keeps the
  // sidebar hidden until it is dismissed. Skip it if it appears.
  const onboarding = window.locator('.onboarding');
  try {
    await onboarding.waitFor({ state: 'visible', timeout: 5000 });
    await window.locator('#ob-skip').click();
  } catch {
    // No onboarding on this run — the workspace is already visible.
  }

  await window.waitForSelector('#sidebar-nav', { timeout: 15000, state: 'visible' });
  await waitForAppReady(window);
}

/**
 * Wait until app.js has booted and bound the sidebar.
 *
 * #sidebar-nav is static markup in index.html — it is in the DOM long before
 * the bottom-of-body scripts run, so its presence proves nothing. app.js ends
 * its boot by calling switchTab(), which is what puts `.active` on a nav item;
 * waiting for that is what actually proves the click handlers exist. Without
 * it a tab click is a silent no-op with no retry, which is what made these
 * specs intermittently render nothing.
 */
export async function waitForAppReady(window, timeout = 30000) {
  await window.waitForFunction(
    () => !!document.querySelector('.sidebar-nav-item.active'),
    null,
    { timeout }
  );
}

/**
 * Navigate to a specific tab/view and confirm the switch actually took.
 */
export async function navigateTo(window, tabName) {
  await waitForAppReady(window);

  const tabButton = window.locator(`.sidebar-nav-item[data-tab="${tabName}"]`);

  // Retry once: a click that races the very end of boot can still be dropped.
  for (let attempt = 0; attempt < 2; attempt++) {
    await tabButton.click();
    try {
      await window.waitForFunction(
        (name) =>
          document.querySelector(`.sidebar-nav-item[data-tab="${name}"]`)?.classList.contains(
            'active'
          ),
        tabName,
        { timeout: 10000 }
      );
      return;
    } catch (e) {
      if (attempt === 1) throw e;
    }
  }
}

/**
 * Wait for API response
 */
export async function waitForAPIResponse(window, urlPattern, timeout = 30000) {
  return await window.waitForResponse(
    (response) => response.url().includes(urlPattern),
    { timeout }
  );
}

/**
 * Get text content from selector
 */
export async function getTextContent(window, selector) {
  const element = window.locator(selector);
  return await element.textContent();
}

/**
 * Check if element is visible
 */
export async function isVisible(window, selector) {
  return await window.locator(selector).isVisible();
}

/**
 * Take screenshot with name
 */
export async function takeScreenshot(window, name) {
  await window.screenshot({ path: `tests/e2e/screenshots/${name}.png` });
}

/**
 * Wait for element to appear
 */
export async function waitForElement(window, selector, timeout = 10000) {
  await window.waitForSelector(selector, { timeout, state: 'visible' });
}

/**
 * Fill form field
 */
export async function fillField(window, selector, value) {
  await window.locator(selector).fill(value);
}

/**
 * Click element
 */
export async function clickElement(window, selector) {
  await window.locator(selector).click();
}

/**
 * Get database state via IPC (for assertions)
 */
export async function getDBState(window, query) {
  return await window.evaluate(async (q) => {
    const result = await window.cvgenie.dbQuery(q);
    return result;
  }, query);
}

/**
 * Clear application state
 */
export async function clearAppState(window) {
  await window.evaluate(() => {
    if (window.Store) {
      window.Store.clear();
    }
  });
}

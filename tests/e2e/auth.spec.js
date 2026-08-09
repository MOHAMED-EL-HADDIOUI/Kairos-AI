/**
 * E2E: authentication flow.
 *
 * Rewritten against the UI that actually exists. The previous version of this
 * file targeted `#auth-container`, `#username-input` and `#btn-login` — none of
 * which are in the codebase — and asserted on `Store.getCurrentUser()`, which
 * is not a method Store defines. It could never have passed; it failed at the
 * first selector on every run.
 *
 * The real auth view (src/renderer/components/auth-view.js) renders one of
 * three modes inside `.auth-view`: profile select (`.profile-card`), create
 * profile (`#createProfileForm`), and password login (`#loginForm`).
 */

import { test, expect } from '@playwright/test';
import { launchElectronApp, closeElectronApp, login } from './helpers/test-helpers.js';

test.describe('Authentication Flow', () => {
  let app, window;

  test.beforeEach(async () => {
    const launched = await launchElectronApp();
    app = launched.app;
    window = launched.window;
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
  });

  test('shows the profile-select screen on first launch', async () => {
    await expect(window.locator('.auth-view')).toBeVisible({ timeout: 45000 });

    // schema.sql seeds a single passwordless `default` profile, so a fresh
    // profile directory lands on profile select rather than create.
    await expect(window.locator('.profile-select')).toBeVisible();
    await expect(window.locator('.profile-card')).toHaveCount(1);
    await expect(window.locator('#btnCreateProfile')).toBeVisible();

    // The main application must not be reachable behind the auth screen.
    const authenticated = await window.evaluate(() => window.cvgenie.auth.getCurrentUser());
    expect(authenticated).toBeNull();
  });

  test('logs in by selecting a passwordless profile', async () => {
    await login(window);

    await expect(window.locator('.auth-view')).toHaveCount(0);
    await expect(window.locator('#sidebar-nav')).toBeVisible();

    const user = await window.evaluate(() => window.cvgenie.auth.getCurrentUser());
    expect(user).not.toBeNull();
    expect(user.username).toBe('default');

    // The renderer store must agree with the main-process session.
    const storeUserId = await window.evaluate(() => window.Store.getCurrentUserId());
    expect(storeUserId).toBe(user.id);
  });

  test('keeps the session across view navigation', async () => {
    await login(window);
    const before = await window.evaluate(() => window.cvgenie.auth.getCurrentUser());

    for (const tab of ['chat', 'job-tracker', 'settings']) {
      await window.locator(`[data-tab="${tab}"]`).click();
      await window.waitForTimeout(400);
    }

    const after = await window.evaluate(() => window.cvgenie.auth.getCurrentUser());
    expect(after).not.toBeNull();
    expect(after.id).toBe(before.id);
  });

  test('creates a new profile and signs in as it', async () => {
    await expect(window.locator('.auth-view')).toBeVisible({ timeout: 45000 });

    await window.locator('#btnCreateProfile').click();
    await expect(window.locator('#createProfileForm')).toBeVisible();

    await window.locator('#username').fill('e2ecreated');
    await window.locator('#createProfileForm button[type="submit"]').click();

    // Creating a profile auto-logs in and reloads the window.
    await expect(window.locator('.auth-view')).toHaveCount(0, { timeout: 20000 });

    const user = await window.evaluate(() => window.cvgenie.auth.getCurrentUser());
    expect(user.username).toBe('e2ecreated');
  });

  test('rejects a username shorter than the minimum', async () => {
    await expect(window.locator('.auth-view')).toBeVisible({ timeout: 45000 });
    await window.locator('#btnCreateProfile').click();

    await window.locator('#username').fill('ab'); // minlength is 3
    await window.locator('#createProfileForm button[type="submit"]').click();
    await window.waitForTimeout(500);

    // Constraint validation blocks submission, so the form stays put and no
    // session is established.
    await expect(window.locator('#createProfileForm')).toBeVisible();
    const user = await window.evaluate(() => window.cvgenie.auth.getCurrentUser());
    expect(user).toBeNull();
  });

  test('logs out and returns to the auth screen', async () => {
    await login(window);

    await window.locator('[data-tab="settings"]').click();

    // Settings opens on the API Key Vault section; logout lives under Account.
    await window.locator('.settings-nav-btn[data-section="account"]').click();
    await expect(window.locator('#btn-logout')).toBeVisible({ timeout: 45000 });

    // The handler gates on a native confirm() before logging out.
    window.once('dialog', (dialog) => dialog.accept());
    await window.locator('#btn-logout').click();

    await expect(window.locator('.auth-view')).toBeVisible({ timeout: 20000 });
    const user = await window.evaluate(() => window.cvgenie.auth.getCurrentUser());
    expect(user).toBeNull();
  });
});

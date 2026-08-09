/**
 * E2E: Job tracker.
 *
 * Rewritten against the selectors job-tracker-view.js actually renders. Ten of
 * the twelve selectors the previous version used never existed in the view
 * (`#job-form-modal`, `#job-company-input`, `#btn-save-job`, `.job-card`,
 * `.job-tracker-pipeline`, `.btn-move-stage`, `#btn-confirm-delete`,
 * `#job-search-input`, `#job-role-input`, `#job-location-input`), so the suite
 * could only ever fail at its first action.
 *
 * The real DOM: `#btn-add-job` opens the `#job-modal` overlay, fields are
 * `#job-company` / `#job-role` / `#job-location` / `#job-tags`, stage is a
 * radio-card grid (`.stage-picker-card`), the form submits via `#btn-modal-save`,
 * and cards render as `.kanban-card` inside `#kanban-board`.
 */

import { test, expect } from '@playwright/test';
import { launchElectronApp, closeElectronApp, login, navigateTo } from './helpers/test-helpers.js';

const CARD = '#kanban-board .kanban-card';

async function openTracker(window) {
  await navigateTo(window, 'job-tracker');
  await expect(window.locator('#btn-add-job')).toBeVisible({ timeout: 30000 });
}

/** Fill and submit the add/edit modal. */
async function addJob(window, { company, role, location = 'Berlin', tags = '', stage } = {}) {
  await window.locator('#btn-add-job').click();
  await expect(window.locator('#job-modal')).toBeVisible({ timeout: 15000 });

  await window.locator('#job-company').fill(company);
  await window.locator('#job-role').fill(role);
  await window.locator('#job-location').fill(location);
  if (tags) await window.locator('#job-tags').fill(tags);
  if (stage) await window.locator(`.stage-picker-card[data-stage="${stage}"]`).click();

  await window.locator('#btn-modal-save').click();
  await expect(window.locator('#job-modal')).toBeHidden({ timeout: 15000 });
}

/** Read the persisted pipeline straight out of the store. */
function storedJobs(window) {
  return window.evaluate(() =>
    (window.Store._state.jobApplications || []).map((j) => ({
      company: j.company,
      role: j.role,
      stage: j.stage,
    }))
  );
}

test.describe('Job Tracker', () => {
  let app, window;

  test.beforeEach(async () => {
    const launched = await launchElectronApp();
    app = launched.app;
    window = launched.window;
    await login(window);
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
  });

  test('renders the kanban board', async () => {
    await openTracker(window);

    await expect(window.locator('#kanban-board')).toBeVisible();
    await expect(window.locator('#tracker-stats')).toBeVisible();
    // The modal starts closed. This is the regression guard for the [hidden]
    // rule in main.css: without it the overlay is display:flex from first
    // render and silently eats every click on the page behind it.
    await expect(window.locator('#job-modal')).toBeHidden();
  });

  test('opens and cancels the add-application modal without creating anything', async () => {
    await openTracker(window);
    const before = (await storedJobs(window)).length;

    await window.locator('#btn-add-job').click();
    await expect(window.locator('#job-modal')).toBeVisible({ timeout: 15000 });
    await window.locator('#btn-modal-cancel').click();
    await expect(window.locator('#job-modal')).toBeHidden({ timeout: 15000 });

    expect((await storedJobs(window)).length).toBe(before);
  });

  test('creates an application and persists it', async () => {
    await openTracker(window);
    const before = (await storedJobs(window)).length;

    await addJob(window, {
      company: 'E2E Instruments',
      role: 'Staff Engineer',
      tags: 'remote, backend',
      stage: 'interview',
    });

    const after = await storedJobs(window);
    expect(after.length).toBe(before + 1);
    expect(after).toContainEqual({
      company: 'E2E Instruments',
      role: 'Staff Engineer',
      stage: 'interview',
    });

    await expect(window.locator(CARD).filter({ hasText: 'E2E Instruments' })).toHaveCount(1);
  });

  test('rejects an application with no company or role', async () => {
    await openTracker(window);
    const before = (await storedJobs(window)).length;

    await window.locator('#btn-add-job').click();
    await expect(window.locator('#job-modal')).toBeVisible({ timeout: 15000 });

    // _saveJob marks the blank fields aria-invalid, shows an inline error
    // under each, focuses the first, and returns without writing.
    window.once('dialog', (dialog) => dialog.accept());
    await window.locator('#job-company').fill('');
    await window.locator('#job-role').fill('');
    await window.locator('#btn-modal-save').click();
    await window.waitForTimeout(500);

    // Modal stays open and nothing was written.
    await expect(window.locator('#job-modal')).toBeVisible();
    expect((await storedJobs(window)).length).toBe(before);

    // The failure is reported at the fields, not in a dialog the user has to
    // dismiss before they can see which field was wrong.
    await expect(window.locator('#job-company')).toHaveAttribute('aria-invalid', 'true');
    await expect(window.locator('#job-company-error')).toBeVisible();
    await expect(window.locator('#job-role')).toHaveAttribute('aria-invalid', 'true');
  });

  test('filters the board with the search box', async () => {
    await openTracker(window);
    await addJob(window, { company: 'Findable Corp', role: 'SRE' });
    await addJob(window, { company: 'Hidden Ltd', role: 'Analyst' });

    await window.locator('#job-search').fill('Findable');
    await window.waitForTimeout(500);

    // The filter hides non-matches with `style.display = 'none'` rather than
    // detaching them, so assert on visibility — toHaveCount() counts DOM nodes
    // and would report the hidden card as still present.
    await expect(window.locator(CARD).filter({ hasText: 'Findable Corp' })).toBeVisible();
    await expect(window.locator(CARD).filter({ hasText: 'Hidden Ltd' })).toBeHidden();

    await window.locator('#job-search').fill('');
    await window.waitForTimeout(500);
    await expect(window.locator(CARD).filter({ hasText: 'Hidden Ltd' })).toBeVisible();
  });

  test('deletes an application', async () => {
    await openTracker(window);
    await addJob(window, { company: 'Doomed GmbH', role: 'Contractor' });

    const card = window.locator(CARD).filter({ hasText: 'Doomed GmbH' });
    await expect(card).toHaveCount(1);

    // Delete is immediate and offers an Undo toast rather than gating on a
    // native confirm(). The dialog handler is kept as a safety net: if a
    // confirm() is ever reintroduced, Playwright's default is to dismiss it,
    // which would silently turn this into a no-op test instead of a failure.
    window.once('dialog', (dialog) => dialog.accept());
    await card.locator('.btn-delete-job').click();

    await expect(card).toHaveCount(0, { timeout: 15000 });
    const remaining = await storedJobs(window);
    expect(remaining.some((j) => j.company === 'Doomed GmbH')).toBe(false);
  });
});

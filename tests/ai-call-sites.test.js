/**
 * Guards the invariant that no AI call site reaches the provider unscreened.
 *
 * Prompt-injection screening runs renderer-side, so it is enforced by
 * convention rather than by a chokepoint the main process controls: a view that
 * calls NIMClient.streamChat directly and forgets the guard silently loses the
 * protection, and nothing else in the suite would notice. Two views did exactly
 * that before these tests existed.
 *
 * These are deliberately static checks over the source text. The views are
 * DOM-heavy and neither jsdom nor happy-dom is installed, so executing them is
 * not an option here; the structural property is what matters and it is what a
 * future regression would break.
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const VIEWS_DIR = path.join(process.cwd(), 'src/renderer/components/views');
const WRAPPER = 'src/renderer/lib/nim-client-wrapper.js';

/** Every view file, as { name, source }. */
function readViews() {
  return fs
    .readdirSync(VIEWS_DIR)
    .filter((f) => f.endsWith('.js'))
    .map((name) => ({
      name,
      source: fs.readFileSync(path.join(VIEWS_DIR, name), 'utf-8'),
    }));
}

describe('AI call sites are screened for prompt injection', () => {
  const views = readViews();

  it('finds the call sites it is supposed to be guarding', () => {
    // A canary: if the app is refactored so that no view streams directly any
    // more, these tests would vacuously pass and should be revisited.
    const streaming = views.filter((v) => v.source.includes('streamChat('));
    expect(streaming.length).toBeGreaterThan(0);
  });

  it('runs the prompt guard in every view that calls NIMClient directly', () => {
    const direct = views.filter((v) => /\bNIMClient\.streamChat\s*\(/.test(v.source));

    // Known-direct callers today: agents-view and cover-letter-view. Any view
    // that joins them must bring the guard with it.
    expect(direct.length).toBeGreaterThan(0);

    for (const view of direct) {
      expect(
        view.source.includes('PromptGuardClient.validateInput'),
        `${view.name} calls NIMClient.streamChat directly but never calls ` +
          'PromptGuardClient.validateInput. Either route it through ' +
          'NIMClientWrapper.streamChat or run the guard inline before any spend.'
      ).toBe(true);
    }
  });

  it('screens before spending, not after', () => {
    const direct = views.filter((v) => /\bNIMClient\.streamChat\s*\(/.test(v.source));

    for (const view of direct) {
      const guardAt = view.source.indexOf('PromptGuardClient.validateInput');
      const rateLimitAt = view.source.indexOf('rateLimit.check');
      const streamAt = view.source.search(/\bNIMClient\.streamChat\s*\(/);

      expect(guardAt).toBeGreaterThan(-1);
      // A guard that runs after the request has been billed or issued is not a
      // guard. It must precede both the rate-limit spend and the stream itself.
      expect(
        guardAt,
        `${view.name}: prompt guard must run before the rate-limit is consumed`
      ).toBeLessThan(rateLimitAt);
      expect(
        guardAt,
        `${view.name}: prompt guard must run before the request is streamed`
      ).toBeLessThan(streamAt);
    }
  });

  it('blocks rather than merely warning when the guard rejects input', () => {
    const direct = views.filter((v) => /\bNIMClient\.streamChat\s*\(/.test(v.source));

    for (const view of direct) {
      // The guard's decision has to be acted on. Reading `.blocked` and then
      // falling through would defeat the whole check.
      expect(
        /validation\.blocked/.test(view.source),
        `${view.name} must branch on validation.blocked`
      ).toBe(true);
      expect(
        /if\s*\(\s*validation\.blocked\s*\)\s*\{[\s\S]{0,300}?\breturn\b/.test(view.source),
        `${view.name} must return early when validation.blocked is true`
      ).toBe(true);
    }
  });
});

describe('NIMClientWrapper keeps its guard pipeline ordered', () => {
  const source = fs.readFileSync(path.join(process.cwd(), WRAPPER), 'utf-8');
  const stream = source.slice(source.indexOf('async streamChat('));

  it('screens input before consuming rate limit or streaming', () => {
    const guardAt = stream.indexOf('PromptGuardClient.validateInput');
    const rateLimitAt = stream.indexOf('rateLimit.record');
    const streamAt = stream.indexOf('NIMClient.streamChat');

    expect(guardAt).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(rateLimitAt);
    expect(guardAt).toBeLessThan(streamAt);
  });

  it('records actual cost after streaming completes', () => {
    const streamAt = stream.indexOf('NIMClient.streamChat');
    const recordAt = stream.indexOf('cost.record');

    // Cost must be booked from what the API actually reported, which is only
    // known once the stream has finished.
    expect(recordAt).toBeGreaterThan(streamAt);
  });
});

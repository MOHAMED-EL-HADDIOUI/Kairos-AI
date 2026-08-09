/**
 * E2E: Chat view.
 *
 * Rewritten against the selectors the view actually renders. The previous
 * version asserted on `.message.user` / `.message`, which chat-view.js has
 * never emitted — the real bubbles are `.chat-bubble-wrap.user-msg` and
 * `.assistant-msg` (chat-view.js:173).
 *
 * These run without API credentials on purpose: _handleSend appends the user
 * bubble and persists it *before* any network call, and falls back to a canned
 * reply when settings.apiKey is absent (chat-view.js:396). So the send path,
 * persistence and history are all observable offline. What is deliberately not
 * covered here is real model output — that needs a live NVIDIA NIM key and
 * belongs in a manual/staged run, not in the default suite.
 */

import { test, expect } from '@playwright/test';
import { launchElectronApp, closeElectronApp, login, navigateTo } from './helpers/test-helpers.js';

const USER_BUBBLE = '.chat-bubble-wrap.user-msg';
const ANY_BUBBLE = '.chat-bubble-wrap';

/** Open chat and guarantee an active thread — _handleSend no-ops without one. */
async function openChatWithThread(window) {
  await navigateTo(window, 'chat');
  await expect(window.locator('#btn-new-chat')).toBeVisible({ timeout: 30000 });
  await window.locator('#btn-new-chat').click();
  await expect(window.locator('#chat-input-field')).toBeVisible({ timeout: 15000 });
}

async function send(window, text) {
  await window.locator('#chat-input-field').fill(text);
  await window.locator('#btn-send-chat').click();
}

test.describe('Chat Flow', () => {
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

  test('renders the chat interface', async () => {
    await navigateTo(window, 'chat');

    await expect(window.locator('#chat-input-field')).toBeVisible({ timeout: 30000 });
    await expect(window.locator('#btn-send-chat')).toBeVisible();
    await expect(window.locator('#chat-messages-body')).toBeVisible();
  });

  test('sends a message and shows it as a user bubble', async () => {
    await openChatWithThread(window);
    await send(window, 'Hello, this is a test message');

    await expect(window.locator(USER_BUBBLE)).toHaveCount(1, { timeout: 15000 });
    await expect(window.locator(USER_BUBBLE).last()).toContainText(
      'Hello, this is a test message'
    );
    // The input is cleared synchronously by _handleSend.
    await expect(window.locator('#chat-input-field')).toHaveValue('');
  });

  test('keeps conversation history across several messages', async () => {
    await openChatWithThread(window);

    await send(window, 'First message');
    // Wait for the reply, not just the user bubble: _handleSend refuses to
    // start a second exchange while _isStreaming is true, so sending too early
    // would be silently dropped.
    await expect(window.locator(ANY_BUBBLE)).toHaveCount(3, { timeout: 20000 });

    await send(window, 'Second message');
    await expect(window.locator(USER_BUBBLE)).toHaveCount(2, { timeout: 15000 });

    // And it is persisted, not just painted.
    const stored = await window.evaluate(() => {
      const id = window.KairosChatView?.activeChatId;
      const chat = (window.Store._state.chatConversations || []).find((c) => c.id === id);
      return (chat?.messages || []).filter((m) => m.role === 'user').map((m) => m.content);
    });
    expect(stored).toEqual(['First message', 'Second message']);
  });

  test('clears the history of the active thread', async () => {
    await openChatWithThread(window);
    await send(window, 'Test message');
    await expect(window.locator(USER_BUBBLE)).toHaveCount(1, { timeout: 15000 });

    // Deliberately mid-stream: the reply is still in flight here, which is the
    // case that used to leave the DOM showing messages the store had dropped.
    await window.locator('#btn-clear-chat').click();

    await expect(window.locator(ANY_BUBBLE)).toHaveCount(0, { timeout: 15000 });

    // And it stays empty once the abandoned reply would have landed.
    await window.waitForTimeout(2500);
    await expect(window.locator(ANY_BUBBLE)).toHaveCount(0);
    const stored = await window.evaluate(() => {
      const id = window.KairosChatView?.activeChatId;
      const chat = (window.Store._state.chatConversations || []).find((c) => c.id === id);
      return chat?.messages || [];
    });
    expect(stored).toEqual([]);
  });

  test('ignores a send with an empty input', async () => {
    await openChatWithThread(window);

    await window.locator('#chat-input-field').fill('');
    await window.locator('#btn-send-chat').click();
    await window.waitForTimeout(500);

    // A fresh thread is seeded with one assistant greeting (store.js
    // addChatConversation), so "nothing happened" means no *user* bubble.
    await expect(window.locator(USER_BUBBLE)).toHaveCount(0);
    await expect(window.locator(ANY_BUBBLE)).toHaveCount(1);
  });

  test('starts a new thread without inheriting the previous transcript', async () => {
    await openChatWithThread(window);
    await send(window, 'Message in the first thread');
    // Wait for the reply so the new-thread click does not race an in-flight
    // exchange — that is covered separately below.
    await expect(window.locator(ANY_BUBBLE)).toHaveCount(3, { timeout: 20000 });

    await window.locator('#btn-new-chat').click();

    // Only the new thread's own greeting.
    await expect(window.locator(USER_BUBBLE)).toHaveCount(0, { timeout: 15000 });
    await expect(window.locator(ANY_BUBBLE)).toHaveCount(1);
    // The earlier thread still exists — a new thread is not a reset.
    const threads = await window.locator('.chat-thread-item').count();
    expect(threads).toBeGreaterThanOrEqual(2);
  });

  test('files a reply against the thread it was asked in, not the open one', async () => {
    // Regression guard. _handleSend used to re-read this.activeChatId *after*
    // awaiting the model, so switching threads mid-reply filed the answer under
    // the newly-opened conversation — in the database as well as on screen.
    await openChatWithThread(window);
    await send(window, 'Question asked in thread one');
    await expect(window.locator(USER_BUBBLE)).toHaveCount(1, { timeout: 15000 });

    const firstThreadId = await window.evaluate(() => window.KairosChatView.activeChatId);

    // Switch away while the reply is still in flight.
    await window.locator('#btn-new-chat').click();
    await window.waitForTimeout(3000);

    const byThread = await window.evaluate(() => {
      const conversations = window.Store._state.chatConversations || [];
      return conversations.map((c) => ({
        id: c.id,
        roles: (c.messages || []).map((m) => m.role),
      }));
    });

    const first = byThread.find((c) => c.id === firstThreadId);
    const second = byThread.find((c) => c.id !== firstThreadId);

    // Thread one: greeting, question, answer.
    expect(first.roles).toEqual(['assistant', 'user', 'assistant']);
    // Thread two: its greeting only.
    expect(second.roles).toEqual(['assistant']);
    // And nothing leaked into the visible (second) transcript.
    await expect(window.locator(ANY_BUBBLE)).toHaveCount(1);
  });
});

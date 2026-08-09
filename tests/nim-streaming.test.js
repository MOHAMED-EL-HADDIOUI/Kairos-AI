/**
 * Tests for NIMClient.streamChat and the guarded NIMClientWrapper.streamChat.
 *
 * Regression: four views (agent chat, cover letter, document studio, portfolio)
 * called `NIMClient.streamChat(...)`, which did not exist — every one of those
 * features threw `TypeError: NIMClient.streamChat is not a function` at runtime.
 * Two of them also performed no cost tracking at all.
 *
 * Both source files are browser globals with no module exports, so they are
 * evaluated the same way `nim-client.test.js` loads NIMClient.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadNIMClient() {
  const code = fs.readFileSync(path.join(ROOT, 'src/renderer/lib/nim-client.js'), 'utf-8');
  return new Function('window', 'fetch', code + '; return NIMClient;');
}

function loadWrapper(win) {
  const code = fs.readFileSync(path.join(ROOT, 'src/renderer/lib/nim-client-wrapper.js'), 'utf-8');
  new Function('window', 'console', code)(win, console);
  return win.NIMClientWrapper;
}

/** Build a fetch-compatible Response whose body streams the given SSE lines. */
function sseResponse(lines) {
  const encoder = new TextEncoder();
  let i = 0;
  return {
    ok: true,
    status: 200,
    body: {
      getReader: () => ({
        read: async () =>
          i >= lines.length
            ? { done: true, value: undefined }
            : { done: false, value: encoder.encode(lines[i++]) },
      }),
    },
    text: async () => '',
    json: async () => ({}),
  };
}

describe('NIMClient.streamChat', () => {
  let NIM;
  let fetchMock;
  const win = {};

  beforeEach(() => {
    fetchMock = vi.fn();
    NIM = loadNIMClient()(win, fetchMock);
    // Retries sleep with real timers; keep the suite fast.
    NIM.MAX_RETRIES = 1;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exists — the streaming views depend on it', () => {
    expect(typeof NIM.streamChat).toBe('function');
  });

  it('emits each content delta and returns the accumulated text', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"Hel"}}]}\n',
        'data: {"choices":[{"delta":{"content":"lo"}}]}\n',
        'data: [DONE]\n',
      ])
    );

    const tokens = [];
    const result = await NIM.streamChat(
      {
        model: 'meta/llama-3.1-70b-instruct',
        messages: [{ role: 'user', content: 'hi' }],
        apiKey: 'k',
      },
      (t) => tokens.push(t)
    );

    expect(tokens).toEqual(['Hel', 'lo']);
    expect(result.content).toBe('Hello');
  });

  it('reports the usage the API sends and prices it', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"x"}}]}\n',
        'data: {"usage":{"prompt_tokens":1000,"completion_tokens":2000}}\n',
        'data: [DONE]\n',
      ])
    );

    const result = await NIM.streamChat(
      {
        model: 'meta/llama-3.1-70b-instruct',
        messages: [{ role: 'user', content: 'hi' }],
        apiKey: 'k',
      },
      () => {}
    );

    expect(result.promptTokens).toBe(1000);
    expect(result.completionTokens).toBe(2000);
    expect(result.tokens).toBe(3000);
    // 1000 × $0.5/M + 2000 × $0.8/M
    expect(result.cost).toBeCloseTo(0.0005 + 0.0016, 10);
  });

  it('estimates usage when the provider sends no usage frame', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        `data: {"choices":[{"delta":{"content":"${'z'.repeat(400)}"}}]}\n`,
        'data: [DONE]\n',
      ])
    );

    const result = await NIM.streamChat(
      {
        model: 'meta/llama-3.1-70b-instruct',
        messages: [{ role: 'user', content: 'a'.repeat(80) }],
        apiKey: 'k',
      },
      () => {}
    );

    // Cost tracking must never silently record zero.
    expect(result.completionTokens).toBe(100);
    expect(result.promptTokens).toBe(20);
    expect(result.cost).toBeGreaterThan(0);
  });

  it('sends a streaming request with the caller-supplied model and temperature', async () => {
    let sent;
    fetchMock.mockImplementation(async (url, init) => {
      sent = { url, body: JSON.parse(init.body), headers: init.headers };
      return sseResponse(['data: [DONE]\n']);
    });

    await NIM.streamChat(
      {
        model: 'mistralai/mixtral-8x7b-instruct',
        messages: [{ role: 'user', content: 'hi' }],
        temperature: 0.9,
        apiKey: 'secret',
      },
      () => {}
    );

    expect(sent.url).toContain('/chat/completions');
    expect(sent.body.stream).toBe(true);
    expect(sent.body.model).toBe('mistralai/mixtral-8x7b-instruct');
    expect(sent.body.temperature).toBe(0.9);
    expect(sent.headers.Authorization).toBe('Bearer secret');
  });

  it('refuses to call the API without a key, model or messages', async () => {
    await expect(NIM.streamChat({ model: 'm', messages: [{}] }, () => {})).rejects.toThrow(
      /API key is required/
    );
    await expect(NIM.streamChat({ messages: [{}], apiKey: 'k' }, () => {})).rejects.toThrow(
      /model must be selected/
    );
    await expect(NIM.streamChat({ model: 'm', messages: [], apiKey: 'k' }, () => {})).rejects.toThrow(
      /At least one message/
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps auth and not-found failures to actionable messages', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => '{"error":{"message":"bad key"}}',
    });
    await expect(
      NIM.streamChat({ model: 'm', messages: [{ role: 'user', content: 'x' }], apiKey: 'k' }, () => {})
    ).rejects.toThrow(/Auth failed \(401\)/);

    fetchMock.mockResolvedValue({ ok: false, status: 404, text: async () => '' });
    await expect(
      NIM.streamChat(
        { model: 'ghost', messages: [{ role: 'user', content: 'x' }], apiKey: 'k' },
        () => {}
      )
    ).rejects.toThrow(/not found \(404\)/);
  });

  it('skips malformed SSE frames instead of aborting a live stream', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"ok"}}]}\n',
        'data: {not json\n',
        ': keepalive\n',
        'data: {"choices":[{"delta":{"content":"!"}}]}\n',
        'data: [DONE]\n',
      ])
    );

    const result = await NIM.streamChat(
      { model: 'm', messages: [{ role: 'user', content: 'x' }], apiKey: 'k' },
      () => {}
    );
    expect(result.content).toBe('ok!');
  });

  it('surfaces caller cancellation as a cancellation, not a timeout', async () => {
    fetchMock.mockImplementation(async (_url, init) => {
      if (init.signal?.aborted) {
        const e = new Error('aborted');
        e.name = 'AbortError';
        throw e;
      }
      return sseResponse(['data: [DONE]\n']);
    });

    const controller = new AbortController();
    controller.abort();

    await expect(
      NIM.streamChat(
        { model: 'm', messages: [{ role: 'user', content: 'x' }], apiKey: 'k' },
        () => {},
        controller.signal
      )
    ).rejects.toThrow(/cancelled/);
  });

  it('rejects a non-streaming response body rather than returning empty content', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, body: null, text: async () => '' });

    await expect(
      NIM.streamChat({ model: 'm', messages: [{ role: 'user', content: 'x' }], apiKey: 'k' }, () => {})
    ).rejects.toThrow(/non-streaming response/);
  });
});

describe('NIMClientWrapper.streamChat — guarded streaming', () => {
  let win;
  let wrapper;
  let calls;

  const OPTS = {
    model: 'meta/llama-3.1-70b-instruct',
    messages: [{ role: 'user', content: 'write me a case study' }],
    apiKey: 'k',
  };

  beforeEach(() => {
    calls = { rateCheck: [], rateRecord: [], estimate: [], budget: [], record: [], usage: [] };

    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"hello"}}]}\n',
        'data: {"usage":{"prompt_tokens":1000,"completion_tokens":500}}\n',
        'data: [DONE]\n',
      ])
    );

    win = {
      Store: {
        getCurrentUserId: () => 42,
        addUsage: (tokens, cost) => calls.usage.push({ tokens, cost }),
      },
      cvgenie: {
        rateLimit: {
          check: async (...a) => {
            calls.rateCheck.push(a);
            return { allowed: true };
          },
          record: async (...a) => {
            calls.rateRecord.push(a);
            return { success: true };
          },
        },
        cost: {
          estimate: async (...a) => {
            calls.estimate.push(a);
            return { estimatedCost: 0.01, operation: a[0] };
          },
          calculateActual: async (inputTokens, outputTokens, opts) => ({
            totalCost: 0.0013,
            inputTokens,
            outputTokens,
            totalTokens: inputTokens + outputTokens,
            ...opts,
          }),
          record: async (...a) => {
            calls.record.push(a);
            return { success: true };
          },
        },
        budget: {
          check: async (...a) => {
            calls.budget.push(a);
            return { allowed: true };
          },
          getSummary: async () => ({}),
        },
      },
    };
    win.fetchMock = fetchMock;
    win.NIMClient = loadNIMClient()(win, fetchMock);
    win.NIMClient.MAX_RETRIES = 1;
    wrapper = loadWrapper(win);
  });

  it('runs the full guard pipeline and records the actual cost', async () => {
    const result = await wrapper.streamChat('portfolioCase', OPTS, () => {});

    expect(calls.rateCheck[0]).toEqual([42, 'portfolioCase']);
    expect(calls.estimate[0][0]).toBe('portfolioCase');
    expect(calls.budget[0][0]).toBe(42);
    expect(calls.rateRecord[0]).toEqual([42, 'portfolioCase']);

    // Cost is recorded from the API's real token counts, not a char-count guess.
    const [userId, operation, , actual] = calls.record[0];
    expect(userId).toBe(42);
    expect(operation).toBe('portfolioCase');
    expect(actual.inputTokens).toBe(1000);
    expect(actual.outputTokens).toBe(500);

    expect(calls.usage[0]).toEqual({ tokens: 1500, cost: 0.0013 });
    expect(result.costInfo.actual).toBe(0.0013);
    expect(result.content).toBe('hello');
  });

  it('refuses to call the API when the budget is exhausted', async () => {
    win.cvgenie.budget.check = async () => ({
      allowed: false,
      reason: 'Daily limit reached',
      current: 5,
      limit: 5,
    });

    await expect(wrapper.streamChat('portfolioCase', OPTS, () => {})).rejects.toThrow(
      /Budget limit reached/
    );

    expect(win.fetchMock).not.toHaveBeenCalled();
    expect(calls.record).toHaveLength(0);
  });

  it('refuses to call the API when rate limited', async () => {
    win.cvgenie.rateLimit.check = async () => ({
      allowed: false,
      reason: 'Too many requests',
      retryAfter: 120,
    });

    await expect(wrapper.streamChat('documentStudio', OPTS, () => {})).rejects.toThrow(
      /Rate limit exceeded/
    );

    expect(win.fetchMock).not.toHaveBeenCalled();
    expect(calls.estimate).toHaveLength(0);
  });

  it('blocks prompt-injection attempts before spending anything', async () => {
    win.PromptGuardClient = {
      validateInput: async () => ({ blocked: true, violations: [{ type: 'injection' }] }),
      getUserMessage: async () => 'Suspicious input detected',
    };

    await expect(wrapper.streamChat('documentStudio', OPTS, () => {})).rejects.toThrow(
      /Input validation failed/
    );

    expect(calls.rateCheck).toHaveLength(0);
    expect(win.fetchMock).not.toHaveBeenCalled();
  });

  it('streams tokens through to the caller callback', async () => {
    const seen = [];
    await wrapper.streamChat('documentStudio', OPTS, (t) => seen.push(t));
    expect(seen).toEqual(['hello']);
  });
});

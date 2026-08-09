/**
 * Adapter, streaming, cost and context-window tests for AIProviderEngine.
 *
 * These cover the behaviour that the shallow provider-list tests in
 * ai-provider-engine.test.js do not: request shaping, SSE parsing, the
 * canonical usage shape, cost computation, and context truncation.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import AIProviderEngine from '../src/renderer/lib/ai-provider-engine.js';

/** Build a Response-like object whose body streams the given SSE lines. */
function sseResponse(lines, { ok = true, status = 200 } = {}) {
  const encoder = new TextEncoder();
  let i = 0;
  return {
    ok,
    status,
    body: {
      getReader: () => ({
        read: async () => {
          if (i >= lines.length) return { done: true, value: undefined };
          return { done: false, value: encoder.encode(lines[i++]) };
        },
      }),
    },
    text: async () => '',
    json: async () => ({}),
  };
}

function jsonResponse(payload, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

async function collect(iterable) {
  const out = [];
  for await (const chunk of iterable) out.push(chunk);
  return out;
}

describe('AIProviderEngine — cost calculation', () => {
  it('charges the prompt side for every cloud provider', () => {
    // Regression: several providers had their prompt price under a `promise`
    // key, so the prompt half of every bill silently evaluated to zero.
    for (const p of AIProviderEngine.getCloudProviders()) {
      expect(p.pricing.prompt, `${p.id} is missing pricing.prompt`).toBeTypeOf('number');
      expect(p.pricing.prompt, `${p.id} has a zero prompt price`).toBeGreaterThan(0);

      const promptOnly = AIProviderEngine.calculateCost(p.id, 1_000_000, 0);
      expect(promptOnly, `${p.id} bills nothing for prompt tokens`).toBeGreaterThan(0);
    }
  });

  it('computes cost from prompt and completion independently', () => {
    // openrouter: prompt 0.001, completion 0.002 per 1K tokens
    expect(AIProviderEngine.calculateCost('openrouter', 1000, 0)).toBeCloseTo(0.001, 10);
    expect(AIProviderEngine.calculateCost('openrouter', 0, 1000)).toBeCloseTo(0.002, 10);
    expect(AIProviderEngine.calculateCost('openrouter', 1000, 1000)).toBeCloseTo(0.003, 10);
  });

  it('returns zero for local providers and unknown ids', () => {
    expect(AIProviderEngine.calculateCost('ollama', 10_000, 10_000)).toBe(0);
    expect(AIProviderEngine.calculateCost('does-not-exist', 10_000, 10_000)).toBe(0);
  });

  it('derives cost from a canonical usage object', () => {
    const usage = { promptTokens: 1000, completionTokens: 1000, totalTokens: 2000 };
    expect(AIProviderEngine.calculateCostFromUsage('openrouter', usage)).toBeCloseTo(0.003, 10);
    expect(AIProviderEngine.calculateCostFromUsage('openrouter', null)).toBe(0);
  });
});

describe('AIProviderEngine — context window management', () => {
  const { truncateMessages, getContextLimit, estimateTokens, estimateMessageTokens } =
    AIProviderEngine;

  it('knows per-model context limits and falls back for unknown models', () => {
    expect(getContextLimit('gpt-4o')).toBe(128000);
    expect(getContextLimit('claude-3-7-sonnet')).toBe(200000);
    expect(getContextLimit('totally-unknown-model')).toBe(8192);
  });

  it('leaves short conversations untouched', () => {
    const messages = [
      { role: 'system', content: 'You are helpful.' },
      { role: 'user', content: 'Hi' },
    ];
    const result = truncateMessages(messages, 'gpt-4o');
    expect(result.truncated).toBe(false);
    expect(result.messages).toEqual(messages);
    expect(result.tokensUsed).toBeGreaterThan(0);
  });

  it('drops oldest turns but preserves the system prompt when over limit', () => {
    const system = { role: 'system', content: 'SYSTEM PROMPT' };
    // 'llama3.2:3b' has an 8192-token limit; 1024 is reserved for the response.
    // Each message below is ~2500 tokens, so only a couple can survive.
    const big = (tag) => ({ role: 'user', content: `${tag}:${'x'.repeat(10_000)}` });
    const messages = [system, big('oldest'), big('middle'), big('newest')];

    const result = truncateMessages(messages, 'llama3.2:3b');

    expect(result.truncated).toBe(true);
    // System prompt survives, and stays first.
    expect(result.messages[0]).toEqual(system);
    // The newest turn is always retained; the oldest is the first to go.
    const kept = result.messages.map((m) => m.content.split(':')[0]);
    expect(kept).toContain('newest');
    expect(kept).not.toContain('oldest');
    // Result genuinely fits the budget.
    expect(result.tokensUsed).toBeLessThanOrEqual(getContextLimit('llama3.2:3b') - 1024);
  });

  it('truncates the system prompt itself when it alone exceeds the budget', () => {
    const messages = [
      { role: 'system', content: 'S'.repeat(200_000) },
      { role: 'user', content: 'hello' },
    ];
    const result = truncateMessages(messages, 'llama3.2:3b');

    expect(result.truncated).toBe(true);
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].role).toBe('system');
    expect(result.messages[0].content.length).toBeLessThan(200_000);
    expect(result.tokensUsed).toBeLessThanOrEqual(getContextLimit('llama3.2:3b'));
  });

  it('clamps a single oversized turn instead of sending an empty request', () => {
    const messages = [{ role: 'user', content: 'y'.repeat(100_000) }];
    const result = truncateMessages(messages, 'llama3.2:3b');

    expect(result.truncated).toBe(true);
    // Dropping the only user turn would send an empty conversation to the API.
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].role).toBe('user');
    expect(result.messages[0].content.length).toBeGreaterThan(0);
    expect(result.messages[0].content.length).toBeLessThan(100_000);
    expect(result.tokensUsed).toBeLessThanOrEqual(getContextLimit('llama3.2:3b') - 1024);
  });

  it('honours a custom reserve', () => {
    const messages = [{ role: 'user', content: 'y'.repeat(100_000) }];
    const small = truncateMessages(messages, 'llama3.2:3b', 1024);
    const large = truncateMessages(messages, 'llama3.2:3b', 7000);
    // A larger response reserve leaves less room for the prompt.
    expect(large.tokensUsed).toBeLessThan(small.tokensUsed);
    expect(large.messages[0].content.length).toBeLessThan(small.messages[0].content.length);
  });

  it('handles empty, null and malformed input without throwing', () => {
    expect(truncateMessages(null, 'gpt-4o')).toEqual({
      messages: [],
      truncated: false,
      tokensUsed: 0,
    });
    expect(truncateMessages([], 'gpt-4o').messages).toEqual([]);
    expect(estimateTokens(null)).toBe(0);
    expect(estimateTokens(undefined)).toBe(0);
    expect(estimateMessageTokens(null)).toBe(0);
    expect(estimateMessageTokens([null, undefined])).toBe(0);
  });

  it('counts text parts of multimodal content instead of array length', () => {
    const multimodal = [
      { type: 'text', text: 'a'.repeat(400) },
      { type: 'image_url', image_url: { url: 'https://example.com/x.png' } },
    ];
    expect(estimateTokens(multimodal)).toBe(100);
    expect(estimateMessageTokens([{ role: 'user', content: multimodal }])).toBe(104);
  });
});

describe('AIProviderEngine — adapters', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.window = { cvgenie: { auth: { getApiKey: async () => 'test-key' } } };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete globalThis.window;
    vi.restoreAllMocks();
  });

  it('selects the right adapter class per provider', () => {
    expect(AIProviderEngine.createProviderAdapter('anthropic').constructor.name).toBe(
      'AnthropicAdapter'
    );
    expect(AIProviderEngine.createProviderAdapter('gemini').constructor.name).toBe('GoogleAdapter');
    expect(AIProviderEngine.createProviderAdapter('ollama').constructor.name).toBe(
      'LocalProviderAdapter'
    );
    expect(AIProviderEngine.createProviderAdapter('openai').constructor.name).toBe(
      'OpenAICompatibleAdapter'
    );
    expect(() => AIProviderEngine.createProviderAdapter('nope')).toThrow(/Unknown provider/);
  });

  it('returns canonical usage and a cost from an OpenAI-compatible generate', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({
        choices: [{ message: { content: 'hello there' } }],
        usage: { prompt_tokens: 1000, completion_tokens: 1000, total_tokens: 2000 },
        model: 'gpt-4o',
      })
    );

    const result = await AIProviderEngine.generate('openai', [{ role: 'user', content: 'hi' }]);

    expect(result.content).toBe('hello there');
    expect(result.usage).toEqual({
      promptTokens: 1000,
      completionTokens: 1000,
      totalTokens: 2000,
    });
    // openai: prompt 0.0025 + completion 0.01 per 1K
    expect(result.cost).toBeCloseTo(0.0125, 10);
    expect(result.provider).toBe('openai');
  });

  it('streams OpenAI-compatible SSE deltas and reports usage at the end', async () => {
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        'data: {"choices":[{"delta":{"content":"Hel"}}]}\n',
        'data: {"choices":[{"delta":{"content":"lo"}}]}\n',
        'data: {"usage":{"prompt_tokens":1000,"completion_tokens":1000,"total_tokens":2000}}\n',
        'data: [DONE]\n',
      ])
    );

    const chunks = await collect(
      AIProviderEngine.stream('openai', [{ role: 'user', content: 'hi' }])
    );

    expect(chunks.filter((c) => !c.done).map((c) => c.delta)).toEqual(['Hel', 'lo']);
    const final = chunks.at(-1);
    expect(final.done).toBe(true);
    expect(final.content).toBe('Hello');
    expect(final.usage).toEqual({
      promptTokens: 1000,
      completionTokens: 1000,
      totalTokens: 2000,
    });
    expect(final.cost).toBeCloseTo(0.0125, 10);
  });

  it('estimates streaming usage when the provider reports none', async () => {
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        `data: {"choices":[{"delta":{"content":"${'z'.repeat(400)}"}}]}\n`,
        'data: [DONE]\n',
      ])
    );

    const chunks = await collect(
      AIProviderEngine.stream('openai', [{ role: 'user', content: 'hi' }])
    );
    const final = chunks.at(-1);

    expect(final.done).toBe(true);
    // 400 chars ≈ 100 tokens; must not silently report zero.
    expect(final.usage.completionTokens).toBe(100);
    expect(final.usage.promptTokens).toBeGreaterThan(0);
    expect(final.cost).toBeGreaterThan(0);
  });

  it('parses local-engine streams as OpenAI SSE, not Gemini JSON', async () => {
    // Regression: LocalProviderAdapter._stream read `candidates[0].content.parts[0].text`
    // from an endpoint that returns OpenAI-shaped `data:` frames, so local
    // streaming produced no output at all.
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        'data: {"choices":[{"delta":{"content":"local "}}]}\n',
        'data: {"choices":[{"delta":{"content":"tokens"}}]}\n',
        'data: [DONE]\n',
      ])
    );

    const chunks = await collect(
      AIProviderEngine.stream('ollama', [{ role: 'user', content: 'hi' }])
    );

    expect(chunks.filter((c) => !c.done).map((c) => c.delta)).toEqual(['local ', 'tokens']);
    const final = chunks.at(-1);
    expect(final.content).toBe('local tokens');
    expect(final.cost).toBe(0);
    expect(final.usage.completionTokens).toBeGreaterThan(0);
  });

  it('sends Anthropic-shaped requests and normalises its usage', async () => {
    let sent;
    globalThis.fetch = vi.fn(async (url, init) => {
      sent = { url, body: JSON.parse(init.body), headers: init.headers };
      return jsonResponse({
        content: [{ text: 'claude says hi' }],
        usage: { input_tokens: 1000, output_tokens: 1000 },
        model: 'claude-3-7-sonnet',
      });
    });

    const result = await AIProviderEngine.generate('anthropic', [
      { role: 'system', content: 'be brief' },
      { role: 'user', content: 'hi' },
    ]);

    // System prompt is hoisted out of `messages` into the top-level `system` field.
    expect(sent.body.system).toBe('be brief');
    expect(sent.body.messages).toEqual([{ role: 'user', content: 'hi' }]);
    expect(sent.headers['x-api-key']).toBe('test-key');
    expect(sent.headers['anthropic-version']).toBe('2023-06-01');

    expect(result.content).toBe('claude says hi');
    expect(result.usage).toEqual({
      promptTokens: 1000,
      completionTokens: 1000,
      totalTokens: 2000,
    });
    expect(result.cost).toBeCloseTo(0.018, 10); // 0.003 + 0.015
  });

  it('streams Anthropic events and carries usage through message_start/message_delta', async () => {
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        'event: message_start\n',
        'data: {"type":"message_start","message":{"usage":{"input_tokens":1000,"output_tokens":0}}}\n',
        'data: {"type":"content_block_delta","delta":{"text":"Hi"}}\n',
        'data: {"type":"message_delta","usage":{"output_tokens":1000}}\n',
      ])
    );

    const chunks = await collect(
      AIProviderEngine.stream('anthropic', [{ role: 'user', content: 'hi' }])
    );
    const final = chunks.at(-1);

    expect(chunks.filter((c) => !c.done).map((c) => c.delta)).toEqual(['Hi']);
    expect(final.usage).toEqual({
      promptTokens: 1000,
      completionTokens: 1000,
      totalTokens: 2000,
    });
    expect(final.cost).toBeCloseTo(0.018, 10);
  });

  it('requests Gemini streaming as SSE and parses data frames', async () => {
    let calledUrl;
    globalThis.fetch = vi.fn(async (url) => {
      calledUrl = url;
      return sseResponse([
        'data: {"candidates":[{"content":{"parts":[{"text":"Gem"}]}}]}\n',
        'data: {"candidates":[{"content":{"parts":[{"text":"ini"}]}}],"usageMetadata":{"promptTokenCount":1000,"candidatesTokenCount":1000,"totalTokenCount":2000}}\n',
      ]);
    });

    const chunks = await collect(
      AIProviderEngine.stream('gemini', [{ role: 'user', content: 'hi' }])
    );

    // Without alt=sse Gemini returns one streamed JSON array, which cannot be
    // parsed frame-by-frame.
    expect(calledUrl).toContain('alt=sse');
    expect(chunks.filter((c) => !c.done).map((c) => c.delta)).toEqual(['Gem', 'ini']);
    const final = chunks.at(-1);
    expect(final.content).toBe('Gemini');
    expect(final.usage.totalTokens).toBe(2000);
  });

  it('applies context truncation before dispatching a request', async () => {
    let sentMessages;
    globalThis.fetch = vi.fn(async (_url, init) => {
      sentMessages = JSON.parse(init.body).messages;
      return jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    });

    const system = { role: 'system', content: 'KEEP ME' };
    const big = (tag) => ({ role: 'user', content: `${tag}:${'x'.repeat(10_000)}` });

    await AIProviderEngine.generate(
      'lmstudio',
      [system, big('oldest'), big('middle'), big('newest')],
      { model: 'local-model' }
    );

    expect(sentMessages.length).toBeLessThan(4);
    expect(sentMessages[0]).toEqual(system);
    expect(sentMessages.at(-1).content.startsWith('newest')).toBe(true);
  });

  it('surfaces API errors with provider name and status', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ error: 'nope' }, { ok: false, status: 429 })
    );

    await expect(
      AIProviderEngine.generate('openai', [{ role: 'user', content: 'hi' }])
    ).rejects.toThrow(/OpenAI API error 429/);
  });

  it('fails clearly when a key-requiring provider has no key', async () => {
    globalThis.window = { cvgenie: { auth: { getApiKey: async () => null } } };
    globalThis.fetch = vi.fn();

    await expect(
      AIProviderEngine.generate('openai', [{ role: 'user', content: 'hi' }])
    ).rejects.toThrow(/API key required/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('abstract base adapter refuses to stream', async () => {
    globalThis.fetch = vi.fn();
    const adapter = AIProviderEngine.createProviderAdapter('openai');
    const proto = Object.getPrototypeOf(Object.getPrototypeOf(adapter));
    // Reach the BaseProviderAdapter implementation directly.
    await expect(collect(proto._stream.call(adapter, [], {}))).rejects.toThrow(
      /_stream\(\) must be implemented/
    );
  });
});

describe('AIProviderEngine — health checks and routing', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete globalThis.window;
    vi.restoreAllMocks();
  });

  it('reports a key-requiring provider with no key as offline', async () => {
    globalThis.window = { cvgenie: { auth: { getApiKey: async () => null } } };
    globalThis.fetch = vi.fn();

    const health = await AIProviderEngine.checkHealth('openai');

    expect(health.online).toBe(false);
    expect(health.reason).toBe('no-api-key');
    // Must not waste a network round-trip it can't authenticate.
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('actually probes the provider instead of assuming it is up', async () => {
    globalThis.window = { cvgenie: { auth: { getApiKey: async () => 'k' } } };
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 503 }));

    const health = await AIProviderEngine.checkHealth('openai');

    expect(globalThis.fetch).toHaveBeenCalled();
    expect(health.online).toBe(false);
    expect(health.status).toBe(503);
  });

  it('reports an unreachable local engine as offline', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });

    const health = await AIProviderEngine.checkHealth('ollama');
    expect(health.online).toBe(false);
    expect(health.error).toMatch(/ECONNREFUSED/);
  });

  it('routes to the caller-preferred provider when it is healthy', async () => {
    globalThis.window = { cvgenie: { auth: { getApiKey: async () => 'k' } } };
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200 }));

    const { provider } = await AIProviderEngine.selectProvider({ provider: 'deepseek' });
    expect(provider.id).toBe('deepseek');
  });

  it('skips unhealthy providers and falls through to a working one', async () => {
    globalThis.window = { cvgenie: { auth: { getApiKey: async () => null } } };
    // No cloud keys configured; only the local engine answers.
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('localhost:11434')) return { ok: true, status: 200 };
      return { ok: false, status: 500 };
    });

    const { provider } = await AIProviderEngine.selectProvider();
    expect(provider.id).toBe('ollama');
  });

  it('throws an actionable error when nothing is available', async () => {
    globalThis.window = { cvgenie: { auth: { getApiKey: async () => null } } };
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    });

    // Previously this silently fell back to a provider known to be unusable.
    await expect(AIProviderEngine.route([{ role: 'user', content: 'hi' }])).rejects.toThrow(
      /No AI provider is available/
    );
  });
});

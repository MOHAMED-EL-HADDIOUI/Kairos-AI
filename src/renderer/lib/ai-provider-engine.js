/* global window, fetch, module */
// Kairos AI — Multi-Provider AI Engine v1.0
// Universal routing across 12 Cloud Providers and 7 Local LLM Engines.

const AIProviderEngine = (() => {
  // ─── Model Context Limits ────────────────────────────────────────────
  const MODEL_CONTEXT_LIMITS = {
    // NVIDIA NIM models
    'meta/llama-3.1-70b-instruct': 128000,
    'meta/llama-3.1-8b-instruct': 128000,
    'meta/llama-3.3-70b-instruct': 128000,
    'deepseek-ai/deepseek-r1': 128000,
    'mistralai/mistral-large-2': 128000,
    'mistralai/mistral-7b-instruct-v0.3': 32000,
    'nvidia/llama-3.1-nemotron-70b-instruct': 128000,
    'nvidia/neva-22b': 16000,

    // OpenAI models
    'gpt-4o': 128000,
    'gpt-4o-mini': 128000,
    'o1-preview': 128000,
    'o3-mini': 200000,
    'gpt-4-turbo': 128000,
    'gpt-3.5-turbo': 16385,

    // Anthropic models
    'claude-3-7-sonnet': 200000,
    'claude-3-5-sonnet': 200000,
    'claude-3-5-haiku': 200000,
    'claude-3-opus': 200000,

    // Google models
    'gemini-1.5-pro': 2000000,
    'gemini-1.5-flash': 1000000,
    'gemini-2.0-flash-exp': 1000000,

    // Other cloud providers
    'deepseek-chat': 64000,
    'deepseek-reasoner': 64000,
    'grok-beta': 131072,
    'grok-2-1212': 131072,
    'command-r-plus': 128000,
    'command-r': 128000,
    'mistral-large-latest': 128000,
    'pixtral-large-2411': 128000,
    'codestral-latest': 32000,

    // Local models (conservative defaults)
    'llama3.2:3b': 8192,
    'llama3.3:70b': 32768,
    'deepseek-r1:8b': 32768,
    'qwen2.5-coder:7b': 32768,
    'nomic-embed-text': 8192,
    'local-model': 8192,
    default: 8192,
    'gpt-4': 8192,
    'jan-model': 8192,
    'gpt4all-j': 8192,
  };

  const DEFAULT_CONTEXT_LIMIT = 8192;
  const DEFAULT_RESERVE_TOKENS = 1024; // Reserve for response

  function getContextLimit(model) {
    return MODEL_CONTEXT_LIMITS[model] || DEFAULT_CONTEXT_LIMIT;
  }

  function estimateTokens(text) {
    // Conservative fallback: ~4 chars per token for English
    if (!text) return 0;
    if (typeof text !== 'string') {
      // Multimodal content arrives as an array of parts ({type,text}|{type,image_url}).
      // Count only the textual parts; a non-string, non-array value is unmeasurable.
      if (Array.isArray(text)) {
        return text.reduce((sum, part) => sum + estimateTokens(part && part.text), 0);
      }
      return 0;
    }
    return Math.ceil(text.length / 4);
  }

  function estimateMessageTokens(messages) {
    if (!Array.isArray(messages)) return 0;
    let total = 0;
    for (const msg of messages) {
      if (!msg) continue;
      total += estimateTokens(msg.content);
      // Add overhead for role/metadata
      total += 4;
    }
    return total;
  }

  // Canonical usage shape used across every adapter, so cost tracking can rely
  // on one set of keys regardless of which provider answered.
  function makeUsage(promptTokens = 0, completionTokens = 0, totalTokens = null) {
    const p = promptTokens || 0;
    const c = completionTokens || 0;
    return {
      promptTokens: p,
      completionTokens: c,
      totalTokens: totalTokens === null || totalTokens === undefined ? p + c : totalTokens,
    };
  }

  function truncateMessages(messages, model, reserveTokens = DEFAULT_RESERVE_TOKENS) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return { messages: [], truncated: false, tokensUsed: 0 };
    }

    const limit = getContextLimit(model);
    const targetTokens = limit - reserveTokens;

    const totalTokens = estimateMessageTokens(messages);

    if (totalTokens <= targetTokens) {
      return { messages, truncated: false, tokensUsed: totalTokens };
    }

    // Strategy: preserve system prompt, keep most recent messages
    const systemMessagesArr = messages.filter((m) => m && m.role === 'system');
    const otherMessagesArr = messages.filter((m) => m && m.role !== 'system');

    const systemTokens = estimateMessageTokens(systemMessagesArr);
    const availableForHistory = targetTokens - systemTokens;

    if (availableForHistory <= 0) {
      // Even the system prompt exceeds the limit — truncate it to fit.
      let systemContent = systemMessagesArr
        .map((m) => (typeof m.content === 'string' ? m.content : ''))
        .join('\n');
      systemContent = systemContent.slice(0, Math.max(0, targetTokens) * 4); // ~4 chars per token
      return {
        messages: [{ role: 'system', content: systemContent }],
        truncated: true,
        tokensUsed: estimateMessageTokens([{ role: 'system', content: systemContent }]),
      };
    }

    // Keep most recent messages that fit
    const keptMessages = [];
    let keptTokens = 0;

    // Iterate backwards (most recent first)
    for (let i = otherMessagesArr.length - 1; i >= 0; i--) {
      const msgTokens = estimateTokens(otherMessagesArr[i].content) + 4;
      if (keptTokens + msgTokens <= availableForHistory) {
        keptMessages.unshift(otherMessagesArr[i]);
        keptTokens += msgTokens;
      } else {
        break;
      }
    }

    // A single turn larger than the whole budget would otherwise leave us with
    // no user content at all. Clamp the most recent turn instead of dropping it.
    let clampedContent = false;
    if (keptMessages.length === 0 && otherMessagesArr.length > 0) {
      const latest = otherMessagesArr[otherMessagesArr.length - 1];
      const charBudget = Math.max(0, availableForHistory - 4) * 4;
      const content =
        typeof latest.content === 'string' ? latest.content.slice(0, charBudget) : latest.content;
      clampedContent = content !== latest.content;
      keptMessages.push({ ...latest, content });
      keptTokens = estimateTokens(content) + 4;
    }

    return {
      messages: [...systemMessagesArr, ...keptMessages],
      truncated: clampedContent || keptMessages.length < otherMessagesArr.length,
      tokensUsed: systemTokens + keptTokens,
    };
  }

  const PROVIDERS = [
    // ── CLOUD PROVIDERS ──────────────────────────────────────────
    {
      id: 'nvidia-nim',
      name: 'NVIDIA NIM',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      defaultModel: 'meta/llama-3.1-70b-instruct',
      status: 'Online',
      latencyMs: 160,
      requiresKey: true,
      pricing: { prompt: 0.0007, completion: 0.0007 },
      models: [
        'meta/llama-3.1-70b-instruct',
        'meta/llama-3.3-70b-instruct',
        'deepseek-ai/deepseek-r1',
        'mistralai/mistral-large-2',
        'nvidia/neva-22b',
      ],
    },
    {
      id: 'openai',
      name: 'OpenAI',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4o',
      status: 'Ready',
      latencyMs: 190,
      requiresKey: true,
      pricing: { prompt: 0.0025, completion: 0.01 },
      models: ['gpt-4o', 'gpt-4o-mini', 'o1-preview', 'o3-mini'],
    },
    {
      id: 'anthropic',
      name: 'Anthropic',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.anthropic.com/v1',
      defaultModel: 'claude-3-7-sonnet',
      status: 'Ready',
      latencyMs: 210,
      requiresKey: true,
      pricing: { prompt: 0.003, completion: 0.015 },
      models: ['claude-3-7-sonnet', 'claude-3-5-sonnet', 'claude-3-5-haiku'],
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      defaultModel: 'gemini-1.5-pro',
      status: 'Ready',
      latencyMs: 140,
      requiresKey: true,
      pricing: { prompt: 0.00125, completion: 0.005 },
      models: ['gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-2.0-flash-exp'],
    },
    {
      id: 'deepseek',
      name: 'DeepSeek AI',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.deepseek.com/v1',
      defaultModel: 'deepseek-chat',
      status: 'Online',
      latencyMs: 175,
      requiresKey: true,
      pricing: { prompt: 0.00014, completion: 0.00028 },
      models: ['deepseek-chat', 'deepseek-reasoner'],
    },
    {
      id: 'grok',
      name: 'xAI Grok',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.x.ai/v1',
      defaultModel: 'grok-beta',
      status: 'Ready',
      latencyMs: 220,
      requiresKey: true,
      pricing: { prompt: 0.005, completion: 0.015 },
      models: ['grok-beta', 'grok-2-1212'],
    },
    {
      id: 'openrouter',
      name: 'OpenRouter',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://openrouter.ai/api/v1',
      defaultModel: 'auto',
      status: 'Ready',
      latencyMs: 200,
      requiresKey: true,
      pricing: { prompt: 0.001, completion: 0.002 },
      models: [
        'auto',
        'anthropic/claude-3.5-sonnet',
        'deepseek/deepseek-r1',
        'meta-llama/llama-3.3-70b-instruct',
      ],
    },
    {
      id: 'cohere',
      name: 'Cohere',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.cohere.com/v2',
      defaultModel: 'command-r-plus',
      status: 'Ready',
      latencyMs: 230,
      requiresKey: true,
      pricing: { prompt: 0.0025, completion: 0.01 },
      models: ['command-r-plus', 'command-r'],
    },
    {
      id: 'mistral',
      name: 'Mistral AI',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.mistral.ai/v1',
      defaultModel: 'mistral-large-latest',
      status: 'Ready',
      latencyMs: 185,
      requiresKey: true,
      pricing: { prompt: 0.002, completion: 0.006 },
      models: ['mistral-large-latest', 'pixtral-large-2411', 'codestral-latest'],
    },
    {
      id: 'together',
      name: 'Together AI',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.together.xyz/v1',
      defaultModel: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
      status: 'Ready',
      latencyMs: 155,
      requiresKey: true,
      pricing: { prompt: 0.0008, completion: 0.0008 },
      models: ['meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', 'Qwen/Qwen2.5-Coder-32B-Instruct'],
    },
    {
      id: 'fireworks',
      name: 'Fireworks AI',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api.fireworks.ai/inference/v1',
      defaultModel: 'accounts/fireworks/models/llama-v3p1-70b-instruct',
      status: 'Ready',
      latencyMs: 145,
      requiresKey: true,
      pricing: { prompt: 0.0009, completion: 0.0009 },
      models: [
        'accounts/fireworks/models/llama-v3p1-70b-instruct',
        'accounts/fireworks/models/deepseek-r1',
      ],
    },
    {
      id: 'huggingface',
      name: 'Hugging Face Inference',
      category: 'Cloud',
      type: 'cloud',
      baseUrl: 'https://api-inference.huggingface.co/models',
      defaultModel: 'meta-llama/Llama-3.2-3B-Instruct',
      status: 'Ready',
      latencyMs: 250,
      requiresKey: true,
      pricing: { prompt: 0.0005, completion: 0.0005 },
      models: ['meta-llama/Llama-3.2-3B-Instruct', 'mistralai/Mistral-7B-Instruct-v0.3'],
    },

    // ── LOCAL HOST ENGINES ───────────────────────────────────────
    {
      id: 'ollama',
      name: 'Ollama (Local)',
      category: 'Local',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      defaultModel: 'llama3.2:3b',
      status: 'Detected',
      latencyMs: 35,
      requiresKey: false,
      pricing: { prompt: 0, completion: 0 },
      models: [
        'llama3.2:3b',
        'llama3.3:70b',
        'deepseek-r1:8b',
        'qwen2.5-coder:7b',
        'nomic-embed-text',
      ],
    },
    {
      id: 'lmstudio',
      name: 'LM Studio (Local)',
      category: 'Local',
      type: 'local',
      baseUrl: 'http://localhost:1234/v1',
      defaultModel: 'local-model',
      status: 'Ready',
      requiresKey: false,
      pricing: { prompt: 0, completion: 0 },
      models: ['local-model'],
    },
    {
      id: 'llamacpp',
      name: 'llama.cpp Server',
      category: 'Local',
      type: 'local',
      baseUrl: 'http://localhost:8080/v1',
      defaultModel: 'default',
      status: 'Ready',
      requiresKey: false,
      pricing: { prompt: 0, completion: 0 },
      models: ['default'],
    },
    {
      id: 'vllm',
      name: 'vLLM Engine',
      category: 'Local',
      type: 'local',
      baseUrl: 'http://localhost:8000/v1',
      defaultModel: 'default',
      status: 'Ready',
      requiresKey: false,
      pricing: { prompt: 0, completion: 0 },
      models: ['default'],
    },
    {
      id: 'localai',
      name: 'LocalAI',
      category: 'Local',
      type: 'local',
      baseUrl: 'http://localhost:8080/v1',
      defaultModel: 'gpt-4',
      status: 'Ready',
      requiresKey: false,
      pricing: { prompt: 0, completion: 0 },
      models: ['gpt-4', 'gpt-3.5-turbo'],
    },
    {
      id: 'jan',
      name: 'Jan Desktop Engine',
      category: 'Local',
      type: 'local',
      baseUrl: 'http://localhost:1337/v1',
      defaultModel: 'jan-model',
      status: 'Ready',
      requiresKey: false,
      pricing: { prompt: 0, completion: 0 },
      models: ['jan-model'],
    },
    {
      id: 'gpt4all',
      name: 'GPT4All',
      category: 'Local',
      type: 'local',
      baseUrl: 'http://localhost:4891/v1',
      defaultModel: 'gpt4all-j',
      status: 'Ready',
      requiresKey: false,
      pricing: { prompt: 0, completion: 0 },
      models: ['gpt4all-j'],
    },
  ];

  function getProviders() {
    return PROVIDERS;
  }

  function getProvider(id) {
    return PROVIDERS.find((p) => p.id === id) || null;
  }

  function getCloudProviders() {
    return PROVIDERS.filter((p) => p.type === 'cloud');
  }

  function getLocalProviders() {
    return PROVIDERS.filter((p) => p.type === 'local');
  }

  // Resolve an API key for a specific provider. Falls back to the legacy
  // single-key accessor so existing NVIDIA NIM setups keep working.
  async function resolveApiKey(provider) {
    if (!provider) return null;
    if (provider.apiKey) return provider.apiKey;

    const auth = typeof window !== 'undefined' && window.cvgenie && window.cvgenie.auth;
    if (auth) {
      try {
        if (typeof auth.getProviderApiKey === 'function') {
          const key = await auth.getProviderApiKey(provider.id);
          if (key) return key;
        }
        if (typeof auth.getApiKey === 'function') {
          const key = await auth.getApiKey(provider.id);
          if (key) return key;
        }
      } catch {
        // Fall through to null — callers surface a clear "API key required" error.
      }
    }
    return null;
  }

  async function checkHealth(providerId) {
    const provider = getProvider(providerId);
    if (!provider) return { online: false, latencyMs: null, error: 'Unknown provider' };

    const start = Date.now();

    // A cloud provider that needs a key but has none is not usable. Report it as
    // offline rather than optimistically "Ready", so routing skips it.
    if (provider.type !== 'local' && provider.requiresKey) {
      const key = await resolveApiKey(provider);
      if (!key) {
        return {
          online: false,
          latencyMs: null,
          error: 'No API key configured',
          reason: 'no-api-key',
        };
      }
    }

    const timeoutMs = provider.type === 'local' ? 2000 : 5000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers = { Accept: 'application/json' };
      if (provider.type !== 'local' && provider.requiresKey) {
        const key = await resolveApiKey(provider);
        if (key) headers.Authorization = `Bearer ${key}`;
      }

      const res = await fetch(`${provider.baseUrl}/models`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);

      return {
        online: res.ok,
        latencyMs: Date.now() - start,
        models: provider.models,
        status: res.status,
      };
    } catch (e) {
      clearTimeout(timer);
      return { online: false, latencyMs: Date.now() - start, error: e.message };
    }
  }

  function calculateCost(providerId, promptTokens, completionTokens) {
    const p = getProvider(providerId);
    if (!p || p.type === 'local') return 0;
    const pricing = p.pricing || {};
    const prompt = Number(promptTokens) || 0;
    const completion = Number(completionTokens) || 0;
    const promptCost = (prompt / 1000) * (pricing.prompt || 0);
    const completionCost = (completion / 1000) * (pricing.completion || 0);
    return promptCost + completionCost;
  }

  // Cost for a completed call, using the canonical usage shape.
  function calculateCostFromUsage(providerId, usage) {
    if (!usage) return 0;
    return calculateCost(providerId, usage.promptTokens, usage.completionTokens);
  }

  // ─── Provider Adapter Classes ─────────────────────────────────────────

  class BaseProviderAdapter {
    constructor(provider) {
      this.provider = provider;
    }

    async generate(messages, options = {}) {
      // Apply context window management
      const model = options.model || this.provider.defaultModel;
      const truncated = truncateMessages(messages, model, options.reserveTokens);
      const result = await this._generate(truncated.messages, { ...options, model });
      return {
        ...result,
        truncated: truncated.truncated,
        cost: calculateCostFromUsage(this.provider.id, result.usage),
      };
    }

    // Async generator — call as `for await (const chunk of adapter.stream(...))`.
    async *stream(messages, options = {}) {
      // Apply context window management
      const model = options.model || this.provider.defaultModel;
      const truncated = truncateMessages(messages, model, options.reserveTokens);
      yield* this._stream(truncated.messages, { ...options, model });
    }

    async _generate() {
      throw new Error('_generate() must be implemented by subclass');
    }

    // eslint-disable-next-line require-yield -- abstract: subclasses provide the yields
    async *_stream() {
      throw new Error('_stream() must be implemented by subclass');
    }

    estimateTokens(messages) {
      return estimateMessageTokens(messages);
    }

    async getApiKey() {
      return resolveApiKey(this.provider);
    }

    async healthCheck() {
      return checkHealth(this.provider.id);
    }
  }

  class OpenAICompatibleAdapter extends BaseProviderAdapter {
    constructor(provider) {
      super(provider);
    }

    async _generate(messages, options = {}) {
      const model = options.model || this.provider.defaultModel;
      const body = {
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 4096,
        top_p: options.topP ?? 1.0,
        stream: false,
      };

      const headers = {
        'Content-Type': 'application/json',
      };

      if (this.provider.requiresKey) {
        const apiKey = await this.getApiKey();
        if (!apiKey) throw new Error(`API key required for ${this.provider.name}`);
        headers.Authorization = `Bearer ${apiKey}`;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeout ?? 60000);

      try {
        const response = await fetch(`${this.provider.baseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
        }

        const data = await response.json();
        return {
          content: data.choices?.[0]?.message?.content ?? '',
          usage: data.usage
            ? makeUsage(
                data.usage.prompt_tokens,
                data.usage.completion_tokens,
                data.usage.total_tokens
              )
            : makeUsage(estimateMessageTokens(messages), 0),
          model: data.model ?? model,
          provider: this.provider.id,
        };
      } catch (e) {
        clearTimeout(timeout);
        if (e.name === 'AbortError') throw new Error('Request timeout', { cause: e });
        throw e;
      }
    }

    async *_stream(messages, options = {}) {
      const model = options.model || this.provider.defaultModel;
      const body = {
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 4096,
        top_p: options.topP ?? 1.0,
        stream: true,
      };

      const headers = {
        'Content-Type': 'application/json',
      };

      if (this.provider.requiresKey) {
        const apiKey = await this.getApiKey();
        if (!apiKey) throw new Error(`API key required for ${this.provider.name}`);
        headers.Authorization = `Bearer ${apiKey}`;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeout ?? 60000);

      try {
        const response = await fetch(`${this.provider.baseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let usage = null;
        let accumulated = '';
        const promptTokens = estimateMessageTokens(messages);
        const finish = () => {
          const final = usage || makeUsage(promptTokens, estimateTokens(accumulated));
          return {
            done: true,
            delta: '',
            content: accumulated,
            usage: final,
            cost: calculateCostFromUsage(this.provider.id, final),
          };
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const data = line.slice(6).trim();
            if (data === '[DONE]') {
              yield finish();
              return;
            }

            try {
              const chunk = JSON.parse(data);
              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) {
                accumulated += delta;
                yield { delta, done: false };
              }
              if (chunk.usage) {
                usage = makeUsage(
                  chunk.usage.prompt_tokens,
                  chunk.usage.completion_tokens,
                  chunk.usage.total_tokens
                );
              }
            } catch {
              // Skip malformed chunks
            }
          }
        }

        // Stream ended without an explicit [DONE] sentinel.
        yield finish();
      } catch (e) {
        clearTimeout(timeout);
        if (e.name === 'AbortError') throw new Error('Request timeout', { cause: e });
        throw e;
      }
    }

    async getApiKey() {
      return resolveApiKey(this.provider);
    }
  }

  class AnthropicAdapter extends BaseProviderAdapter {
    constructor(provider) {
      super(provider);
    }

    async _generate(messages, options = {}) {
      const model = options.model || this.provider.defaultModel;
      const apiKey = await this.getApiKey();
      if (!apiKey) throw new Error(`API key required for ${this.provider.name}`);

      // Convert messages to Anthropic format
      const systemPrompt = (m) => m.role === 'system';
      const userMessages = (m) => m.role !== 'system';

      const systemMessagesArr = filter(messages, systemPrompt);
      const userMessagesArr = filter(messages, userMessages);

      const systemContent = systemMessagesArr.map((m) => m.content).join('\n') ?? '';

      const body = {
        model,
        system: systemContent,
        messages: userMessagesArr.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.7,
        stream: false,
      };

      const response = await fetch(`${this.provider.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      return {
        content: data.content?.[0]?.text ?? '',
        usage: data.usage
          ? makeUsage(data.usage.input_tokens, data.usage.output_tokens)
          : makeUsage(estimateMessageTokens(messages), 0),
        model: data.model ?? model,
        provider: this.provider.id,
      };
    }

    async *_stream(messages, options = {}) {
      const model = options.model || this.provider.defaultModel;
      const apiKey = await this.getApiKey();
      if (!apiKey) throw new Error(`API key required for ${this.provider.name}`);

      const systemPred = (m) => m.role === 'system';
      const userPred = (m) => m.role !== 'system';

      const systemMessagesArr = filter(messages, systemPred);
      const userMessagesArr = filter(messages, userPred);

      const systemContent = systemMessagesArr.map((m) => m.content).join('\n') ?? '';

      const body = {
        model,
        system: systemContent,
        messages: userMessagesArr.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.7,
        stream: true,
      };

      const response = await fetch(`${this.provider.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let promptTokens = estimateMessageTokens(messages);
      let completionTokens = 0;
      let accumulated = '';
      const finish = () => {
        const final = makeUsage(promptTokens, completionTokens || estimateTokens(accumulated));
        return {
          done: true,
          delta: '',
          content: accumulated,
          usage: final,
          cost: calculateCostFromUsage(this.provider.id, final),
        };
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event: ')) continue; // Skip event lines
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') {
            yield finish();
            return;
          }

          try {
            const chunk = JSON.parse(data);
            // message_start carries the real input token count.
            if (chunk.type === 'message_start' && chunk.message?.usage) {
              promptTokens = chunk.message.usage.input_tokens ?? promptTokens;
              completionTokens = chunk.message.usage.output_tokens ?? completionTokens;
            }
            if (chunk.type === 'message_delta' && chunk.usage) {
              completionTokens = chunk.usage.output_tokens ?? completionTokens;
            }
            if (chunk.type === 'content_block_delta' && chunk.delta?.text) {
              accumulated += chunk.delta.text;
              yield { delta: chunk.delta.text, done: false };
            }
          } catch {
            // Skip malformed chunks
          }
        }
      }

      yield finish();
    }

    async getApiKey() {
      return resolveApiKey(this.provider);
    }
  }

  function filter(arr, predicate) {
    const result = [];
    for (const item of arr) {
      if (predicate(item)) result.push(item);
    }
    return result;
  }

  class GoogleAdapter extends BaseProviderAdapter {
    constructor(provider) {
      super(provider);
    }

    async _generate(messages, options = {}) {
      const model = options.model || this.provider.defaultModel;
      const apiKey = await this.getApiKey();
      if (!apiKey) throw new Error(`API key required for ${this.provider.name}`);

      // Convert to Google format
      const contents = (m) => m.role !== 'system';
      const systemPred = (m) => m.role === 'system';

      const contentsArr = filter(messages, contents);
      const systemMessagesArr = filter(messages, systemPred);

      const systemInstruction = systemMessagesArr.length > 0 ? systemMessagesArr[0].content : '';

      const body = {
        contents: contentsArr.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        ...(systemInstruction && { systemInstruction: { parts: [{ text: systemInstruction }] } }),
        generationConfig: {
          maxOutputTokens: options.maxTokens ?? 4096,
          temperature: options.temperature ?? 0.7,
          topP: options.topP ?? 1.0,
        },
      };

      const url = `${this.provider.baseUrl}/models/${model}:generateContent?key=${apiKey}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const usage = data.usageMetadata
        ? makeUsage(
            data.usageMetadata.promptTokenCount,
            data.usageMetadata.candidatesTokenCount,
            data.usageMetadata.totalTokenCount
          )
        : makeUsage(estimateMessageTokens(messages), estimateTokens(content));

      return { content, usage, model: data.modelVersion ?? model, provider: this.provider.id };
    }

    async *_stream(messages, options = {}) {
      // Google streaming uses Server-Sent Events
      const model = options.model || this.provider.defaultModel;
      const apiKey = await this.getApiKey();
      if (!apiKey) throw new Error(`API key required for ${this.provider.name}`);

      const contents = (m) => m.role !== 'system';
      const systemPred = (m) => m.role === 'system';

      const contentsArr = filter(messages, contents);
      const systemMessagesArr = filter(messages, systemPred);

      const systemInstruction = systemMessagesArr.length > 0 ? systemMessagesArr[0].content : '';

      const body = {
        contents: contentsArr.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        ...(systemInstruction && { systemInstruction: { parts: [{ text: systemInstruction }] } }),
        generationConfig: {
          maxOutputTokens: options.maxTokens ?? 4096,
          temperature: options.temperature ?? 0.7,
          topP: options.topP ?? 1.0,
        },
      };

      // alt=sse makes Gemini emit line-delimited `data: {...}` frames. Without it
      // the response is a single streamed JSON array, which cannot be parsed
      // line-by-line.
      const url = `${this.provider.baseUrl}/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let usage = null;
      let accumulated = '';
      const promptTokens = estimateMessageTokens(messages);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;
          const payload = trimmed.slice(6).trim();
          if (payload === '[DONE]') continue;
          try {
            const chunk = JSON.parse(payload);
            const text = chunk.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) {
              accumulated += text;
              yield { delta: text, done: false };
            }
            if (chunk.usageMetadata) {
              usage = makeUsage(
                chunk.usageMetadata.promptTokenCount,
                chunk.usageMetadata.candidatesTokenCount,
                chunk.usageMetadata.totalTokenCount
              );
            }
          } catch {
            // Skip malformed chunks
          }
        }
      }

      const finalUsage = usage || makeUsage(promptTokens, estimateTokens(accumulated));
      yield {
        done: true,
        delta: '',
        content: accumulated,
        usage: finalUsage,
        cost: calculateCostFromUsage(this.provider.id, finalUsage),
      };
    }

    async getApiKey() {
      return resolveApiKey(this.provider);
    }
  }

  class LocalProviderAdapter extends BaseProviderAdapter {
    constructor(provider) {
      super(provider);
    }

    async _generate(messages, options = {}) {
      const model = options.model || this.provider.defaultModel;
      const body = {
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 4096,
        top_p: options.topP ?? 1.0,
        stream: false,
      };

      const headers = {
        'Content-Type': 'application/json',
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeout ?? 120000);

      try {
        const response = await fetch(`${this.provider.baseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
        }

        const data = await response.json();
        return {
          content: data.choices?.[0]?.message?.content ?? '',
          usage: data.usage
            ? makeUsage(
                data.usage.prompt_tokens,
                data.usage.completion_tokens,
                data.usage.total_tokens
              )
            : makeUsage(estimateMessageTokens(messages), 0),
          model: data.model ?? model,
          provider: this.provider.id,
        };
      } catch (e) {
        clearTimeout(timeout);
        if (e.name === 'AbortError') throw new Error('Request timeout', { cause: e });
        throw e;
      }
    }

    async *_stream(messages, options = {}) {
      const model = options.model || this.provider.defaultModel;
      const body = {
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 4096,
        top_p: options.topP ?? 1.0,
        stream: true,
      };

      const headers = {
        'Content-Type': 'application/json',
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), options.timeout ?? 120000);

      try {
        const response = await fetch(`${this.provider.baseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          throw new Error(`${this.provider.name} API error ${response.status}: ${errorText}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let usage = null;
        let accumulated = '';
        const promptTokens = estimateMessageTokens(messages);
        const finish = () => {
          const final = usage || makeUsage(promptTokens, estimateTokens(accumulated));
          return {
            done: true,
            delta: '',
            content: accumulated,
            usage: final,
            // Local engines are free; keep the field present for a uniform shape.
            cost: 0,
          };
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            // Local engines expose an OpenAI-compatible SSE stream.
            const trimmed = line.trim();
            if (!trimmed.startsWith('data: ')) continue;
            const payload = trimmed.slice(6).trim();
            if (payload === '[DONE]') {
              yield finish();
              return;
            }
            try {
              const chunk = JSON.parse(payload);
              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) {
                accumulated += delta;
                yield { delta, done: false };
              }
              if (chunk.usage) {
                usage = makeUsage(
                  chunk.usage.prompt_tokens,
                  chunk.usage.completion_tokens,
                  chunk.usage.total_tokens
                );
              }
            } catch {
              // Skip malformed chunks
            }
          }
        }

        yield finish();
      } catch (e) {
        clearTimeout(timeout);
        if (e.name === 'AbortError') throw new Error('Request timeout', { cause: e });
        throw e;
      }
    }

    async getApiKey() {
      return resolveApiKey(this.provider);
    }
  }

  // ─── Provider Factory ────────────────────────────────────────────────

  function createProviderAdapter(providerId) {
    const provider = getProvider(providerId);
    if (!provider) throw new Error(`Unknown provider: ${providerId}`);

    // Anthropic
    if (provider.id === 'anthropic') {
      return new AnthropicAdapter(provider);
    }

    // Google
    if (provider.id === 'gemini') {
      return new GoogleAdapter(provider);
    }

    // Local providers (Ollama, LM Studio, llama.cpp, vLLM, LocalAI, Jan, GPT4All)
    if (provider.type === 'local') {
      return new LocalProviderAdapter(provider);
    }

    // OpenAI-compatible cloud providers
    return new OpenAICompatibleAdapter(provider);
  }

  // ─── Routing ─────────────────────────────────────────────────────────

  // Ordered list of candidates to try: caller preference first, then cloud, then local.
  function routeCandidates(preferredId) {
    const seen = new Set();
    const ordered = [];
    const push = (p) => {
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        ordered.push(p);
      }
    };
    if (preferredId) push(getProvider(preferredId));
    getCloudProviders().forEach(push);
    getLocalProviders().forEach(push);
    return ordered;
  }

  async function selectProvider(options = {}) {
    const candidates = routeCandidates(options.provider || options.preferredProvider);
    for (const p of candidates) {
      const health = await checkHealth(p.id);
      if (health.online) {
        return { provider: p, health };
      }
    }
    return { provider: null, health: null };
  }

  return {
    getProviders,
    getProvider,
    getCloudProviders,
    getLocalProviders,
    checkHealth,
    calculateCost,
    calculateCostFromUsage,
    createProviderAdapter,
    // Context-window helpers (exported so callers and tests can verify them)
    getContextLimit,
    estimateTokens,
    estimateMessageTokens,
    truncateMessages,
    selectProvider,
    // High-level API
    generate: async (providerId, messages, options = {}) => {
      const adapter = createProviderAdapter(providerId);
      return await adapter.generate(messages, options);
    },
    // NOT async: returns the async generator directly so callers can write
    // `for await (const chunk of AIProviderEngine.stream(...))`.
    stream: (providerId, messages, options = {}) => {
      const adapter = createProviderAdapter(providerId);
      return adapter.stream(messages, options);
    },
    route: async (messages, options = {}) => {
      const { provider } = await selectProvider(options);

      if (!provider) {
        throw new Error(
          'No AI provider is available. Configure an API key in Settings, or start a local engine such as Ollama.'
        );
      }

      const adapter = createProviderAdapter(provider.id);
      if (options.stream) {
        return adapter.stream(messages, options);
      }
      return await adapter.generate(messages, options);
    },
  };
})();

if (typeof window !== 'undefined') {
  window.AIProviderEngine = AIProviderEngine;
}
if (typeof module !== 'undefined') {
  module.exports = AIProviderEngine;
}

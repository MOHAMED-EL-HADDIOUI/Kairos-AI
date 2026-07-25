/* global window, fetch, module */
// Kairos AI — Multi-Provider AI Engine v1.0
// Universal routing across 12 Cloud Providers and 7 Local LLM Engines.

const AIProviderEngine = (() => {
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
      latencyMs: 40,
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
      latencyMs: 30,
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
      latencyMs: 25,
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
      latencyMs: 45,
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
      latencyMs: 50,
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
      latencyMs: 55,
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

  async function checkHealth(providerId) {
    const provider = getProvider(providerId);
    if (!provider) return { online: false, latencyMs: null, error: 'Unknown provider' };

    const start = Date.now();
    try {
      if (provider.type === 'local') {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${provider.baseUrl}/models`, { signal: controller.signal });
        clearTimeout(timer);
        const latency = Date.now() - start;
        return { online: res.ok, latencyMs: latency, models: provider.models };
      } else {
        // Cloud ping simulation
        return { online: true, latencyMs: provider.latencyMs, models: provider.models };
      }
    } catch (e) {
      return { online: false, latencyMs: null, error: e.message };
    }
  }

  function calculateCost(providerId, promptTokens, completionTokens) {
    const p = getProvider(providerId);
    if (!p || p.type === 'local') return 0;
    const promptCost = (promptTokens / 1000) * (p.pricing.prompt || 0);
    const completionCost = (completionTokens / 1000) * (p.pricing.completion || 0);
    return promptCost + completionCost;
  }

  return {
    getProviders,
    getProvider,
    getCloudProviders,
    getLocalProviders,
    checkHealth,
    calculateCost,
  };
})();

if (typeof window !== 'undefined') {
  window.AIProviderEngine = AIProviderEngine;
}
if (typeof module !== 'undefined') {
  module.exports = AIProviderEngine;
}

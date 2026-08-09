/**
 * API Integration tests
 * Tests integration with external AI providers (NVIDIA NIM, etc.)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('AI Provider Integration', () => {
  let mockFetch;

  beforeEach(() => {
    mockFetch = vi.fn();
    global.fetch = mockFetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('NVIDIA NIM Client Integration', () => {
    let nimClient;

    beforeEach(() => {
      nimClient = {
        apiKey: 'test-api-key',
        baseUrl: 'https://integrate.api.nvidia.com/v1',

        async chat(messages, options = {}) {
          const response = await fetch(`${this.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: options.model || 'meta/llama-3.1-70b-instruct',
              messages,
              temperature: options.temperature || 0.7,
              max_tokens: options.maxTokens || 1024,
              stream: options.stream || false,
            }),
          });

          if (!response.ok) {
            throw new Error(`API error: ${response.status}`);
          }

          return response.json();
        },

        async *chatStream(messages, options = {}) {
          const response = await fetch(`${this.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: options.model || 'meta/llama-3.1-70b-instruct',
              messages,
              stream: true,
            }),
          });

          if (!response.ok) {
            throw new Error(`API error: ${response.status}`);
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value);
            const lines = chunk.split('\n').filter(line => line.trim());

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const data = line.slice(6);
                if (data === '[DONE]') continue;

                try {
                  const parsed = JSON.parse(data);
                  yield parsed;
                } catch (e) {
                  console.error('Failed to parse SSE data:', e);
                }
              }
            }
          }
        },
      };
    });

    it('should successfully send a chat request', async () => {
      const mockResponse = {
        id: 'chat-123',
        choices: [{
          message: {
            role: 'assistant',
            content: 'Hello! How can I help you today?',
          },
          finish_reason: 'stop',
        }],
        usage: {
          prompt_tokens: 10,
          completion_tokens: 8,
          total_tokens: 18,
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const messages = [
        { role: 'user', content: 'Hello!' },
      ];

      const response = await nimClient.chat(messages);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://integrate.api.nvidia.com/v1/chat/completions',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-api-key',
          }),
        })
      );

      expect(response.choices[0].message.content).toBe('Hello! How can I help you today?');
    });

    it('should handle API errors gracefully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
      });

      const messages = [{ role: 'user', content: 'Test' }];

      await expect(nimClient.chat(messages)).rejects.toThrow('API error: 401');
    });

    it('should support different models', async () => {
      const mockResponse = {
        choices: [{ message: { role: 'assistant', content: 'Response' } }],
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      await nimClient.chat(
        [{ role: 'user', content: 'Test' }],
        { model: 'nvidia/llama-3.1-nemotron-70b-instruct' }
      );

      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.model).toBe('nvidia/llama-3.1-nemotron-70b-instruct');
    });

    it('should handle streaming responses', async () => {
      const mockChunks = [
        'data: {"choices":[{"delta":{"content":"Hello"}}]}\n',
        'data: {"choices":[{"delta":{"content":" world"}}]}\n',
        'data: [DONE]\n',
      ];

      let chunkIndex = 0;
      const mockReader = {
        read: async () => {
          if (chunkIndex >= mockChunks.length) {
            return { done: true };
          }
          const chunk = mockChunks[chunkIndex++];
          return { done: false, value: new TextEncoder().encode(chunk) };
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        body: { getReader: () => mockReader },
      });

      const messages = [{ role: 'user', content: 'Say hello' }];
      const chunks = [];

      for await (const chunk of nimClient.chatStream(messages)) {
        chunks.push(chunk);
      }

      expect(chunks).toHaveLength(2);
      expect(chunks[0].choices[0].delta.content).toBe('Hello');
      expect(chunks[1].choices[0].delta.content).toBe(' world');
    });
  });

  describe('Rate Limiting Integration', () => {
    let rateLimiter;

    beforeEach(() => {
      rateLimiter = {
        limits: new Map(),

        checkLimit(userId, endpoint, maxRequests, windowMs) {
          const key = `${userId}:${endpoint}`;
          const now = Date.now();

          if (!this.limits.has(key)) {
            this.limits.set(key, []);
          }

          const requests = this.limits.get(key);
          const validRequests = requests.filter(time => now - time < windowMs);

          if (validRequests.length >= maxRequests) {
            const oldestRequest = Math.min(...validRequests);
            const resetTime = oldestRequest + windowMs;
            return {
              allowed: false,
              resetTime,
              remaining: 0,
            };
          }

          validRequests.push(now);
          this.limits.set(key, validRequests);

          return {
            allowed: true,
            remaining: maxRequests - validRequests.length,
          };
        },

        reset(userId, endpoint) {
          const key = `${userId}:${endpoint}`;
          this.limits.delete(key);
        },
      };
    });

    it('should allow requests within limit', () => {
      const userId = 'user-123';
      const endpoint = '/api/chat';
      const maxRequests = 5;
      const windowMs = 60000;

      for (let i = 0; i < 5; i++) {
        const result = rateLimiter.checkLimit(userId, endpoint, maxRequests, windowMs);
        expect(result.allowed).toBe(true);
      }

      const blocked = rateLimiter.checkLimit(userId, endpoint, maxRequests, windowMs);
      expect(blocked.allowed).toBe(false);
      expect(blocked.resetTime).toBeDefined();
    });

    it('should reset after time window', async () => {
      const userId = 'user-123';
      const endpoint = '/api/chat';
      const maxRequests = 3;
      const windowMs = 100;

      for (let i = 0; i < 3; i++) {
        rateLimiter.checkLimit(userId, endpoint, maxRequests, windowMs);
      }

      const blocked = rateLimiter.checkLimit(userId, endpoint, maxRequests, windowMs);
      expect(blocked.allowed).toBe(false);

      await new Promise(resolve => setTimeout(resolve, 150));

      const allowed = rateLimiter.checkLimit(userId, endpoint, maxRequests, windowMs);
      expect(allowed.allowed).toBe(true);
    });

    it('should track limits per user and endpoint separately', () => {
      const maxRequests = 3;
      const windowMs = 60000;

      for (let i = 0; i < 3; i++) {
        rateLimiter.checkLimit('user-1', '/api/chat', maxRequests, windowMs);
      }

      const user1Blocked = rateLimiter.checkLimit('user-1', '/api/chat', maxRequests, windowMs);
      expect(user1Blocked.allowed).toBe(false);

      const user2Allowed = rateLimiter.checkLimit('user-2', '/api/chat', maxRequests, windowMs);
      expect(user2Allowed.allowed).toBe(true);

      const user1DifferentEndpoint = rateLimiter.checkLimit('user-1', '/api/jobs', maxRequests, windowMs);
      expect(user1DifferentEndpoint.allowed).toBe(true);
    });
  });

  describe('Cost Estimation Integration', () => {
    let costEstimator;

    beforeEach(() => {
      costEstimator = {
        pricing: {
          'meta/llama-3.1-70b-instruct': {
            input: 0.001,
            output: 0.002,
          },
          'nvidia/llama-3.1-nemotron-70b-instruct': {
            input: 0.0015,
            output: 0.0025,
          },
        },

        estimateCost(model, inputTokens, outputTokens) {
          const modelPricing = this.pricing[model];
          if (!modelPricing) {
            throw new Error(`Unknown model: ${model}`);
          }

          const inputCost = (inputTokens / 1000) * modelPricing.input;
          const outputCost = (outputTokens / 1000) * modelPricing.output;

          return {
            inputCost,
            outputCost,
            totalCost: inputCost + outputCost,
            currency: 'USD',
          };
        },

        trackUsage(userId, model, inputTokens, outputTokens) {
          const cost = this.estimateCost(model, inputTokens, outputTokens);
          return {
            userId,
            model,
            inputTokens,
            outputTokens,
            ...cost,
            timestamp: new Date().toISOString(),
          };
        },
      };
    });

    it('should calculate costs correctly', () => {
      const cost = costEstimator.estimateCost(
        'meta/llama-3.1-70b-instruct',
        1000,
        500
      );

      expect(cost.inputCost).toBe(0.001);
      expect(cost.outputCost).toBe(0.001);
      expect(cost.totalCost).toBe(0.002);
    });

    it('should track usage with cost', () => {
      const usage = costEstimator.trackUsage(
        'user-123',
        'meta/llama-3.1-70b-instruct',
        2000,
        1000
      );

      expect(usage.userId).toBe('user-123');
      expect(usage.inputTokens).toBe(2000);
      expect(usage.outputTokens).toBe(1000);
      expect(usage.totalCost).toBe(0.004);
    });

    it('should handle different model pricing', () => {
      const llamaCost = costEstimator.estimateCost(
        'meta/llama-3.1-70b-instruct',
        1000,
        1000
      );

      const nemotronCost = costEstimator.estimateCost(
        'nvidia/llama-3.1-nemotron-70b-instruct',
        1000,
        1000
      );

      expect(nemotronCost.totalCost).toBeGreaterThan(llamaCost.totalCost);
    });
  });

  describe('Multi-Provider Integration', () => {
    let aiProviderEngine;

    beforeEach(() => {
      aiProviderEngine = {
        providers: {
          nvidia: {
            chat: async (messages) => ({
              content: 'NVIDIA response',
              provider: 'nvidia',
            }),
          },
          openai: {
            chat: async (messages) => ({
              content: 'OpenAI response',
              provider: 'openai',
            }),
          },
        },

        async chat(messages, options = {}) {
          const provider = options.provider || 'nvidia';

          if (!this.providers[provider]) {
            throw new Error(`Unknown provider: ${provider}`);
          }

          return this.providers[provider].chat(messages, options);
        },

        async chatWithFallback(messages, providers = ['nvidia', 'openai']) {
          for (const provider of providers) {
            try {
              return await this.chat(messages, { provider });
            } catch (error) {
              console.warn(`Provider ${provider} failed:`, error.message);
              continue;
            }
          }

          throw new Error('All providers failed');
        },
      };
    });

    it('should route to correct provider', async () => {
      const nvidiaResponse = await aiProviderEngine.chat(
        [{ role: 'user', content: 'test' }],
        { provider: 'nvidia' }
      );

      expect(nvidiaResponse.provider).toBe('nvidia');

      const openaiResponse = await aiProviderEngine.chat(
        [{ role: 'user', content: 'test' }],
        { provider: 'openai' }
      );

      expect(openaiResponse.provider).toBe('openai');
    });

    it('should fallback to alternative provider on failure', async () => {
      aiProviderEngine.providers.nvidia.chat = async () => {
        throw new Error('NVIDIA API down');
      };

      const response = await aiProviderEngine.chatWithFallback(
        [{ role: 'user', content: 'test' }],
        ['nvidia', 'openai']
      );

      expect(response.provider).toBe('openai');
    });

    it('should throw when all providers fail', async () => {
      aiProviderEngine.providers.nvidia.chat = async () => {
        throw new Error('NVIDIA failed');
      };
      aiProviderEngine.providers.openai.chat = async () => {
        throw new Error('OpenAI failed');
      };

      await expect(
        aiProviderEngine.chatWithFallback(
          [{ role: 'user', content: 'test' }],
          ['nvidia', 'openai']
        )
      ).rejects.toThrow('All providers failed');
    });
  });
});

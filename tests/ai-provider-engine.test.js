import { describe, it, expect } from 'vitest';
import AIProviderEngine from '../src/renderer/lib/ai-provider-engine.js';

describe('AIProviderEngine', () => {
  it('should return a list of cloud and local providers', () => {
    const providers = AIProviderEngine.getProviders();
    expect(providers.length).toBeGreaterThan(10);
  });

  it('should filter cloud providers correctly', () => {
    const cloud = AIProviderEngine.getCloudProviders();
    expect(cloud.every((p) => p.type === 'cloud')).toBe(true);
    expect(cloud.some((p) => p.id === 'nvidia-nim')).toBe(true);
    expect(cloud.some((p) => p.id === 'openai')).toBe(true);
  });

  it('should filter local providers correctly', () => {
    const local = AIProviderEngine.getLocalProviders();
    expect(local.every((p) => p.type === 'local')).toBe(true);
    expect(local.some((p) => p.id === 'ollama')).toBe(true);
    expect(local.some((p) => p.id === 'lmstudio')).toBe(true);
  });

  it('should calculate cost accurately for cloud providers', () => {
    const cost = AIProviderEngine.calculateCost('nvidia-nim', 1000, 1000);
    expect(cost).toBe(0.0014);
  });

  it('should calculate zero cost for local providers', () => {
    const cost = AIProviderEngine.calculateCost('ollama', 10000, 10000);
    expect(cost).toBe(0);
  });
});

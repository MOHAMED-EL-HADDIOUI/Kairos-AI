import { describe, it, expect, beforeEach, vi, beforeAll } from 'vitest';

// Mock localStorage
const localStorageMock = (() => {
  let store = {};
  return {
    getItem: vi.fn((key) => store[key] || null),
    setItem: vi.fn((key, value) => { store[key] = value; }),
    removeItem: vi.fn((key) => { delete store[key]; }),
    clear: vi.fn(() => { store = {}; }),
  };
})();

// Load Store module
const loadStore = async () => {
  const fs = await import('fs');
  const path = await import('path');
  const { fileURLToPath } = await import('url');
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'store.js'), 'utf-8');
  const fn = new Function(code + '; return Store;');
  return fn();
};

describe('Store', () => {
  let Store;

  beforeEach(async () => {
    localStorageMock.clear();
    vi.stubGlobal('localStorage', localStorageMock);
    // store.js persists through `window.cvgenie.dbRun` from inside async
    // methods. Without a `window` global those fire-and-forget promises reject
    // with `ReferenceError: window is not defined` and surface as unhandled
    // errors. An empty object is enough: every persistence path is guarded by
    // `if (window.cvgenie && window.cvgenie.dbRun)`, so this exercises the
    // in-memory branch exactly as intended.
    vi.stubGlobal('window', {});

    Store = await loadStore();
    // Reset state
    Store._state = {
      cvFile: null,
      cvText: '',
      jobTitle: '',
      jobDescription: '',
      latexCode: '',
      pdfData: null,
      settings: {
        apiKey: '',
        model: 'meta/llama-3.1-70b-instruct',
        template: 'moderncv-banking',
        language: 'en',
        temperature: 0.3,
      },
      history: [],
      totalTokens: 0,
      totalCost: 0,
    };
  });

  it('should have correct default state', () => {
    expect(Store._state.settings.model).toBe('meta/llama-3.1-70b-instruct');
    expect(Store._state.settings.template).toBe('moderncv-banking');
    expect(Store._state.settings.temperature).toBe(0.3);
    expect(Store._state.history).toEqual([]);
  });

  it('should get values by key', () => {
    expect(Store.get('jobTitle')).toBe('');
    Store.set('jobTitle', 'Software Engineer');
    expect(Store.get('jobTitle')).toBe('Software Engineer');
  });

  it('should update settings with partial', () => {
    Store.updateSettings({ apiKey: 'test-key', temperature: 0.7 });
    expect(Store.get('settings').apiKey).toBe('test-key');
    expect(Store.get('settings').temperature).toBe(0.7);
    expect(Store.get('settings').model).toBe('meta/llama-3.1-70b-instruct');
  });

  it('should add history entry with timestamp and id', () => {
    Store.addHistory({ jobTitle: 'Test Job', tokens: 100, cost: 0.05 });
    const history = Store.get('history');
    expect(history).toHaveLength(1);
    expect(history[0].jobTitle).toBe('Test Job');
    expect(history[0].tokens).toBe(100);
    expect(history[0].cost).toBe(0.05);
    expect(history[0].timestamp).toBeDefined();
    expect(history[0].id).toBeDefined();
    expect(typeof history[0].id).toBe('string');
  });

  it('should cap history at 20 entries', () => {
    for (let i = 0; i < 25; i++) {
      Store.addHistory({ jobTitle: `Job ${i}`, tokens: 10, cost: 0.01 });
    }
    expect(Store.get('history')).toHaveLength(20);
    expect(Store.get('history')[0].jobTitle).toBe('Job 24');
  });

  it('should accumulate usage', () => {
    Store.addUsage(100, 0.05);
    Store.addUsage(200, 0.10);
    expect(Store.get('totalTokens')).toBe(300);
    expect(Store.get('totalCost')).toBeCloseTo(0.15);
  });

  it('should clear CV data', () => {
    Store.set('cvFile', { path: '/test.pdf', name: 'test.pdf', ext: '.pdf' });
    Store.set('cvText', 'some text');
    Store.clearCV();
    expect(Store.get('cvFile')).toBeNull();
    expect(Store.get('cvText')).toBe('');
  });
});

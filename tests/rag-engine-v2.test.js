/**
 * Tests for the embedding-based RAG engine (rag-engine-v2).
 *
 * This module is a library: it is not loaded by index.html and no view calls
 * it yet. These tests exist so the embedding path is verified rather than
 * assumed, and so the defects that made it unusable stay fixed.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import RAGEngineV2 from '../src/renderer/lib/rag-engine-v2.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function embeddingResponse(vectors) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ data: vectors.map((embedding) => ({ embedding })) }),
  };
}

describe('RAGEngineV2 — embeddings', () => {
  it('embeds documents as passages and queries as queries', async () => {
    const bodies = [];
    globalThis.fetch = vi.fn(async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      const { input } = JSON.parse(init.body);
      return embeddingResponse(input.map(() => [1, 0, 0]));
    });

    const engine = new RAGEngineV2({ embeddingProvider: 'nvidia' });
    await engine.indexDocument('d1', 'Sentence one. Sentence two.', {}, 'key');
    await engine.search('a query', 'key');

    // Asymmetric retrieval models score poorly if both sides use 'query'.
    expect(bodies[0].input_type).toBe('passage');
    expect(bodies.at(-1).input_type).toBe('query');
  });

  it('refuses to call a cloud provider without an API key', async () => {
    globalThis.fetch = vi.fn();
    const engine = new RAGEngineV2({ embeddingProvider: 'openai' });

    await expect(engine.generateEmbeddings(['x'], null)).rejects.toThrow(/API key required/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('rejects a malformed cloud payload instead of returning undefined vectors', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const engine = new RAGEngineV2({ embeddingProvider: 'openai' });

    await expect(engine.generateEmbeddings(['x'], 'key')).rejects.toThrow(/unexpected payload/);
  });

  it('sends one Ollama-shaped request per text and reads both response shapes', async () => {
    const sent = [];
    let call = 0;
    globalThis.fetch = vi.fn(async (_url, init) => {
      sent.push(JSON.parse(init.body));
      call += 1;
      // Older Ollama returns `embedding`; newer builds return `embeddings`.
      return {
        ok: true,
        status: 200,
        json: async () => (call === 1 ? { embedding: [1, 2, 3] } : { embeddings: [[4, 5, 6]] }),
      };
    });

    const engine = new RAGEngineV2({ embeddingProvider: 'local' });
    const vectors = await engine.generateEmbeddings(['a', 'b'], null);

    // /api/embeddings takes a single `prompt`, not a batched `input` array.
    expect(sent).toEqual([
      { model: 'nomic-embed-text', prompt: 'a' },
      { model: 'nomic-embed-text', prompt: 'b' },
    ]);
    // Regression: `data.embeddings || data.embedding ? [data.embedding] : []`
    // always took data.embedding, yielding [undefined] on newer servers.
    expect(vectors).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
  });

  it('returns an empty array for an empty batch without calling the API', async () => {
    globalThis.fetch = vi.fn();
    const engine = new RAGEngineV2();
    expect(await engine.generateEmbeddings([], 'key')).toEqual([]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('RAGEngineV2 — chunking', () => {
  it('does not carry the whole chunk forward when the overlap rounds to zero', () => {
    const engine = new RAGEngineV2({ chunkSize: 10 });
    // Each sentence alone exceeds chunkSize, so currentChunk.length is 1 at the
    // boundary and Math.floor(1 * 0.2) === 0. `slice(-0)` is `slice(0)`, which
    // would keep the entire chunk and make each chunk a superset of the last.
    const text = `${'alpha '.repeat(20)}. ${'beta '.repeat(20)}. ${'gamma '.repeat(20)}.`;
    const chunks = engine.semanticChunk(text);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[1].text).not.toContain('alpha');
    // Total length stays proportional to the input rather than growing.
    const total = chunks.reduce((n, c) => n + c.text.length, 0);
    expect(total).toBeLessThan(text.length * 2);
  });

  it('splits on sentence boundaries', () => {
    const engine = new RAGEngineV2();
    expect(engine.splitIntoSentences('One. Two! Three?')).toEqual(['One.', 'Two!', 'Three?']);
  });
});

describe('RAGEngineV2 — search', () => {
  it('ranks by cosine similarity against the query vector', async () => {
    const engine = new RAGEngineV2({ embeddingProvider: 'nvidia' });

    // Index two documents with orthogonal vectors, then query along one axis.
    globalThis.fetch = vi.fn(async (_url, init) => {
      const { input, input_type: inputType } = JSON.parse(init.body);
      if (inputType === 'query') return embeddingResponse([[0, 1]]);
      return embeddingResponse(input.map(() => (engine._axis === 'x' ? [1, 0] : [0, 1])));
    });

    engine._axis = 'x';
    await engine.indexDocument('x-doc', 'About the x axis.', { title: 'X' }, 'k');
    engine._axis = 'y';
    await engine.indexDocument('y-doc', 'About the y axis.', { title: 'Y' }, 'k');

    const results = await engine.search('which axis', 'k', 2);

    expect(results[0].documentId).toBe('y-doc');
    expect(results[0].similarity).toBeCloseTo(1, 6);
    expect(results[0].metadata.title).toBe('Y');
    expect(results.at(-1).similarity).toBeLessThan(results[0].similarity);
  });

  it('reports real index statistics and clears cleanly', async () => {
    globalThis.fetch = vi.fn(async (_url, init) =>
      embeddingResponse(JSON.parse(init.body).input.map(() => [1, 0]))
    );

    const engine = new RAGEngineV2({ embeddingProvider: 'nvidia' });
    const result = await engine.indexDocument('d1', 'One sentence here.', {}, 'k');

    expect(result.success).toBe(true);
    expect(result.chunksIndexed).toBeGreaterThan(0);

    const stats = engine.getStats();
    expect(stats.documentCount).toBe(1);
    expect(stats.totalChunks).toBe(result.chunksIndexed);
    expect(stats.dimensions).toBe(1024);

    engine.clearIndex();
    expect(engine.getStats().documentCount).toBe(0);
  });

  it('rejects empty documents', async () => {
    const engine = new RAGEngineV2();
    await expect(engine.indexDocument('d', '', {}, 'k')).rejects.toThrow(/cannot be empty/);
  });
});

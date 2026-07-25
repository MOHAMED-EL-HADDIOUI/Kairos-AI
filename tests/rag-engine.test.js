import { describe, it, expect } from 'vitest';
import RAGEngine from '../src/renderer/lib/rag-engine.js';

describe('RAGEngine', () => {
  it('should chunk text into overlapping passages', () => {
    const text = 'word '.repeat(500);
    const chunks = RAGEngine.chunkText(text, 100, 20);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].wordCount).toBe(100);
  });

  it('should tokenize text cleanly', () => {
    const tokens = RAGEngine.tokenize('Hello, Kairos AI World!');
    expect(tokens).toContain('hello');
    expect(tokens).toContain('kairos');
    expect(tokens).toContain('world');
  });

  it('should compute high cosine similarity for matching content', () => {
    const tf1 = { react: 3, electron: 2, javascript: 5 };
    const tf2 = { react: 2, electron: 2, javascript: 4 };
    const sim = RAGEngine.cosineSimilarity(tf1, tf2);
    expect(sim).toBeGreaterThan(0.9);
  });

  it('should search chunks and rank by relevance', () => {
    const chunks = [
      { id: 'c1', content: 'Electron desktop application IPC contextIsolation architecture' },
      { id: 'c2', content: 'Cooking pasta recipe with olive oil and garlic' },
    ];
    const results = RAGEngine.searchChunks('Electron desktop IPC', chunks);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].id).toBe('c1');
  });

  it('should generate formatted citations', () => {
    const searchResults = [
      { id: 'c1', content: 'Electron IPC context isolation', score: 0.95 },
    ];
    const citations = RAGEngine.generateCitations(searchResults, 'Architecture.md');
    expect(citations[0].citationId).toBe(1);
    expect(citations[0].source).toBe('Architecture.md');
    expect(citations[0].relevanceScore).toBe(95);
  });
});

/**
 * Document-level RAG tests: indexing real records, IDF-weighted retrieval,
 * citations, and corpus statistics.
 *
 * The knowledge view previously "searched" only collection names and
 * descriptions and displayed hardcoded counts; these tests pin the behaviour
 * that replaced it.
 */

import { describe, it, expect } from 'vitest';
import RAGEngine from '../src/renderer/lib/rag-engine.js';

const DOCS = [
  {
    id: 'doc-electron',
    title: 'Architecture.md',
    content:
      'The Electron main process owns the SQLite database and exposes it over IPC. ' +
      'Context isolation is enabled so the renderer cannot reach Node APIs directly. ' +
      'Every privileged operation is validated in the preload bridge before dispatch.',
  },
  {
    id: 'doc-cooking',
    title: 'Recipes.md',
    content:
      'Bring a large pot of salted water to a boil and cook the pasta until al dente. ' +
      'Warm olive oil with garlic in a pan, then toss everything together with parsley.',
  },
];

describe('RAGEngine — document indexing', () => {
  it('builds a chunk corpus carrying document identity forward', () => {
    const corpus = RAGEngine.indexDocuments(DOCS);

    expect(corpus.length).toBeGreaterThanOrEqual(2);
    expect(corpus.every((c) => typeof c.content === 'string' && c.content.length > 0)).toBe(true);
    // Chunk ids are namespaced so two documents cannot collide on `chunk-1`.
    expect(corpus.every((c) => c.id.includes('::'))).toBe(true);
    expect(new Set(corpus.map((c) => c.id)).size).toBe(corpus.length);
    expect(corpus.some((c) => c.documentId === 'doc-electron' && c.title === 'Architecture.md')).toBe(
      true
    );
  });

  it('prefers persisted chunks, including the JSON-string form used by SQLite', () => {
    // knowledge_base.chunks is a TEXT column holding JSON.
    const stored = [
      {
        id: 'kb-1',
        title: 'Stored.md',
        content: 'ignored because chunks are already persisted',
        chunks: JSON.stringify([
          { id: 'c1', content: 'first persisted passage', wordCount: 3 },
          { id: 'c2', content: 'second persisted passage', wordCount: 3 },
        ]),
      },
    ];

    const corpus = RAGEngine.indexDocuments(stored);
    expect(corpus).toHaveLength(2);
    expect(corpus[0].content).toBe('first persisted passage');
    expect(corpus[0].id).toBe('kb-1::c1');
  });

  it('tolerates plain-string and {text} chunk shapes and malformed JSON', () => {
    expect(RAGEngine.indexDocuments([{ id: 'a', chunks: ['one', 'two'] }])).toHaveLength(2);
    expect(RAGEngine.indexDocuments([{ id: 'b', chunks: [{ text: 'from text field' }] }])[0].content).toBe(
      'from text field'
    );
    // Malformed JSON falls back to chunking `content`; with no content the doc
    // is skipped rather than throwing.
    expect(RAGEngine.indexDocuments([{ id: 'c', chunks: '{not json' }])).toEqual([]);
  });

  it('ignores null input and documents with no text', () => {
    expect(RAGEngine.indexDocuments(null)).toEqual([]);
    expect(RAGEngine.indexDocuments([null, { id: 'x', content: '   ' }])).toEqual([]);
  });
});

describe('RAGEngine — TF-IDF retrieval', () => {
  it('ranks the topically relevant document first', () => {
    const results = RAGEngine.searchDocuments('Electron IPC context isolation', DOCS);

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].documentId).toBe('doc-electron');
  });

  it('attaches a citation to every hit', () => {
    const [top] = RAGEngine.searchDocuments('pasta garlic olive oil', DOCS);

    expect(top.documentId).toBe('doc-cooking');
    expect(top.citation).toMatchObject({
      citationId: 1,
      source: 'Recipes.md',
      documentId: 'doc-cooking',
    });
    expect(top.citation.relevanceScore).toBeGreaterThan(0);
    expect(top.citation.snippet.length).toBeLessThanOrEqual(141);
  });

  it('weights rare terms above terms present in every chunk', () => {
    const chunks = [
      { id: 'c1', content: 'common common common kubernetes' },
      { id: 'c2', content: 'common common common postgres' },
      { id: 'c3', content: 'common common common redis' },
    ];

    const idf = RAGEngine.buildIDF(chunks);
    // 'common' appears in all three chunks; 'kubernetes' in one.
    expect(idf.kubernetes).toBeGreaterThan(idf.common);

    const results = RAGEngine.searchChunks('common kubernetes', chunks);
    expect(results[0].id).toBe('c1');
    // The discriminative term must dominate, not tie with the ubiquitous one.
    expect(results[0].score).toBeGreaterThan(results[1].score * 1.2);
  });

  it('returns nothing for empty corpora or unusable queries', () => {
    expect(RAGEngine.searchDocuments('anything', [])).toEqual([]);
    expect(RAGEngine.searchDocuments('', DOCS)).toEqual([]);
    // Every token is below the 3-character minimum.
    expect(RAGEngine.searchDocuments('a of to', DOCS)).toEqual([]);
  });

  it('respects topK', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      id: `d${i}`,
      title: `Doc ${i}`,
      content: 'electron ipc renderer preload sqlite bridge',
    }));
    expect(RAGEngine.searchDocuments('electron ipc', many, 3)).toHaveLength(3);
  });
});

describe('RAGEngine — corpus statistics', () => {
  it('reports real counts derived from the corpus', () => {
    const stats = RAGEngine.getIndexStats(DOCS);

    expect(stats.documentCount).toBe(2);
    expect(stats.indexedDocuments).toBe(2);
    expect(stats.chunkCount).toBeGreaterThanOrEqual(2);
    expect(stats.totalWords).toBeGreaterThan(40);
    expect(stats.averageChunkWords).toBe(Math.round(stats.totalWords / stats.chunkCount));
  });

  it('is all zeros for an empty knowledge base', () => {
    expect(RAGEngine.getIndexStats([])).toEqual({
      documentCount: 0,
      indexedDocuments: 0,
      chunkCount: 0,
      totalWords: 0,
      averageChunkWords: 0,
    });
  });

  it('does not count documents that produced no chunks', () => {
    const stats = RAGEngine.getIndexStats([{ id: 'empty', content: '' }, DOCS[0]]);
    expect(stats.documentCount).toBe(2);
    expect(stats.indexedDocuments).toBe(1);
  });
});

describe('RAGEngine — vector DB adapter registry', () => {
  it('does not claim unconnected stores are connected', () => {
    const adapters = RAGEngine.getVectorDBAdapters();
    expect(adapters.length).toBeGreaterThan(0);
    // Nothing here is wired up; the UI must not display "Connected"/"Active".
    for (const a of adapters) {
      expect(a.status).toBe('Not configured');
    }
  });
});

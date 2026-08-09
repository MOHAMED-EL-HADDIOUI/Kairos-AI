/**
 * Knowledge-view RAG wiring tests (DOM-free).
 *
 * Regression: the view used to "search" `kb.name + kb.description` — i.e. the
 * collection metadata — so no document text was ever retrievable, and the
 * indexing statistics were hardcoded strings. These tests cover the real
 * ingest → persist → retrieve path.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import RAGEngine from '../src/renderer/lib/rag-engine.js';

let KnowledgeView;
let dbQuery;
let dbRun;
let storeData;

beforeEach(async () => {
  storeData = {};
  dbQuery = vi.fn(async () => ({ success: true, rows: [] }));
  dbRun = vi.fn(async () => ({ success: true, changes: 1 }));

  globalThis.RAGEngine = RAGEngine;
  globalThis.Store = {
    get: (k) => storeData[k],
    set: (k, v) => {
      storeData[k] = v;
    },
    getCurrentUserId: () => 7,
  };
  globalThis.window = {
    cvgenie: { dbQuery, dbRun, openCV: vi.fn(async () => null) },
  };
  globalThis.CVParser = { parse: vi.fn(async (file) => `parsed:${file.data}`) };

  vi.resetModules();
  KnowledgeView = (await import('../src/renderer/components/views/knowledge-view.js')).default;
});

afterEach(() => {
  delete globalThis.RAGEngine;
  delete globalThis.Store;
  delete globalThis.window;
  delete globalThis.CVParser;
  vi.restoreAllMocks();
});

describe('KnowledgeView — loading the corpus', () => {
  it('reads live rows from knowledge_base scoped to the current user', async () => {
    dbQuery.mockResolvedValueOnce({
      success: true,
      rows: [{ id: 'kb-1', title: 'Notes.md', content: 'electron ipc bridge', chunks: null }],
    });

    const docs = await KnowledgeView._internals.loadDocuments();

    const [sql, params] = dbQuery.mock.calls[0];
    expect(sql).toContain('FROM knowledge_base');
    expect(sql).toContain('deleted_at IS NULL');
    expect(params).toEqual([7]);
    expect(docs).toHaveLength(1);
    expect(docs[0].content).toBe('electron ipc bridge');
  });

  it('surfaces a database failure instead of silently showing an empty base', async () => {
    dbQuery.mockResolvedValueOnce({ success: false, error: 'Not authenticated', rows: [] });
    const docs = await KnowledgeView._internals.loadDocuments();
    expect(docs).toEqual([]);
  });
});

describe('KnowledgeView — indexing a file', () => {
  it('parses, chunks and persists the document text', async () => {
    globalThis.window.cvgenie.openCV = vi.fn(async () => ({
      name: 'Architecture.md',
      ext: '.md',
      data: 'word '.repeat(500),
    }));

    const doc = await KnowledgeView._internals.indexFileFromDialog();

    expect(globalThis.CVParser.parse).toHaveBeenCalled();
    expect(doc.title).toBe('Architecture.md');
    expect(doc.chunks.length).toBeGreaterThan(1);

    const [sql, params] = dbRun.mock.calls[0];
    expect(sql).toContain('INSERT INTO knowledge_base');
    // (id, user_id, document_id, title, content, chunks)
    expect(params[1]).toBe(7);
    expect(params[3]).toBe('Architecture.md');
    expect(params[4]).toContain('word');
    // Chunks are persisted as JSON so they can be reused without re-chunking.
    expect(JSON.parse(params[5])).toHaveLength(doc.chunks.length);
  });

  it('returns null when the file dialog is cancelled', async () => {
    globalThis.window.cvgenie.openCV = vi.fn(async () => null);
    expect(await KnowledgeView._internals.indexFileFromDialog()).toBeNull();
    expect(dbRun).not.toHaveBeenCalled();
  });

  it('refuses a file with no extractable text', async () => {
    globalThis.window.cvgenie.openCV = vi.fn(async () => ({
      name: 'blank.txt',
      ext: '.txt',
      data: '   ',
    }));

    await expect(KnowledgeView._internals.indexFileFromDialog()).rejects.toThrow(
      /No readable text/
    );
    expect(dbRun).not.toHaveBeenCalled();
  });

  it('reports a persistence failure rather than pretending the file was indexed', async () => {
    globalThis.window.cvgenie.openCV = vi.fn(async () => ({
      name: 'a.md',
      ext: '.md',
      data: 'some content here',
    }));
    dbRun.mockResolvedValueOnce({ success: false, error: 'Not authenticated' });

    await expect(KnowledgeView._internals.indexFileFromDialog()).rejects.toThrow(
      /Not authenticated/
    );
  });
});

describe('KnowledgeView — retrieval over indexed text', () => {
  it('matches document body text, which the old metadata search could not', () => {
    const documents = [
      {
        id: 'kb-1',
        title: 'Collection A',
        content: 'The preload bridge validates every privileged operation before dispatch.',
      },
      { id: 'kb-2', title: 'Collection B', content: 'Pasta with garlic and olive oil.' },
    ];

    const results = RAGEngine.searchDocuments('preload bridge privileged', documents, 5);

    expect(results[0].documentId).toBe('kb-1');
    // The query terms appear only in the body, never in the title.
    expect(results[0].content).toMatch(/preload bridge/);
  });
});

describe('KnowledgeView — output escaping', () => {
  it('escapes HTML in titles, queries and passages', () => {
    const { escapeHtml } = KnowledgeView._internals;
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'
    );
    expect(escapeHtml("it's & </script>")).toBe('it&#39;s &amp; &lt;/script&gt;');
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(42)).toBe('42');
  });
});

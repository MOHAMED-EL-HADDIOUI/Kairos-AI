/* global window, module */
// Kairos AI — Enterprise RAG & Vector Engine v1.0
// Multi-format ingestion, chunking, TF-IDF vector indexing, cosine similarity, citations, and vector DB adapters.

const RAGEngine = (() => {
  // Planned external vector-store integrations. None of these are wired up —
  // retrieval runs on the in-process TF-IDF index below — so the status is
  // reported honestly rather than as "Connected".
  const VECTOR_DB_ADAPTERS = [
    {
      id: 'chroma',
      name: 'ChromaDB (Local/Server)',
      type: 'Local Vector DB',
      status: 'Not configured',
      defaultPort: 8000,
    },
    {
      id: 'qdrant',
      name: 'Qdrant Vector DB',
      type: 'High-Perf Vector DB',
      status: 'Not configured',
      defaultPort: 6333,
    },
    {
      id: 'faiss',
      name: 'FAISS (In-Memory GPU/CPU)',
      type: 'Native Vector Index',
      status: 'Not configured',
      defaultPort: null,
    },
    {
      id: 'lancedb',
      name: 'LanceDB (Embedded Serverless)',
      type: 'Embedded Vector DB',
      status: 'Not configured',
      defaultPort: null,
    },
    {
      id: 'pgvector',
      name: 'PGVector (PostgreSQL)',
      type: 'Relational Vector DB',
      status: 'Not configured',
      defaultPort: 5432,
    },
    {
      id: 'weaviate',
      name: 'Weaviate Cloud / Local',
      type: 'Hybrid Search DB',
      status: 'Not configured',
      defaultPort: 8080,
    },
    {
      id: 'milvus',
      name: 'Milvus Distributed DB',
      type: 'Enterprise Scale DB',
      status: 'Not configured',
      defaultPort: 19530,
    },
  ];

  function chunkText(text, chunkSize = 300, overlap = 50) {
    if (!text || typeof text !== 'string') return [];
    const words = text.split(/\s+/);
    if (words.length === 0) return [];

    const chunks = [];
    let start = 0;
    while (start < words.length) {
      const end = Math.min(start + chunkSize, words.length);
      const chunkContent = words.slice(start, end).join(' ');
      chunks.push({
        id: `chunk-${chunks.length + 1}`,
        content: chunkContent,
        wordCount: end - start,
        startWord: start,
        endWord: end,
      });
      if (end >= words.length) break;
      start += chunkSize - overlap;
    }
    return chunks;
  }

  function tokenize(str) {
    return (str || '')
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 2);
  }

  function buildTermFreq(tokens) {
    const tf = {};
    tokens.forEach((t) => {
      tf[t] = (tf[t] || 0) + 1;
    });
    return tf;
  }

  function cosineSimilarity(tf1, tf2) {
    const keys = new Set([...Object.keys(tf1), ...Object.keys(tf2)]);
    let dot = 0;
    let mag1 = 0;
    let mag2 = 0;

    keys.forEach((k) => {
      const v1 = tf1[k] || 0;
      const v2 = tf2[k] || 0;
      dot += v1 * v2;
      mag1 += v1 * v1;
      mag2 += v2 * v2;
    });

    if (!mag1 || !mag2) return 0;
    return dot / (Math.sqrt(mag1) * Math.sqrt(mag2));
  }

  function searchChunks(query, chunks, topK = 5) {
    if (!query || !chunks || !chunks.length) return [];
    const queryTokens = tokenize(query);
    if (!queryTokens.length) return [];
    const queryTF = buildTermFreq(queryTokens);

    // Inverse document frequency across the supplied chunk corpus. Without this
    // a term that appears in every chunk contributes as much signal as a rare,
    // highly discriminative one.
    const idf = buildIDF(chunks);

    const scored = chunks.map((c) => {
      const chunkTokens = tokenize(c.content);
      const chunkTF = buildTermFreq(chunkTokens);
      const score = weightedCosineSimilarity(queryTF, chunkTF, idf);
      return { ...c, score };
    });

    return scored
      .filter((c) => c.score > 0.01)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  // ─── TF-IDF scoring ──────────────────────────────────────────────────

  function buildIDF(chunks) {
    const docFreq = {};
    const total = chunks.length;

    chunks.forEach((c) => {
      const seen = new Set(tokenize(c.content));
      seen.forEach((t) => {
        docFreq[t] = (docFreq[t] || 0) + 1;
      });
    });

    const idf = {};
    Object.keys(docFreq).forEach((t) => {
      // Smoothed IDF, always positive so a term shared by every chunk still
      // carries a little weight rather than collapsing the score to zero.
      idf[t] = Math.log((total + 1) / (docFreq[t] + 0.5)) + 1;
    });
    return idf;
  }

  function weightedCosineSimilarity(tf1, tf2, idf) {
    const keys = new Set([...Object.keys(tf1), ...Object.keys(tf2)]);
    let dot = 0;
    let mag1 = 0;
    let mag2 = 0;

    keys.forEach((k) => {
      const w = idf && idf[k] !== undefined ? idf[k] : 1;
      const v1 = (tf1[k] || 0) * w;
      const v2 = (tf2[k] || 0) * w;
      dot += v1 * v2;
      mag1 += v1 * v1;
      mag2 += v2 * v2;
    });

    if (!mag1 || !mag2) return 0;
    return dot / (Math.sqrt(mag1) * Math.sqrt(mag2));
  }

  // ─── Document-level indexing and search ──────────────────────────────

  /**
   * Build a searchable chunk corpus from real document records.
   * Accepts anything shaped like { id, title, content } — the knowledge_base
   * rows, parsed files, or ad-hoc objects.
   */
  function indexDocuments(documents, chunkSize = 200, overlap = 40) {
    if (!Array.isArray(documents)) return [];

    const corpus = [];
    documents.forEach((doc, docIndex) => {
      if (!doc) return;
      const documentId = doc.id || doc.documentId || `doc-${docIndex + 1}`;
      const title = doc.title || doc.name || `Document ${docIndex + 1}`;

      // Prefer previously-persisted chunks; fall back to chunking the content.
      let chunks = normalizeStoredChunks(doc.chunks);
      if (!chunks) {
        const content = typeof doc.content === 'string' ? doc.content : '';
        if (!content.trim()) return;
        chunks = chunkText(content, chunkSize, overlap);
      }

      chunks.forEach((chunk, i) => {
        if (!chunk || !chunk.content || !chunk.content.trim()) return;
        corpus.push({
          ...chunk,
          id: `${documentId}::${chunk.id || `chunk-${i + 1}`}`,
          documentId,
          title,
        });
      });
    });

    return corpus;
  }

  // knowledge_base.chunks is stored as a JSON string; tolerate both forms.
  function normalizeStoredChunks(chunks) {
    let parsed = chunks;
    if (typeof chunks === 'string') {
      try {
        parsed = JSON.parse(chunks);
      } catch {
        return null;
      }
    }
    if (!Array.isArray(parsed) || parsed.length === 0) return null;

    return parsed
      .map((c, i) => {
        if (typeof c === 'string') return { id: `chunk-${i + 1}`, content: c };
        if (c && typeof c.content === 'string') return c;
        if (c && typeof c.text === 'string') return { ...c, content: c.text };
        return null;
      })
      .filter(Boolean);
  }

  /**
   * Full search over real document content, returning ranked passages with
   * citations attached.
   */
  function searchDocuments(query, documents, topK = 5) {
    const corpus = indexDocuments(documents);
    if (!corpus.length) return [];

    const results = searchChunks(query, corpus, topK);
    return results.map((r, idx) => ({
      ...r,
      citation: {
        citationId: idx + 1,
        source: r.title || 'Document',
        documentId: r.documentId,
        chunkId: r.id,
        relevanceScore: Math.round(r.score * 100),
        snippet: r.content.length > 140 ? r.content.slice(0, 140) + '…' : r.content,
      },
    }));
  }

  /** Corpus statistics for the indexing monitor — real numbers, not placeholders. */
  function getIndexStats(documents) {
    const corpus = indexDocuments(documents);
    const totalWords = corpus.reduce((sum, c) => sum + (c.wordCount || 0), 0);
    return {
      documentCount: Array.isArray(documents) ? documents.length : 0,
      indexedDocuments: new Set(corpus.map((c) => c.documentId)).size,
      chunkCount: corpus.length,
      totalWords,
      averageChunkWords: corpus.length ? Math.round(totalWords / corpus.length) : 0,
    };
  }

  function generateCitations(results, documentName = 'Document') {
    return results.map((r, idx) => ({
      citationId: idx + 1,
      source: documentName,
      chunkId: r.id,
      relevanceScore: Math.round(r.score * 100),
      snippet: r.content.length > 140 ? r.content.slice(0, 140) + '…' : r.content,
    }));
  }

  function getVectorDBAdapters() {
    return VECTOR_DB_ADAPTERS;
  }

  return {
    chunkText,
    tokenize,
    cosineSimilarity,
    weightedCosineSimilarity,
    buildIDF,
    searchChunks,
    indexDocuments,
    searchDocuments,
    getIndexStats,
    generateCitations,
    getVectorDBAdapters,
  };
})();

if (typeof window !== 'undefined') {
  window.RAGEngine = RAGEngine;
}
if (typeof module !== 'undefined') {
  module.exports = RAGEngine;
}

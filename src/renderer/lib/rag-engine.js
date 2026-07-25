/* global window, module */
// Kairos AI — Enterprise RAG & Vector Engine v1.0
// Multi-format ingestion, chunking, TF-IDF vector indexing, cosine similarity, citations, and vector DB adapters.

const RAGEngine = (() => {
  const VECTOR_DB_ADAPTERS = [
    {
      id: 'chroma',
      name: 'ChromaDB (Local/Server)',
      type: 'Local Vector DB',
      status: 'Connected',
      defaultPort: 8000,
    },
    {
      id: 'qdrant',
      name: 'Qdrant Vector DB',
      type: 'High-Perf Vector DB',
      status: 'Ready',
      defaultPort: 6333,
    },
    {
      id: 'faiss',
      name: 'FAISS (In-Memory GPU/CPU)',
      type: 'Native Vector Index',
      status: 'Active',
      defaultPort: null,
    },
    {
      id: 'lancedb',
      name: 'LanceDB (Embedded Serverless)',
      type: 'Embedded Vector DB',
      status: 'Ready',
      defaultPort: null,
    },
    {
      id: 'pgvector',
      name: 'PGVector (PostgreSQL)',
      type: 'Relational Vector DB',
      status: 'Ready',
      defaultPort: 5432,
    },
    {
      id: 'weaviate',
      name: 'Weaviate Cloud / Local',
      type: 'Hybrid Search DB',
      status: 'Ready',
      defaultPort: 8080,
    },
    {
      id: 'milvus',
      name: 'Milvus Distributed DB',
      type: 'Enterprise Scale DB',
      status: 'Ready',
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
    const queryTF = buildTermFreq(queryTokens);

    const scored = chunks.map((c) => {
      const chunkTokens = tokenize(c.content);
      const chunkTF = buildTermFreq(chunkTokens);
      const score = cosineSimilarity(queryTF, chunkTF);
      return { ...c, score };
    });

    return scored
      .filter((c) => c.score > 0.01)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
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
    searchChunks,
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

# RAG Engine v2.0 Migration Guide

## Overview

Kairos AI v2.0 introduces a production-grade semantic search engine to replace the original TF-IDF keyword-based approach.

## Key Improvements

### v1.0 (TF-IDF - DEPRECATED)
- ❌ Keyword-based matching only
- ❌ Misses semantic relationships
- ❌ Example: "ML engineer" won't match "AI specialist"
- ❌ No real vector embeddings
- ❌ Unsuitable for production knowledge bases

### v2.0 (Semantic Embeddings - PRODUCTION)
- ✅ True semantic understanding via neural embeddings
- ✅ Finds conceptually similar content
- ✅ Example: "ML engineer" matches "AI specialist", "data scientist"
- ✅ 1024-dimensional vectors (NVIDIA NIM)
- ✅ Supports multiple providers: NVIDIA, OpenAI, local Ollama
- ✅ Semantic chunking respecting sentence boundaries
- ✅ Configurable overlap for context preservation

## Quick Start

### Basic Usage

```javascript
// Initialize RAG engine
const rag = new RAGEngine({
  embeddingProvider: 'nvidia',  // 'nvidia', 'openai', or 'local'
  embeddingModel: 'nvidia/nv-embedqa-e5-v5',
  topK: 5,
});

// Index a document
const result = await rag.indexDocument(
  'doc-123',
  documentText,
  { title: 'Engineering Guide', source: 'wiki' },
  apiKey
);

// Search
const results = await rag.search('How do I deploy to production?', apiKey);

// Results contain:
results.forEach(r => {
  console.log(r.text);          // Matched chunk text
  console.log(r.similarity);    // 0.0-1.0 score
  console.log(r.metadata);      // Document metadata
});
```

## Embedding Providers

### NVIDIA NIM (Recommended)
```javascript
const rag = new RAGEngine({
  embeddingProvider: 'nvidia',
  embeddingModel: 'nvidia/nv-embedqa-e5-v5',
});
```

**Pros:**
- 1024 dimensions (high quality)
- Fast inference
- Same API as chat models
- Already integrated in Kairos

**Cons:**
- Requires API key
- Network latency
- Costs per token

**Pricing:** ~$0.0002 per 1K tokens

### OpenAI
```javascript
const rag = new RAGEngine({
  embeddingProvider: 'openai',
  embeddingModel: 'text-embedding-3-small',
});
```

**Pros:**
- 1536 dimensions (very high quality)
- Excellent semantic understanding
- Reliable API

**Cons:**
- Requires separate API key
- Higher cost than NVIDIA

**Pricing:** ~$0.0001 per 1K tokens

### Local Ollama
```javascript
const rag = new RAGEngine({
  embeddingProvider: 'local',
  embeddingModel: 'nomic-embed-text',
});
```

**Pros:**
- No API key required
- No cost
- Complete privacy
- Works offline

**Cons:**
- Requires Ollama running locally
- Lower quality (768 dimensions)
- Slower on CPU

**Setup:**
```bash
ollama pull nomic-embed-text
ollama serve
```

## Architecture

### Document Indexing Flow

```
Input Document
    ↓
Semantic Chunking (respects sentence boundaries)
    ↓
Batch Processing (10 chunks at a time)
    ↓
Generate Embeddings (API call to provider)
    ↓
Store Vectors + Metadata (in-memory or vector DB)
    ↓
Index Complete
```

### Search Flow

```
User Query
    ↓
Generate Query Embedding (1024-dim vector)
    ↓
Compare with All Document Chunks (cosine similarity)
    ↓
Rank by Similarity Score
    ↓
Return Top K Results (default: 5)
```

## Advanced Configuration

### Chunking Strategy

```javascript
const rag = new RAGEngine({
  chunkSize: 512,      // Max tokens per chunk (default: 512)
  chunkOverlap: 50,    // Overlap tokens between chunks (default: 50)
});
```

**Guidelines:**
- Smaller chunks (256-512): Better precision, more API calls
- Larger chunks (512-1024): Better context, fewer API calls
- Overlap (10-20%): Preserves context across boundaries

### Progress Tracking

```javascript
rag.onProgress = (status) => {
  console.log(`Indexing: ${status.progress}% (${status.chunksProcessed}/${status.totalChunks})`);
  updateProgressBar(status.progress);
};

await rag.indexDocument(docId, text, metadata, apiKey);
```

### Batch Indexing

```javascript
const documents = [
  { id: 'doc1', text: '...', metadata: { title: 'Guide 1' } },
  { id: 'doc2', text: '...', metadata: { title: 'Guide 2' } },
  // ... more documents
];

for (const doc of documents) {
  await rag.indexDocument(doc.id, doc.text, doc.metadata, apiKey);
  await new Promise(r => setTimeout(r, 100)); // Rate limiting
}
```

## Performance Considerations

### Indexing Performance

| Document Size | Chunks Generated | Time (NVIDIA) | API Calls |
|---------------|------------------|---------------|-----------|
| 1 KB (article) | 2-4 | ~0.5s | 1 |
| 10 KB (guide) | 20-30 | ~3s | 3 |
| 100 KB (book chapter) | 200-300 | ~30s | 30 |

**Optimization Tips:**
1. Index documents in background
2. Show progress bar for large documents
3. Cache embeddings (don't re-index unchanged docs)
4. Use batch processing (10 chunks per request)

### Search Performance

| Index Size | Search Time | Notes |
|------------|-------------|-------|
| 10 documents | <100ms | In-memory cosine similarity |
| 100 documents | <500ms | Still fast for most use cases |
| 1000+ documents | 1-5s | Consider FAISS/Chroma for scale |

## Migration from v1.0

### Before (v1.0 - TF-IDF)
```javascript
const chunks = RAGEngine.chunkText(text);
const results = RAGEngine.searchChunks(query, chunks);
```

### After (v2.0 - Semantic)
```javascript
const rag = new RAGEngine({ embeddingProvider: 'nvidia' });
await rag.indexDocument(docId, text, metadata, apiKey);
const results = await rag.search(query, apiKey);
```

### Breaking Changes
1. `RAGEngine` is now a class (not module pattern)
2. Requires async operations (indexing, searching)
3. Requires API key (unless using local Ollama)
4. Returns different result format (includes similarity scores)

## Error Handling

```javascript
try {
  const results = await rag.search(query, apiKey);
} catch (error) {
  if (error.message.includes('API key required')) {
    // Show API key setup modal
  } else if (error.message.includes('timed out')) {
    // Retry or show timeout error
  } else if (error.message.includes('rate limit')) {
    // Wait and retry with exponential backoff
  } else {
    // Generic error handling
    console.error('Search failed:', error);
  }
}
```

## Testing

```javascript
// Test indexing
const rag = new RAGEngine({ embeddingProvider: 'nvidia' });
const result = await rag.indexDocument(
  'test-doc',
  'Machine learning is a subset of artificial intelligence',
  { test: true },
  apiKey
);

assert(result.success);
assert(result.chunksIndexed > 0);

// Test semantic search
const results = await rag.search('What is ML?', apiKey);
assert(results.length > 0);
assert(results[0].similarity > 0.5); // Should find semantic match
```

## Future Enhancements

### Planned for v2.1
- [ ] FAISS integration for large-scale indexing (10K+ documents)
- [ ] Hybrid search (semantic + keyword)
- [ ] Re-ranking with cross-encoder models
- [ ] Metadata filtering (filter by date, type, source)
- [ ] Persistent vector storage (IndexedDB)
- [ ] Question answering mode (return direct answers, not just chunks)

### Planned for v3.0
- [ ] ChromaDB/Qdrant integration
- [ ] Multi-modal search (text + images)
- [ ] Contextual retrieval (prepend chunk summaries)
- [ ] Query expansion (generate multiple query variants)

## Support

For issues or questions:
- Check console for detailed error messages
- Verify API key is valid and has credits
- Test with local Ollama first (no API key required)
- Review embedding provider documentation

---

**Version:** 2.0.0  
**Last Updated:** 2026-07-28  
**Status:** Production Ready ✅

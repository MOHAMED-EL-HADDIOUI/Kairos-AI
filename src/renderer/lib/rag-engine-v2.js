/**
 * Kairos AI — Enterprise RAG Engine v2.0
 * Production-grade semantic search with embedding support
 * Supports: NVIDIA NIM embeddings, OpenAI embeddings, local FAISS
 */

class RAGEngineV2 {
  constructor(options = {}) {
    this.embeddingProvider = options.embeddingProvider || 'nvidia';
    this.embeddingModel = options.embeddingModel || 'nvidia/nv-embedqa-e5-v5';
    this.vectorStore = options.vectorStore || 'memory'; // 'memory', 'faiss', 'chroma'
    this.chunkSize = options.chunkSize || 512; // tokens
    this.chunkOverlap = options.chunkOverlap || 50;
    this.topK = options.topK || 5;

    // In-memory vector store for embedded mode
    this.documentVectors = new Map(); // documentId -> { chunks: [], embeddings: [] }
    this.metadata = new Map(); // documentId -> metadata

    // Embedding API configurations
    this.embeddingAPIs = {
      nvidia: {
        url: 'https://integrate.api.nvidia.com/v1/embeddings',
        model: 'nvidia/nv-embedqa-e5-v5',
        dimensions: 1024,
      },
      openai: {
        url: 'https://api.openai.com/v1/embeddings',
        model: 'text-embedding-3-small',
        dimensions: 1536,
      },
      local: {
        url: 'http://localhost:11434/api/embeddings',
        model: 'nomic-embed-text',
        dimensions: 768,
      },
    };
  }

  /**
   * Index a document with semantic embeddings
   * @param {string} documentId - Unique document identifier
   * @param {string} text - Document text content
   * @param {object} metadata - Document metadata (title, source, etc.)
   * @param {string} apiKey - API key for embedding provider
   */
  async indexDocument(documentId, text, metadata = {}, apiKey = null) {
    if (!text || text.length === 0) {
      throw new Error('Document text cannot be empty');
    }

    // Step 1: Semantic chunking
    const chunks = this.semanticChunk(text);

    // Step 2: Generate embeddings for each chunk
    const embeddings = [];
    const batchSize = 10; // Process in batches to avoid rate limits

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      // Documents are embedded as passages; queries use 'query'. Asymmetric
      // retrieval models (nv-embedqa) score poorly if both sides use 'query'.
      const batchEmbeddings = await this.generateEmbeddings(
        batch.map((c) => c.text),
        apiKey,
        'passage'
      );
      embeddings.push(...batchEmbeddings);

      // Progress callback if available
      if (typeof this.onProgress === 'function') {
        this.onProgress({
          documentId,
          progress: Math.min(100, Math.round(((i + batch.length) / chunks.length) * 100)),
          chunksProcessed: i + batch.length,
          totalChunks: chunks.length,
        });
      }
    }

    // Step 3: Store vectors and metadata
    this.documentVectors.set(documentId, {
      chunks,
      embeddings,
      indexedAt: Date.now(),
    });

    this.metadata.set(documentId, {
      ...metadata,
      chunkCount: chunks.length,
      documentId,
    });

    return {
      success: true,
      documentId,
      chunksIndexed: chunks.length,
      dimensions: this.embeddingAPIs[this.embeddingProvider].dimensions,
    };
  }

  /**
   * Semantic search across indexed documents
   * @param {string} query - Search query
   * @param {string} apiKey - API key for embedding provider
   * @param {number} topK - Number of results to return
   * @returns {Array} Top K results with similarity scores
   */
  async search(query, apiKey = null, topK = null) {
    const k = topK || this.topK;

    // Generate query embedding (asymmetric models expect 'query' on this side)
    const [queryEmbedding] = await this.generateEmbeddings([query], apiKey, 'query');

    if (!queryEmbedding) return [];

    // Search across all document chunks
    const results = [];

    for (const [documentId, docData] of this.documentVectors.entries()) {
      const { chunks, embeddings } = docData;
      const metadata = this.metadata.get(documentId);

      for (let i = 0; i < embeddings.length; i++) {
        const similarity = this.cosineSimilarity(queryEmbedding, embeddings[i]);

        results.push({
          documentId,
          chunkIndex: i,
          chunk: chunks[i],
          similarity,
          metadata,
        });
      }
    }

    // Sort by similarity and return top K
    results.sort((a, b) => b.similarity - a.similarity);

    return results.slice(0, k).map((r) => ({
      documentId: r.documentId,
      text: r.chunk.text,
      similarity: r.similarity,
      metadata: r.metadata,
      context: {
        chunkIndex: r.chunkIndex,
        startChar: r.chunk.startChar,
        endChar: r.chunk.endChar,
      },
    }));
  }

  /**
   * Generate embeddings using configured provider
   * @param {Array<string>} texts - Array of text strings to embed
   * @param {string} apiKey - API key
   * @param {'query'|'passage'} inputType - Asymmetric retrieval side
   * @returns {Array<Array<number>>} Array of embedding vectors
   */
  async generateEmbeddings(texts, apiKey, inputType = 'query') {
    const provider = this.embeddingAPIs[this.embeddingProvider];

    if (!provider) {
      throw new Error(`Unknown embedding provider: ${this.embeddingProvider}`);
    }

    if (!apiKey && this.embeddingProvider !== 'local') {
      throw new Error(`API key required for ${this.embeddingProvider}`);
    }

    if (!Array.isArray(texts) || texts.length === 0) return [];

    // Ollama's /api/embeddings takes a single `prompt` per call and has no
    // batch form, so fan the batch out into one request per text.
    if (this.embeddingProvider === 'local') {
      const out = [];
      for (const text of texts) {
        out.push(await this._embedLocal(text, provider));
      }
      return out;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    try {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };

      const body = {
        input: texts,
        model: provider.model,
      };

      if (this.embeddingProvider === 'nvidia') {
        body.input_type = inputType;
      }

      const response = await fetch(provider.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(`Embedding API error: ${error.message || response.statusText}`);
      }

      const data = await response.json();

      if (!data || !Array.isArray(data.data)) {
        throw new Error('Embedding API returned an unexpected payload');
      }

      return data.data.map((item) => item.embedding);
    } catch (error) {
      clearTimeout(timeout);

      if (error.name === 'AbortError') {
        throw new Error('Embedding request timed out', { cause: error });
      }

      throw error;
    }
  }

  /** Single-text embedding against a local Ollama-style endpoint. */
  async _embedLocal(text, provider) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(provider.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: provider.model, prompt: text }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(`Embedding API error: ${error.error || response.statusText}`);
      }

      const data = await response.json();

      // Ollama returns { embedding: [...] }; newer builds return
      // { embeddings: [[...]] }. Precedence matters here — the original
      // `data.embeddings || data.embedding ? [data.embedding] : []` always
      // took data.embedding, yielding [undefined] on newer servers.
      if (Array.isArray(data.embedding)) return data.embedding;
      if (Array.isArray(data.embeddings) && Array.isArray(data.embeddings[0])) {
        return data.embeddings[0];
      }

      throw new Error('Local embedding endpoint returned no embedding vector');
    } catch (error) {
      clearTimeout(timeout);

      if (error.name === 'AbortError') {
        throw new Error('Embedding request timed out', { cause: error });
      }

      throw error;
    }
  }

  /**
   * Semantic chunking that respects sentence and paragraph boundaries
   * @param {string} text - Text to chunk
   * @returns {Array} Array of chunk objects
   */
  semanticChunk(text) {
    const chunks = [];
    const sentences = this.splitIntoSentences(text);

    let currentChunk = [];
    let currentLength = 0;
    let charPosition = 0;

    for (const sentence of sentences) {
      const sentenceLength = this.estimateTokens(sentence);

      if (currentLength + sentenceLength > this.chunkSize && currentChunk.length > 0) {
        // Save current chunk
        const chunkText = currentChunk.join(' ');
        chunks.push({
          text: chunkText,
          startChar: charPosition - chunkText.length,
          endChar: charPosition,
          tokenCount: currentLength,
        });

        // Overlap: keep last few sentences. Guard the zero case — `slice(-0)`
        // is `slice(0)`, which would carry the entire chunk forward and make
        // every subsequent chunk a superset of the last.
        const overlapSentences = Math.floor(currentChunk.length * 0.2); // 20% overlap
        currentChunk = overlapSentences > 0 ? currentChunk.slice(-overlapSentences) : [];
        currentLength = currentChunk.reduce((sum, s) => sum + this.estimateTokens(s), 0);
      }

      currentChunk.push(sentence);
      currentLength += sentenceLength;
      charPosition += sentence.length + 1;
    }

    // Add final chunk
    if (currentChunk.length > 0) {
      const chunkText = currentChunk.join(' ');
      chunks.push({
        text: chunkText,
        startChar: charPosition - chunkText.length,
        endChar: charPosition,
        tokenCount: currentLength,
      });
    }

    return chunks;
  }

  /**
   * Split text into sentences
   * @param {string} text
   * @returns {Array<string>}
   */
  splitIntoSentences(text) {
    // Simple sentence splitter (can be improved with NLP library)
    return text
      .replace(/([.!?])\s+/g, '$1|')
      .split('|')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  /**
   * Estimate token count (rough approximation: 1 token ≈ 4 characters)
   * @param {string} text
   * @returns {number}
   */
  estimateTokens(text) {
    return Math.ceil(text.length / 4);
  }

  /**
   * Cosine similarity between two vectors
   * @param {Array<number>} vec1
   * @param {Array<number>} vec2
   * @returns {number} Similarity score (0-1)
   */
  cosineSimilarity(vec1, vec2) {
    if (vec1.length !== vec2.length) {
      throw new Error('Vector dimensions must match');
    }

    let dotProduct = 0;
    let mag1 = 0;
    let mag2 = 0;

    for (let i = 0; i < vec1.length; i++) {
      dotProduct += vec1[i] * vec2[i];
      mag1 += vec1[i] * vec1[i];
      mag2 += vec2[i] * vec2[i];
    }

    if (mag1 === 0 || mag2 === 0) {
      return 0;
    }

    return dotProduct / (Math.sqrt(mag1) * Math.sqrt(mag2));
  }

  /**
   * Clear all indexed documents
   */
  clearIndex() {
    this.documentVectors.clear();
    this.metadata.clear();
  }

  /**
   * Get index statistics
   */
  getStats() {
    let totalChunks = 0;
    for (const docData of this.documentVectors.values()) {
      totalChunks += docData.chunks.length;
    }

    return {
      documentCount: this.documentVectors.size,
      totalChunks,
      provider: this.embeddingProvider,
      dimensions: this.embeddingAPIs[this.embeddingProvider].dimensions,
    };
  }
}

// Export for both browser and Node.js.
// NOTE: the browser global is deliberately RAGEngineV2 — `window.RAGEngine` is
// the v1 lexical engine that knowledge-view.js depends on, and exporting under
// that name here would clobber it depending on script order.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = RAGEngineV2;
} else if (typeof window !== 'undefined') {
  window.RAGEngineV2 = RAGEngineV2;
}

// Kairos AI — Knowledge Base & RAG View v2.0
// Indexes real document text into the knowledge_base table and runs lexical
// (TF-IDF) retrieval over that content. Every number on this screen is derived
// from the indexed corpus — there are no placeholder statistics.
/* global Store, RAGEngine, CVParser, KairosIcons */

const KairosKnowledgeView = (() => {
  let _activeTab = 'collections';
  let _searchQuery = '';
  let _searchResults = [];
  let _documents = [];
  let _loaded = false;
  let _busy = null; // status string while indexing
  let _error = null;

  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  const TABS = [
    { id: 'collections', label: t('knowledge.tabCollections'), icon: 'library' },
    { id: 'search', label: t('knowledge.tabSearch'), icon: 'search' },
    { id: 'vectordb', label: t('knowledge.tabVectorDb'), icon: 'database' },
    { id: 'indexer', label: t('knowledge.tabIndexer'), icon: 'chart' },
  ];

  const SUPPORTED_FORMATS = [
    { ext: 'PDF', color: '#ef4444' },
    { ext: 'DOCX', color: '#3b82f6' },
    { ext: 'MD', color: '#8b5cf6' },
    { ext: 'JSON', color: '#06b6d4' },
    { ext: 'TXT', color: '#64748b' },
  ];

  const CHUNK_SIZE = 200;
  const CHUNK_OVERLAP = 40;

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ─── Persistence ──────────────────────────────────────────────────────────

  function hasDb() {
    return !!(typeof window !== 'undefined' && window.cvgenie && window.cvgenie.dbQuery);
  }

  /** Load the indexed corpus from knowledge_base. Falls back to the in-memory
   *  store when the DB bridge is unavailable (tests, browser preview). */
  async function loadDocuments() {
    if (!hasDb()) {
      _documents = Store.get('knowledgeBaseDocuments') || [];
      _loaded = true;
      return _documents;
    }

    const userId = Store.getCurrentUserId ? Store.getCurrentUserId() : null;
    const res = await window.cvgenie.dbQuery(
      `SELECT id, title, content, chunks, indexed_at
         FROM knowledge_base
        WHERE user_id = ? AND deleted_at IS NULL
        ORDER BY indexed_at DESC`,
      [userId]
    );

    if (!res || res.success === false) {
      _error = (res && res.error) || t('knowledge.readError');
      _documents = [];
    } else {
      _error = null;
      _documents = res.rows || [];
    }
    _loaded = true;
    return _documents;
  }

  async function persistDocument(doc) {
    Store.set('knowledgeBaseDocuments', [..._documents, doc]);
    if (!hasDb()) return { success: true };

    const userId = Store.getCurrentUserId ? Store.getCurrentUserId() : null;
    return window.cvgenie.dbRun(
      `INSERT INTO knowledge_base (id, user_id, document_id, title, content, chunks)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [doc.id, userId, null, doc.title, doc.content, JSON.stringify(doc.chunks)]
    );
  }

  async function removeDocument(id) {
    _documents = _documents.filter((d) => d.id !== id);
    Store.set('knowledgeBaseDocuments', _documents);
    if (!hasDb()) return { success: true };

    return window.cvgenie.dbRun(
      `UPDATE knowledge_base SET deleted_at = strftime('%s','now') WHERE id = ?`,
      [id]
    );
  }

  // ─── Indexing ─────────────────────────────────────────────────────────────

  /** Read a file through the main-process dialog, extract its text, chunk it,
   *  and persist it. Returns the new document or null if cancelled. */
  async function indexFileFromDialog() {
    if (!window.cvgenie || !window.cvgenie.openCV) {
      throw new Error(t('knowledge.desktopOnly'));
    }

    const file = await window.cvgenie.openCV();
    if (!file) return null;

    let text;
    if (typeof CVParser !== 'undefined' && ['.pdf', '.md', '.json', '.docx'].includes(file.ext)) {
      text = await CVParser.parse(file);
    } else {
      text = file.data;
    }

    if (!text || !String(text).trim()) {
      throw new Error(`No readable text found in ${file.name}.`);
    }

    const content = String(text);
    const chunks = RAGEngine.chunkText(content, CHUNK_SIZE, CHUNK_OVERLAP);
    const doc = {
      id: `kb-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      title: file.name,
      content,
      chunks,
      indexed_at: Math.floor(Date.now() / 1000),
    };

    const result = await persistDocument(doc);
    if (result && result.success === false) {
      throw new Error(result.error || t('knowledge.saveError'));
    }

    _documents = [doc, ..._documents];
    return doc;
  }

  // ─── Rendering ────────────────────────────────────────────────────────────

  function render(container) {
    const stats = RAGEngine.getIndexStats(_documents);

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; height: 100%; padding: var(--sp-4); gap: var(--sp-4);">

        <div style="display: flex; justify-content: space-between; align-items: center; background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3) var(--sp-4);">
          <div>
            <h2 style="font-size: var(--text-lg); font-weight: var(--fw-bold);">${t('knowledge.title')}</h2>
            <p style="font-size: var(--text-xs); color: var(--k-t3);">${t('knowledge.subtitle')}</p>
          </div>
          <div style="display: flex; gap: var(--sp-2); align-items: center;">
            <div style="display: flex; gap: 6px;">
              ${SUPPORTED_FORMATS.map(
                (f) => `
                <span style="padding: 2px 8px; background: ${f.color}22; border: 1px solid ${f.color}66; border-radius: var(--r-full); font-size: 10px; color: ${f.color}; font-weight: var(--fw-bold);">${f.ext}</span>
              `
              ).join('')}
            </div>
            <button id="btn-index-document" class="btn-hub-action" ${_busy ? 'disabled' : ''}>
              ${_busy ? escapeHtml(_busy) : '+ Index Document'}
            </button>
          </div>
        </div>

        ${
          _error
            ? `<div style="background: var(--k-error-dim); border: 1px solid var(--k-error); border-radius: var(--r-md); padding: var(--sp-3); font-size: var(--text-xs); color: var(--k-error);">${escapeHtml(_error)}</div>`
            : ''
        }

        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--sp-3);">
          ${[
            {
              label: t('knowledge.tabCollections'),
              value: stats.indexedDocuments,
              icon: 'document',
              color: 'var(--k-violet)',
            },
            { label: t('knowledge.statsChunks'), value: stats.chunkCount, icon: 'puzzle', color: 'var(--k-gold)' },
            {
              label: t('knowledge.statsWords'),
              value: stats.totalWords,
              icon: 'edit',
              color: 'var(--k-blue)',
            },
            {
              label: t('knowledge.statsRetrieval'),
              value: 'TF-IDF',
              icon: 'search',
              color: 'var(--k-success)',
            },
          ]
            .map(
              (stat) => `
            <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3) var(--sp-4);">
              <div style="font-size: 18px; margin-bottom: 4px;">${KairosIcons.get(stat.icon, 18)}</div>
              <div style="font-size: var(--text-xl); font-weight: var(--fw-black); color: ${stat.color};">${escapeHtml(stat.value)}</div>
              <div style="font-size: var(--text-xs); color: var(--k-t3);">${stat.label}</div>
            </div>
          `
            )
            .join('')}
        </div>

        <div style="display: flex; gap: var(--sp-2); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-2);">
          ${TABS.map(
            (t) => `
            <button class="kb-tab-btn" data-tab="${t.id}" style="display: flex; align-items: center; gap: 6px; padding: 6px var(--sp-3); border-radius: var(--r-sm); border: 1px solid ${_activeTab === t.id ? 'var(--k-violet)' : 'transparent'}; background: ${_activeTab === t.id ? 'var(--k-s3)' : 'transparent'}; color: var(--k-t1); font-size: var(--text-xs); font-weight: var(--fw-medium); cursor: pointer;">
              ${KairosIcons.get(t.icon, 14)} ${t.label}
            </button>
          `
          ).join('')}
        </div>

        <div style="flex: 1; overflow-y: auto;">
          ${renderTabContent(stats)}
        </div>
      </div>
    `;

    bindEvents(container);
  }

  function renderTabContent(stats) {
    switch (_activeTab) {
      case 'collections':
        return renderDocuments();
      case 'search':
        return renderSearch();
      case 'vectordb':
        return renderVectorDB();
      case 'indexer':
        return renderIndexer(stats);
      default:
        return '';
    }
  }

  function renderDocuments() {
    if (!_documents.length) {
      return `
        <div style="text-align: center; padding: var(--sp-8); color: var(--k-t3);">
          <div style="font-size: 48px; margin-bottom: var(--sp-3);">${KairosIcons.get('library', 48)}</div>
          <div>${_loaded ? t('knowledge.emptyDocs') : t('knowledge.loadingKnowledge')}</div>
          ${_loaded ? `<div style="font-size: var(--text-xs); margin-top: var(--sp-2);">${t('knowledge.emptyHint')}</div>` : ''}
        </div>
      `;
    }

    return `
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: var(--sp-4);">
        ${_documents
          .map((doc) => {
            const chunks = RAGEngine.indexDocuments([doc]);
            const words = chunks.reduce((a, c) => a + (c.wordCount || 0), 0);
            return `
          <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); display: flex; flex-direction: column; gap: var(--sp-3);">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: var(--sp-2);">
              <div style="min-width: 0;">
                <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-t1); overflow-wrap: anywhere;">${KairosIcons.get('document', 13)} ${escapeHtml(doc.title)}</div>
                <div style="font-size: var(--text-xs); color: var(--k-t3); margin-top: 2px;">${t('knowledge.docStats').replace('{chunks}', chunks.length).replace('{words}', words)}</div>
              </div>
              <span style="padding: 2px 8px; border-radius: var(--r-full); font-size: 10px; background: var(--k-success-dim); color: var(--k-success); font-weight: var(--fw-bold); white-space: nowrap;">${t('knowledge.indexed')}</span>
            </div>

            <div style="font-size: var(--text-xs); color: var(--k-t3);">
              ${KairosIcons.get('clock', 12)} ${escapeHtml(formatIndexedAt(doc.indexed_at))}
            </div>

            <p style="font-size: var(--text-xs); color: var(--k-t2); line-height: 1.5; margin: 0;">${escapeHtml(snippet(doc.content, 160))}</p>

            <div style="display: flex; gap: var(--sp-2);">
              <button class="kb-remove-doc" data-id="${escapeHtml(doc.id)}" style="flex: 1; padding: 6px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); cursor: pointer; font-size: var(--text-xs);">${t('knowledge.remove')}</button>
            </div>
          </div>
        `;
          })
          .join('')}
      </div>
    `;
  }

  function snippet(text, len) {
    const s = String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
    return s.length > len ? s.slice(0, len) + '…' : s;
  }

  function formatIndexedAt(ts) {
    if (!ts) return t('knowledge.tsRecently');
    const ms = Number(ts) * (Number(ts) > 1e12 ? 1 : 1000);
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? t('knowledge.tsRecently') : `${t('knowledge.tsIndexed').replace('{n}', d.toLocaleString())}`;
  }

  function renderSearch() {
    const empty = !_documents.length;
    return `
      <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
        <div style="display: flex; gap: var(--sp-2);">
          <input id="rag-search-input" type="text" value="${escapeHtml(_searchQuery)}" placeholder="${empty ? 'Index a document first…' : 'Search the text of your indexed documents…'}" ${empty ? 'disabled' : ''} style="flex: 1; padding: 10px var(--sp-4); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); color: var(--k-t1); font-size: var(--text-sm);" />
          <button id="btn-rag-search" ${empty ? 'disabled' : ''} style="padding: 10px var(--sp-4); background: var(--k-violet); color: #fff; border: none; border-radius: var(--r-md); font-weight: var(--fw-semi); cursor: ${empty ? 'not-allowed' : 'pointer'};">${KairosIcons.get('search', 13)} ${t('knowledge.search')}</button>
        </div>

        <div id="rag-results-container" style="display: flex; flex-direction: column; gap: var(--sp-3);">
          ${
            _searchResults.length > 0
              ? _searchResults
                  .map(
                    (r, idx) => `
            <div style="background: var(--k-s1); border: 1px solid ${idx === 0 ? 'var(--k-violet)' : 'var(--k-border)'}; border-radius: var(--r-md); padding: var(--sp-3);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-2); gap: var(--sp-2);">
                <span style="font-size: var(--text-xs); font-weight: var(--fw-bold); color: var(--k-violet-light); overflow-wrap: anywhere;">[${idx + 1}] ${escapeHtml(r.title || t('knowledge.documentLabel'))}</span>
                <span style="font-size: 10px; padding: 2px 8px; background: var(--k-success-dim); border-radius: var(--r-full); color: var(--k-success); white-space: nowrap;">${Math.round(r.score * 100)}% ${t('knowledge.relevance')}</span>
              </div>
              <p style="font-size: var(--text-xs); color: var(--k-t1); line-height: 1.5; margin: 0;">${escapeHtml(r.content)}</p>
            </div>
          `
                  )
                  .join('')
              : `
            <div style="text-align: center; padding: var(--sp-8); color: var(--k-t3);">
              <div style="font-size: 48px; margin-bottom: var(--sp-3);">${KairosIcons.get('search', 48)}</div>
              <div>${
                empty
                  ? t('knowledge.nothingIndexed')
                  : _searchQuery
                    ? t('knowledge.noPassages')
                    : t('knowledge.searchHint')
              }</div>
            </div>
          `
          }
        </div>
      </div>
    `;
  }

  function renderVectorDB() {
    const adapters =
      typeof RAGEngine !== 'undefined' && RAGEngine.getVectorDBAdapters
        ? RAGEngine.getVectorDBAdapters()
        : [];
    return `
      <div>
        <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">${t('knowledge.adapterRegistry')}</h3>
        <p style="font-size: var(--text-xs); color: var(--k-t3); margin-bottom: var(--sp-4);">
          ${t('knowledge.adapterHint')}
        </p>
        <div style="display: flex; flex-direction: column; gap: var(--sp-3);">
          ${adapters
            .map(
              (db) => `
            <div style="display: flex; align-items: center; justify-content: space-between; padding: var(--sp-3) var(--sp-4); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); gap: var(--sp-3);">
              <div>
                <div style="font-weight: var(--fw-semi); font-size: var(--text-sm); color: var(--k-t1);">${KairosIcons.get('database', 13)} ${escapeHtml(db.name)}</div>
                <div style="font-size: var(--text-xs); color: var(--k-t3);">${escapeHtml(db.type)} ${db.defaultPort ? `· ${t('knowledge.port').replace('{n}', escapeHtml(db.defaultPort))}` : t('knowledge.embedded')}</div>
              </div>
              <span style="padding: 2px 8px; border-radius: var(--r-full); font-size: 10px; background: var(--k-s2); color: var(--k-t3); font-weight: var(--fw-bold); white-space: nowrap;">${escapeHtml(db.status === 'Not configured' ? t('knowledge.notConfigured') : db.status)}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function renderIndexer(stats) {
    const rows = [
      { label: t('knowledge.statsDocsIndexed'), value: stats.indexedDocuments },
      { label: t('knowledge.statsTotalChunks'), value: stats.chunkCount },
      { label: t('knowledge.statsTotalWords'), value: stats.totalWords },
      { label: t('knowledge.statsAvgChunk'), value: `${t('knowledge.chunkWords').replace('{n}', stats.averageChunkWords)}` },
      { label: t('knowledge.chunking'), value: `${t('knowledge.chunkingValue').replace('{n}', CHUNK_SIZE).replace('{m}', CHUNK_OVERLAP)}` },
      { label: t('knowledge.scoring'), value: t('knowledge.scoringValue') },
      {
        label: t('knowledge.storage'),
        value: hasDb() ? t('knowledge.storageSqlite') : t('knowledge.storageMemory'),
      },
    ];

    return `
      <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
        <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">${t('knowledge.indexingMonitor')}</h3>
        <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); max-width: 560px;">
          ${rows
            .map(
              (s) => `
            <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--k-border-subtle); font-size: var(--text-xs); gap: var(--sp-3);">
              <span style="color: var(--k-t3);">${s.label}</span>
              <span style="color: var(--k-t1); font-weight: var(--fw-medium);">${escapeHtml(s.value)}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  // ─── Events ───────────────────────────────────────────────────────────────

  function toast(message, kind = 'info') {
    const tc = document.querySelector('#toast-container');
    if (!tc) return;
    const t = document.createElement('div');
    t.className = `toast toast-${kind}`;
    t.textContent = message;
    tc.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  function bindEvents(container) {
    container.querySelectorAll('.kb-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeTab = btn.dataset.tab;
        render(container);
      });
    });

    const btnSearch = container.querySelector('#btn-rag-search');
    const searchInput = container.querySelector('#rag-search-input');
    if (btnSearch && searchInput) {
      const runSearch = () => {
        _searchQuery = searchInput.value.trim();
        // Search the real indexed text, not collection names.
        _searchResults = _searchQuery ? RAGEngine.searchDocuments(_searchQuery, _documents, 8) : [];
        render(container);
      };
      btnSearch.addEventListener('click', runSearch);
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') runSearch();
      });
    }

    container.querySelectorAll('.kb-remove-doc').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        try {
          await removeDocument(id);
          _searchResults = _searchResults.filter((r) => r.documentId !== id);
          render(container);
        } catch (e) {
          _error = e.message;
          render(container);
        }
      });
    });

    const btnIndex = container.querySelector('#btn-index-document');
    if (btnIndex) {
      btnIndex.addEventListener('click', async () => {
        if (_busy) return;
        _busy = 'Indexing…';
        _error = null;
        render(container);
        try {
          const doc = await indexFileFromDialog();
          _busy = null;
          render(container);
          if (doc) toast(`Indexed ${doc.title} (${doc.chunks.length} chunks).`, 'success');
        } catch (e) {
          _busy = null;
          _error = e.message;
          render(container);
          toast(e.message, 'error');
        }
      });
    }
  }

  /** Entry point: paint immediately, then refresh once the corpus is loaded. */
  function mount(container) {
    render(container);
    if (_loaded) return;
    loadDocuments()
      .catch((e) => {
        _error = e.message;
        _loaded = true;
      })
      .finally(() => {
        if (container.isConnected) render(container);
      });
  }

  return {
    render: mount,
    // Exposed for tests.
    _internals: { loadDocuments, indexFileFromDialog, escapeHtml },
  };
})();

if (typeof window !== 'undefined') {
  window.KairosKnowledgeView = { render: (c) => KairosKnowledgeView.render(c) };
}
if (typeof module !== 'undefined') {
  module.exports = KairosKnowledgeView;
}

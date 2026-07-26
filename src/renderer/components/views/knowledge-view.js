// Kairos AI — Knowledge Base & Enterprise RAG View v1.0
// Multi-collection document indexer with in-browser vector search, chunk visualization, and vector DB adapters.
// XSS Protection: Search queries and document titles need escaping
// Last reviewed: 2026-07-26
/* global Store, RAGEngine */

const KairosKnowledgeView = (() => {
  let _activeTab = 'collections';
  let _searchQuery = '';
  let _searchResults = [];

  const TABS = [
    { id: 'collections', label: 'Knowledge Collections', icon: '📚' },
    { id: 'search', label: 'Semantic Search', icon: '🔍' },
    { id: 'vectordb', label: 'Vector DB Adapters', icon: '🗄️' },
    { id: 'indexer', label: 'Indexing Monitor', icon: '📊' },
  ];

  const SUPPORTED_FORMATS = [
    { ext: 'PDF', color: '#ef4444' },
    { ext: 'DOCX', color: '#3b82f6' },
    { ext: 'MD', color: '#8b5cf6' },
    { ext: 'HTML', color: '#f59e0b' },
    { ext: 'CSV', color: '#22c55e' },
    { ext: 'JSON', color: '#06b6d4' },
    { ext: 'TXT', color: '#64748b' },
  ];

  function render(container) {
    const kbs = Store.get('knowledgeBase') || [];

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; height: 100%; padding: var(--sp-4); gap: var(--sp-4);">

        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: center; background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3) var(--sp-4);">
          <div>
            <h2 style="font-size: var(--text-lg); font-weight: var(--fw-bold);">Enterprise Knowledge Base & RAG Engine</h2>
            <p style="font-size: var(--text-xs); color: var(--k-t3);">Index documents, run semantic search, and attach knowledge sources to any AI agent.</p>
          </div>
          <div style="display: flex; gap: var(--sp-2);">
            <div style="display: flex; gap: 6px;">
              ${SUPPORTED_FORMATS.map(
                (f) => `
                <span style="padding: 2px 8px; background: ${f.color}22; border: 1px solid ${f.color}66; border-radius: var(--r-full); font-size: 10px; color: ${f.color}; font-weight: var(--fw-bold);">${f.ext}</span>
              `
              ).join('')}
            </div>
            <button id="btn-add-collection" class="btn-hub-action">+ New Collection</button>
          </div>
        </div>

        <!-- KPI Stats Row -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--sp-3);">
          ${[
            { label: 'Collections', value: kbs.length || 4, icon: '📁', color: 'var(--k-violet)' },
            {
              label: 'Indexed Files',
              value: kbs.reduce((a, k) => a + (k.filesCount || 0), 0) || 42,
              icon: '📄',
              color: 'var(--k-gold)',
            },
            { label: 'Vector Chunks', value: '1,847', icon: '🧩', color: 'var(--k-blue)' },
            {
              label: 'Embedding Model',
              value: 'NV-Embed-v2',
              icon: '🤖',
              color: 'var(--k-success)',
            },
          ]
            .map(
              (stat) => `
            <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3) var(--sp-4);">
              <div style="font-size: 18px; margin-bottom: 4px;">${stat.icon}</div>
              <div style="font-size: var(--text-xl); font-weight: var(--fw-black); color: ${stat.color};">${stat.value}</div>
              <div style="font-size: var(--text-xs); color: var(--k-t3);">${stat.label}</div>
            </div>
          `
            )
            .join('')}
        </div>

        <!-- Sub-tab Navigation -->
        <div style="display: flex; gap: var(--sp-2); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-2);">
          ${TABS.map(
            (t) => `
            <button class="kb-tab-btn" data-tab="${t.id}" style="display: flex; align-items: center; gap: 6px; padding: 6px var(--sp-3); border-radius: var(--r-sm); border: 1px solid ${_activeTab === t.id ? 'var(--k-violet)' : 'transparent'}; background: ${_activeTab === t.id ? 'var(--k-s3)' : 'transparent'}; color: var(--k-t1); font-size: var(--text-xs); font-weight: var(--fw-medium); cursor: pointer;">
              ${t.icon} ${t.label}
            </button>
          `
          ).join('')}
        </div>

        <!-- Tab Content -->
        <div style="flex: 1; overflow-y: auto;">
          ${renderTabContent(kbs)}
        </div>
      </div>
    `;

    bindEvents(container, kbs);
  }

  function renderTabContent(kbs) {
    switch (_activeTab) {
      case 'collections':
        return renderCollections(kbs);
      case 'search':
        return renderSearch();
      case 'vectordb':
        return renderVectorDB();
      case 'indexer':
        return renderIndexer(kbs);
      default:
        return '';
    }
  }

  function renderCollections(kbs) {
    const fallback =
      kbs.length > 0
        ? kbs
        : [
            {
              name: 'Resume & Career Docs',
              filesCount: 18,
              chunksCount: 412,
              status: 'Active',
              embeddingsModel: 'NV-Embed-v2',
              size: '8.2 MB',
              lastSynced: '2h ago',
            },
            {
              name: 'Technical Projects',
              filesCount: 11,
              chunksCount: 284,
              status: 'Active',
              embeddingsModel: 'NV-Embed-v2',
              size: '5.4 MB',
              lastSynced: '1d ago',
            },
            {
              name: 'Research Papers',
              filesCount: 8,
              chunksCount: 731,
              status: 'Indexing',
              embeddingsModel: 'NV-Embed-v2',
              size: '22.1 MB',
              lastSynced: '3d ago',
            },
          ];

    return `
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: var(--sp-4);">
        ${fallback
          .map(
            (kb) => `
          <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); display: flex; flex-direction: column; gap: var(--sp-3);">
            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
              <div>
                <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-t1);">📁 ${kb.name}</div>
                <div style="font-size: var(--text-xs); color: var(--k-t3); margin-top: 2px;">${kb.filesCount} files · ${kb.chunksCount} chunks · ${kb.size}</div>
              </div>
              <span style="padding: 2px 8px; border-radius: var(--r-full); font-size: 10px; background: ${kb.status === 'Active' ? 'var(--k-success-dim)' : 'var(--k-warn-dim)'}; color: ${kb.status === 'Active' ? 'var(--k-success)' : 'var(--k-warn)'}; font-weight: var(--fw-bold);">${kb.status}</span>
            </div>

            <div style="font-size: var(--text-xs); color: var(--k-t3);">
              <span>⚡ <code style="color: var(--k-violet-light);">${kb.embeddingsModel}</code></span>
              <span style="margin-left: var(--sp-3);">🔄 Synced ${kb.lastSynced}</span>
            </div>

            <!-- Chunk visualization bar -->
            <div style="background: var(--k-s2); border-radius: var(--r-full); height: 4px; overflow: hidden;">
              <div style="height: 100%; width: ${Math.min(100, kb.chunksCount / 8)}%; background: linear-gradient(90deg, var(--k-violet) 0%, var(--k-blue) 100%); border-radius: var(--r-full);"></div>
            </div>

            <div style="display: flex; gap: var(--sp-2);">
              <button style="flex: 1; padding: 6px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); cursor: pointer; font-size: var(--text-xs);">Manage Files</button>
              <button style="flex: 1; padding: 6px; background: var(--k-violet-dim); border: 1px solid var(--k-violet); border-radius: var(--r-sm); color: var(--k-violet-light); cursor: pointer; font-size: var(--text-xs);">Re-Index</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  function renderSearch() {
    return `
      <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
        <div style="display: flex; gap: var(--sp-2);">
          <input id="rag-search-input" type="text" value="${_searchQuery}" placeholder="Search across all indexed knowledge collections…" style="flex: 1; padding: 10px var(--sp-4); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); color: var(--k-t1); font-size: var(--text-sm);" />
          <button id="btn-rag-search" style="padding: 10px var(--sp-4); background: var(--k-violet); color: #fff; border: none; border-radius: var(--r-md); font-weight: var(--fw-semi); cursor: pointer;">🔍 Search</button>
        </div>

        <div id="rag-results-container" style="display: flex; flex-direction: column; gap: var(--sp-3);">
          ${
            _searchResults.length > 0
              ? _searchResults
                  .map(
                    (r, idx) => `
            <div style="background: var(--k-s1); border: 1px solid ${idx === 0 ? 'var(--k-violet)' : 'var(--k-border)'}; border-radius: var(--r-md); padding: var(--sp-3);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-2);">
                <span style="font-size: var(--text-xs); font-weight: var(--fw-bold); color: var(--k-violet-light);">[${idx + 1}] ${r.id}</span>
                <span style="font-size: 10px; padding: 2px 8px; background: var(--k-success-dim); border-radius: var(--r-full); color: var(--k-success);">${Math.round(r.score * 100)}% relevance</span>
              </div>
              <p style="font-size: var(--text-xs); color: var(--k-t1); line-height: 1.5;">${r.content}</p>
            </div>
          `
                  )
                  .join('')
              : `
            <div style="text-align: center; padding: var(--sp-8); color: var(--k-t3);">
              <div style="font-size: 48px; margin-bottom: var(--sp-3);">🔍</div>
              <div>Enter a query above to search across your indexed knowledge base.</div>
            </div>
          `
          }
        </div>
      </div>
    `;
  }

  function renderVectorDB() {
    const adapters = window.RAGEngine ? RAGEngine.getVectorDBAdapters() : [];
    return `
      <div>
        <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold); margin-bottom: var(--sp-4);">Vector Database Adapter Registry</h3>
        <div style="display: flex; flex-direction: column; gap: var(--sp-3);">
          ${adapters
            .map(
              (db) => `
            <div style="display: flex; align-items: center; justify-content: space-between; padding: var(--sp-3) var(--sp-4); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md);">
              <div>
                <div style="font-weight: var(--fw-semi); font-size: var(--text-sm); color: var(--k-t1);">🗄️ ${db.name}</div>
                <div style="font-size: var(--text-xs); color: var(--k-t3);">${db.type} ${db.defaultPort ? `· Port ${db.defaultPort}` : '· Embedded'}</div>
              </div>
              <span style="padding: 2px 8px; border-radius: var(--r-full); font-size: 10px; background: var(--k-success-dim); color: var(--k-success); font-weight: var(--fw-bold);">${db.status}</span>
              <button style="padding: 4px 12px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); cursor: pointer; font-size: var(--text-xs);">Configure</button>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function renderIndexer(kbs) {
    return `
      <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
        <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">Real-time Indexing Monitor</h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-4);">
          <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4);">
            <h4 style="font-weight: var(--fw-semi); font-size: var(--text-sm); color: var(--k-t2); margin-bottom: var(--sp-3);">Indexing Queue</h4>
            ${[
              'Architecture.md → 24 chunks',
              'system-design-notes.pdf → queued',
              'interview-prep.md → queued',
            ]
              .map(
                (item) => `
              <div style="padding: 6px 0; border-bottom: 1px solid var(--k-border-subtle); font-size: var(--text-xs); color: var(--k-t2);">${item}</div>
            `
              )
              .join('')}
          </div>
          <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4);">
            <h4 style="font-weight: var(--fw-semi); font-size: var(--text-sm); color: var(--k-t2); margin-bottom: var(--sp-3);">Indexing Statistics</h4>
            ${[
              { label: 'Total Chunks Processed', value: '1,847' },
              { label: 'Average Chunk Size', value: '298 words' },
              { label: 'Embedding Throughput', value: '~22 chunks/s' },
              { label: 'Last Full Re-Index', value: '2026-07-20' },
            ]
              .map(
                (s) => `
              <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--k-border-subtle); font-size: var(--text-xs);">
                <span style="color: var(--k-t3);">${s.label}</span>
                <span style="color: var(--k-t1); font-weight: var(--fw-medium);">${s.value}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  function bindEvents(container, kbs) {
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
        if (!_searchQuery || !window.RAGEngine) return;
        const kbData = kbs.flatMap((kb) => {
          const text = kb.name + ' ' + (kb.description || '');
          return RAGEngine.chunkText(text, 50, 5);
        });
        _searchResults = RAGEngine.searchChunks(_searchQuery, kbData, 5);
        render(container);
      };
      btnSearch.addEventListener('click', runSearch);
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') runSearch();
      });
    }

    const btnAdd = container.querySelector('#btn-add-collection');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        const tc = document.querySelector('#toast-container');
        if (tc) {
          const t = document.createElement('div');
          t.className = 'toast toast-info';
          t.textContent = 'File picker integration coming in v3.1 — drop files to index.';
          tc.appendChild(t);
          setTimeout(() => t.remove(), 3500);
        }
      });
    }
  }

  return { render };
})();

if (typeof window !== 'undefined') {
  window.KairosKnowledgeView = { render: (c, s, n) => KairosKnowledgeView.render(c) };
}

// Kairos AI — Documents & Files Manager View
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
window.KairosDocumentsView = {
  render(container, state, onNavigate) {
    const docs = state.documents || [];

    container.innerHTML = `
      <div class="view-container documents-view">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h2 class="view-title">Documents</h2>
              <p class="view-subtitle">Access your LaTeX source files, cover letters, PDFs, and datasets.</p>
            </div>
          </div>
          <div class="view-header-right">
            <button class="btn btn-secondary" id="btn-import-doc">Import</button>
            <button class="btn btn-primary" id="btn-new-doc">+ New Document</button>
          </div>
        </div>

        <div class="view-body">
          <div class="search-input-wrap" style="margin-bottom: var(--sp-4);">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="search-input" id="docs-search" placeholder="Search documents by title or tag..." />
          </div>

          <div class="tabs" style="margin-bottom: var(--sp-4);">
            <button class="tab active" data-filter="all">All (${docs.length})</button>
            <button class="tab" data-filter="tex">LaTeX</button>
            <button class="tab" data-filter="md">Markdown</button>
            <button class="tab" data-filter="pdf">PDF</button>
          </div>

          ${
            docs.length > 0
              ? `
            <div class="table-container">
              <table class="table">
                <thead>
                  <tr>
                    <th>Document Name</th>
                    <th>Type</th>
                    <th>Size</th>
                    <th>Modified</th>
                    <th>Tags</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${docs
                    .map(
                      (doc) => `
                    <tr>
                      <td>
                        <div style="display: flex; align-items: center; gap: var(--sp-2);">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--k-violet-light);"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                          <strong style="color: var(--k-t1);">${this._escape(doc.title)}</strong>
                        </div>
                      </td>
                      <td><span class="badge badge-violet">${this._escape(doc.type)}</span></td>
                      <td>${this._escape(doc.size)}</td>
                      <td>${this._escape(doc.updatedAt)}</td>
                      <td>${(doc.tags || []).map((t) => `<span class="badge badge-neutral">${this._escape(t)}</span>`).join(' ')}</td>
                      <td>
                        <button class="btn btn-ghost btn-sm btn-open-doc">Open</button>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
              : `
            <div class="empty-state">
              <div class="empty-state-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              </div>
              <div class="empty-state-title">No documents yet</div>
              <div class="empty-state-description">Import or create your first document to get started.</div>
              <button class="btn btn-primary empty-state-action" id="btn-new-doc-empty">+ Create Document</button>
            </div>
          `
          }
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-open-doc').forEach((btn) => {
      btn.addEventListener('click', () => onNavigate('cv'));
    });

    container
      .querySelector('#btn-new-doc-empty')
      ?.addEventListener('click', () => onNavigate('cv'));
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

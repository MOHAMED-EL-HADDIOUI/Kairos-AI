// Kairos AI — Documents & Files Manager View
window.KairosDocumentsView = {
  render(container, state, onNavigate) {
    const docs = state.documents || [];

    container.innerHTML = `
      <div class="view-container documents-view">
        <div class="view-header">
          <div>
            <h2>Documents & File Repository</h2>
            <p>Access your stored LaTeX source files, cover letter drafts, exported PDFs, and JSON datasets.</p>
          </div>
          <div class="docs-header-actions">
            <button class="btn btn-secondary" id="btn-import-doc">Import Document</button>
            <button class="btn btn-primary" id="btn-new-doc">+ Create Blank Document</button>
          </div>
        </div>

        <div class="docs-toolbar">
          <input type="text" class="text-input" id="docs-search" placeholder="Search documents by title or tag..." />
          <div class="docs-filter-tabs">
            <button class="tab-chip active">All Files (${docs.length})</button>
            <button class="tab-chip">LaTeX (.tex)</button>
            <button class="tab-chip">Markdown (.md)</button>
            <button class="tab-chip">PDF Exports</button>
          </div>
        </div>

        <div class="docs-table-wrap">
          <table class="docs-table">
            <thead>
              <tr>
                <th>Document Name</th>
                <th>Type</th>
                <th>Size</th>
                <th>Last Modified</th>
                <th>Tags</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${docs
                .map(
                  (doc) => `
                <tr>
                  <td class="doc-name-cell">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <strong>${this._escape(doc.title)}</strong>
                  </td>
                  <td><span class="badge badge-sm">${doc.type}</span></td>
                  <td>${doc.size}</td>
                  <td>${doc.updatedAt}</td>
                  <td>${(doc.tags || []).map((t) => `<span class="job-tag">${t}</span>`).join(' ')}</td>
                  <td>
                    <button class="btn btn-secondary btn-xs btn-open-doc">Open in Editor</button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-open-doc').forEach((btn) => {
      btn.addEventListener('click', () => onNavigate('cv'));
    });
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

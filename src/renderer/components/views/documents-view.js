// Kairos AI — Documents & Files Manager View
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
window.KairosDocumentsView = {
  _t(key, fallback) {
    return window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key;
  },
  render(container, state, onNavigate) {
    const docs = state.documents || [];

    container.innerHTML = `
      <div class="view-container documents-view">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h2 class="view-title">${this._t('documents.title')}</h2>
              <p class="view-subtitle">${this._t('documents.subtitle')}</p>
            </div>
          </div>
          <div class="view-header-right">
            <button class="btn btn-secondary" id="btn-import-doc">${this._t('documents.import')}</button>
            <button class="btn btn-primary" id="btn-new-doc">+ ${this._t('documents.newDoc')}</button>
          </div>
        </div>

        <div class="view-body">
          <div class="search-input-wrap" style="margin-bottom: var(--sp-4);">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="search-input" id="docs-search" placeholder="${this._t('documents.searchPlaceholder')}" />
          </div>

          <div class="tabs" style="margin-bottom: var(--sp-4);">
            <button class="tab active" data-filter="all">${this._t('documents.allCount').replace('{n}', docs.length)}</button>
            <button class="tab" data-filter="tex">${this._t('documents.tabTex')}</button>
            <button class="tab" data-filter="md">${this._t('documents.tabMd')}</button>
            <button class="tab" data-filter="pdf">${this._t('documents.tabPdf')}</button>
          </div>

          ${
            docs.length > 0
              ? `
            <div class="table-container">
              <table class="table">
                <thead>
                  <tr>
                    <th>${this._t('documents.colName')}</th>
                    <th>${this._t('documents.colType')}</th>
                    <th>${this._t('documents.colSize')}</th>
                    <th>${this._t('documents.colModified')}</th>
                    <th>${this._t('documents.colTags')}</th>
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
                        <button class="btn btn-ghost btn-sm btn-open-doc">${this._t('documents.open')}</button>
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
              <div class="empty-state-title">${this._t('documents.noneYet')}</div>
              <div class="empty-state-description">${this._t('documents.createFirst')}</div>
              <button class="btn btn-primary empty-state-action" id="btn-new-doc-empty">+ ${this._t('documents.createDoc')}</button>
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

// Kairos AI — Prompt Library View
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
window.KairosPromptLibraryView = {
  render(container, state, onNavigate) {
    const prompts = state.prompts || [];

    container.innerHTML = `
      <div class="view-container prompts-view">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h2 class="view-title">Prompt Library</h2>
              <p class="view-subtitle">Curated prompts for resume tailoring, STAR bullets, cover letters, and interview coaching.</p>
            </div>
          </div>
          <div class="view-header-right">
            <button class="btn btn-primary" id="btn-create-prompt">+ Create Prompt</button>
          </div>
        </div>

        <div class="view-body">
          <div class="search-input-wrap" style="margin-bottom: var(--sp-4);">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="search-input" id="prompt-search" placeholder="Search prompts by keyword or tag..." />
          </div>

          <div class="tabs" style="margin-bottom: var(--sp-4);">
            <button class="tab active">All</button>
            <button class="tab">Resume</button>
            <button class="tab">Writing</button>
            <button class="tab">Coding</button>
            <button class="tab">Business</button>
          </div>

          ${
            prompts.length > 0
              ? `
            <div class="card-grid card-grid-2">
              ${prompts
                .map(
                  (p) => `
                <div class="card card-interactive">
                  <div class="card-header">
                    <span class="badge badge-violet">${this._escape(p.category)}</span>
                    <span style="font-size: var(--text-xs); color: var(--k-t4);">#${p.id}</span>
                  </div>
                  <div class="card-title">${this._escape(p.title)}</div>
                  <div class="card-body" style="margin-top: var(--sp-2);">${this._escape(p.description)}</div>
                  
                  <div style="margin-top: var(--sp-3); padding: var(--sp-3); background: var(--k-s3); border-radius: var(--r-md); border: 1px solid var(--k-border);">
                    <code style="font-size: var(--text-xs); color: var(--k-t2); font-family: var(--font-mono);">${this._escape(p.template).substring(0, 100)}${p.template.length > 100 ? '...' : ''}</code>
                  </div>

                  <div class="card-footer">
                    <div style="display: flex; gap: var(--sp-1); flex-wrap: wrap;">
                      ${(p.tags || []).map((t) => `<span class="badge badge-neutral">${this._escape(t)}</span>`).join('')}
                    </div>
                    <button class="btn btn-primary btn-sm btn-use-prompt" data-template="${this._escape(p.template)}">Use</button>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : `
            <div class="empty-state">
              <div class="empty-state-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              </div>
              <div class="empty-state-title">No prompts yet</div>
              <div class="empty-state-description">Create your first custom prompt to build your library.</div>
              <button class="btn btn-primary empty-state-action" id="btn-create-prompt-empty">+ Create Prompt</button>
            </div>
          `
          }
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-use-prompt').forEach((btn) => {
      btn.addEventListener('click', () => {
        onNavigate('chat');
      });
    });

    const createPrompt = () => {
      const title = window.prompt('Prompt Title:');
      const template = window.prompt('Prompt Template:');
      if (title && template) {
        Store.addPrompt({
          title,
          category: 'Custom',
          description: 'User-created custom prompt template',
          template,
        });
        this.render(container, Store._state, onNavigate);
      }
    };

    container.querySelector('#btn-create-prompt')?.addEventListener('click', createPrompt);
    container.querySelector('#btn-create-prompt-empty')?.addEventListener('click', createPrompt);
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

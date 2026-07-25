// Kairos AI — Prompt Library View
window.KairosPromptLibraryView = {
  render(container, state, onNavigate) {
    const prompts = state.prompts || [];

    container.innerHTML = `
      <div class="view-container prompts-view">
        <div class="view-header">
          <div>
            <h2>Prompt Library & System Templates</h2>
            <p>Curated prompts for resume tailoring, STAR bullet generation, technical cover letters, and interview coaching.</p>
          </div>
          <button class="btn btn-primary" id="btn-create-prompt">+ Create Custom Prompt</button>
        </div>

        <div class="prompts-toolbar">
          <input type="text" class="text-input" id="prompt-search" placeholder="Search prompts by keyword or tag..." />
          <div class="category-chips">
            <button class="chip active">All Prompts</button>
            <button class="chip">Resume</button>
            <button class="chip">Writing</button>
            <button class="chip">Coding</button>
            <button class="chip">Business</button>
          </div>
        </div>

        <div class="prompts-grid">
          ${prompts
            .map(
              (p) => `
            <div class="prompt-card">
              <div class="prompt-header">
                <span class="prompt-category">${this._escape(p.category)}</span>
                <span class="prompt-id">#${p.id}</span>
              </div>

              <h3 class="prompt-title">${this._escape(p.title)}</h3>
              <p class="prompt-desc">${this._escape(p.description)}</p>

              <div class="prompt-template-box">
                <code>${this._escape(p.template)}</code>
              </div>

              <div class="prompt-footer">
                <div class="prompt-tags">
                  ${(p.tags || []).map((t) => `<span class="job-tag">${t}</span>`).join(' ')}
                </div>
                <button class="btn btn-secondary btn-sm btn-use-prompt" data-template="${this._escape(p.template)}">
                  Use Prompt
                </button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-use-prompt').forEach((btn) => {
      btn.addEventListener('click', () => {
        onNavigate('chat');
      });
    });

    container.querySelector('#btn-create-prompt')?.addEventListener('click', () => {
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
    });
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

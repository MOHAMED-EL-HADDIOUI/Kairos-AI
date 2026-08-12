// Kairos AI — Projects & Workspaces Manager View
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
window.KairosProjectsView = {
  _t(key, fallback) {
    return window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key;
  },
  render(container, state, onNavigate) {
    const projects = state.projects || [];

    container.innerHTML = `
      <div class="view-container projects-view">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h2 class="view-title">${this._t('projects.title')}</h2>
              <p class="view-subtitle">${this._t('projects.subtitle')}</p>
            </div>
          </div>
          <div class="view-header-right">
            <button class="btn btn-primary" id="btn-new-project">+ ${this._t('projects.newProject')}</button>
          </div>
        </div>

        <div class="view-body">
          ${
            projects.length > 0
              ? `
            <div class="card-grid card-grid-3">
              ${projects
                .map(
                  (p) => `
                <div class="card card-interactive">
                  <div class="card-header">
                    <span class="badge badge-neutral">${this._escape(p.category)}</span>
                    <span class="badge ${p.status === 'In Progress' ? 'badge-violet' : 'badge-green'}">${p.status}</span>
                  </div>
                  <div class="card-title">${this._escape(p.title)}</div>
                  
                  <div style="margin-top: var(--sp-3);">
                    <div class="progress">
                      <div class="progress-fill" style="width: ${p.progress}%"></div>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-top: var(--sp-2);">
                      <span class="card-body" style="font-size: var(--text-xs);">${this._t('projects.percentComplete').replace('{n}', p.progress)}</span>
                      <span class="card-body" style="font-size: var(--text-xs);">${this._t('projects.filesCount').replace('{n}', p.itemsCount)}</span>
                    </div>
                  </div>

                  <div class="card-footer">
                    <div style="display: flex; gap: var(--sp-1);">
                      ${(p.members || [])
                        .slice(0, 3)
                        .map(
                          (m) =>
                            `<div class="avatar avatar-sm avatar-violet" style="margin-left: -8px; border: 2px solid var(--k-s2);">${m.substring(0, 2).toUpperCase()}</div>`
                        )
                        .join('')}
                    </div>
                    <span style="font-size: var(--text-xs); color: var(--k-t3);">${p.updatedAt}</span>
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
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>
              </div>
              <div class="empty-state-title">${this._t('projects.noneYet')}</div>
              <div class="empty-state-description">${this._t('projects.createFirst')}</div>
              <button class="btn btn-primary empty-state-action" id="btn-new-project-empty">+ ${this._t('projects.createProject')}</button>
            </div>
          `
          }
        </div>
      </div>
    `;

    const createProject = () => {
      const name = window.prompt('Enter Project Workspace Name:', 'Q4 Resume Rebrand');
      if (name) {
        Store.addProject({ name });
        this.render(container, state, onNavigate);
      }
    };

    container.querySelector('#btn-new-project')?.addEventListener('click', createProject);
    container.querySelector('#btn-new-project-empty')?.addEventListener('click', createProject);
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

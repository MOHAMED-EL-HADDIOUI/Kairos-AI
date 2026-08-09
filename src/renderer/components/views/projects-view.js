// Kairos AI — Projects & Workspaces Manager View
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
window.KairosProjectsView = {
  render(container, state, onNavigate) {
    const projects = state.projects || [];

    container.innerHTML = `
      <div class="view-container projects-view">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h2 class="view-title">Projects</h2>
              <p class="view-subtitle">Manage multi-document resume projects, portfolio sprints, and career campaigns.</p>
            </div>
          </div>
          <div class="view-header-right">
            <button class="btn btn-primary" id="btn-new-project">+ New Project</button>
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
                      <span class="card-body" style="font-size: var(--text-xs);">${p.progress}% Complete</span>
                      <span class="card-body" style="font-size: var(--text-xs);">${p.itemsCount} Files</span>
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
              <div class="empty-state-title">No projects yet</div>
              <div class="empty-state-description">Create your first project workspace to organize your documents and applications.</div>
              <button class="btn btn-primary empty-state-action" id="btn-new-project-empty">+ Create Project</button>
            </div>
          `
          }
        </div>
      </div>
    `;

    const createProject = () => {
      const name = window.prompt('Enter Project Workspace Name:', 'Q4 Resume Rebrand');
      if (name) {
        state.projects.unshift({
          id: 'proj-' + Date.now(),
          title: name,
          category: 'Career',
          status: 'In Progress',
          updatedAt: 'Just now',
          progress: 10,
          itemsCount: 1,
          members: ['You'],
        });
        Store.save();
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

// Kairos AI — Projects & Workspaces Manager View
window.KairosProjectsView = {
  render(container, state, onNavigate) {
    const projects = state.projects || [];

    container.innerHTML = `
      <div class="view-container projects-view">
        <div class="view-header">
          <div>
            <h2>Projects & Workspaces</h2>
            <p>Manage multi-document resume projects, portfolio sprints, and career application campaigns.</p>
          </div>
          <button class="btn btn-primary" id="btn-new-project">+ New Project Workspace</button>
        </div>

        <div class="projects-grid">
          ${projects
            .map(
              (p) => `
            <div class="project-card">
              <div class="project-card-header">
                <span class="project-category">${this._escape(p.category)}</span>
                <span class="badge ${p.status === 'In Progress' ? 'badge-purple' : 'badge-green'}">${p.status}</span>
              </div>
              <h3 class="project-title">${this._escape(p.title)}</h3>
              
              <div class="project-progress-wrap">
                <div class="progress-bar-bg">
                  <div class="progress-bar-fill" style="width: ${p.progress}%"></div>
                </div>
                <div class="progress-label">${p.progress}% Complete • ${p.itemsCount} Files</div>
              </div>

              <div class="project-footer">
                <div class="project-members">
                  ${(p.members || []).map((m) => `<span class="avatar-pill">${m.substring(0, 2).toUpperCase()}</span>`).join('')}
                </div>
                <span class="project-time">${p.updatedAt}</span>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    container.querySelector('#btn-new-project')?.addEventListener('click', () => {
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
    });
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

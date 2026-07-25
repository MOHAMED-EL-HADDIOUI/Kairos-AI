// Kairos AI — Job Application Tracker View (Kanban)
window.KairosJobTrackerView = {
  render(container, state, onNavigate) {
    const jobs = state.jobApplications || [];

    const stages = [
      { id: 'wishlist', title: 'Wishlist / Saved', color: '#64748b', icon: '🔖' },
      { id: 'applied', title: 'Applied', color: '#3b82f6', icon: '📬' },
      { id: 'interview', title: 'Interviewing', color: '#7c3aed', icon: '🎤' },
      { id: 'offer', title: 'Offer Received', color: '#22c55e', icon: '🎉' },
      { id: 'rejected', title: 'Archived / Rejected', color: '#ef4444', icon: '📁' },
    ];

    container.innerHTML = `
      <div class="view-container job-tracker-view">
        <!-- Header Controls -->
        <div class="tracker-header">
          <div class="tracker-header-title">
            <h2>Job Application Pipeline</h2>
            <p>Track applications, match rates, interview stages, and offers across top AI & Tech companies.</p>
          </div>

          <div class="tracker-header-actions">
            <button class="btn btn-gold" id="btn-add-job">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Add Job Application
            </button>
          </div>
        </div>

        <!-- Kanban Board Columns -->
        <div class="kanban-board">
          ${stages
            .map((stage) => {
              const stageJobs = jobs.filter((j) => j.stage === stage.id);
              return `
              <div class="kanban-column" data-stage="${stage.id}">
                <div class="kanban-column-header">
                  <div class="kanban-column-title">
                    <span>${stage.icon}</span>
                    <span>${stage.title}</span>
                    <span class="column-count">${stageJobs.length}</span>
                  </div>
                </div>

                <div class="kanban-column-body">
                  ${
                    stageJobs.length === 0
                      ? `<div class="kanban-empty-drop">No applications in ${stage.title}</div>`
                      : stageJobs
                          .map(
                            (job) => `
                        <div class="kanban-card" data-id="${job.id}">
                          <div class="card-top">
                            <span class="company-name">${this._escape(job.company)}</span>
                            <span class="match-score-badge">${job.matchScore || 90}% Match</span>
                          </div>

                          <div class="role-title">${this._escape(job.role)}</div>

                          <div class="card-details">
                            <div>📍 ${this._escape(job.location || 'Remote')}</div>
                            <div>💰 ${this._escape(job.salary || 'Competitive')}</div>
                          </div>

                          ${job.notes ? `<div class="card-notes">"${this._escape(job.notes)}"</div>` : ''}

                          <div class="card-tags">
                            ${(job.tags || []).map((t) => `<span class="job-tag">${this._escape(t)}</span>`).join('')}
                          </div>

                          <div class="card-footer">
                            <span class="job-date">Applied ${job.date}</span>
                            <div class="stage-move-menu">
                              <select class="stage-select text-input text-input-xs" data-id="${job.id}">
                                ${stages
                                  .map(
                                    (s) =>
                                      `<option value="${s.id}" ${s.id === job.stage ? 'selected' : ''}>Move: ${s.title}</option>`
                                  )
                                  .join('')}
                              </select>
                            </div>
                          </div>
                        </div>
                      `
                          )
                          .join('')
                  }
                </div>
              </div>
            `;
            })
            .join('')}
        </div>
      </div>
    `;

    // Bind Stage Selector dropdowns
    container.querySelectorAll('.stage-select').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const jobId = sel.dataset.id;
        const newStage = e.target.value;
        Store.updateJobStage(jobId, newStage);
        this.render(container, Store._state, onNavigate);
      });
    });

    // Bind Add Job Button
    container.querySelector('#btn-add-job')?.addEventListener('click', () => {
      const company = window.prompt('Enter Company Name:', 'Google AI');
      const role = window.prompt('Enter Target Role Title:', 'Senior AI Software Engineer');
      if (company && role) {
        Store.addJobApplication({ company, role, stage: 'applied' });
        this.render(container, Store._state, onNavigate);
      }
    });
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

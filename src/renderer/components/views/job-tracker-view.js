// Kairos AI — Job Application Pipeline View (Pro Overhaul v4.5)
// Senior-grade: Interactive Stats Filtering, Stage Quick-Add, Interactive Stage Pills Modal, Kanban & Table Views, DnD
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
window.KairosJobTrackerView = {
  _stages: [
    { id: 'wishlist',  title: 'Wishlist / Saved',   color: '#a78bfa', icon: '🔖', bgDim: 'rgba(167, 139, 250, 0.1)' },
    { id: 'applied',   title: 'Applied',            color: '#3b82f6', icon: '📬', bgDim: 'rgba(59, 130, 246, 0.1)' },
    { id: 'interview', title: 'Interviewing',       color: '#f59e0b', icon: '🎤', bgDim: 'rgba(245, 158, 11, 0.1)' },
    { id: 'offer',     title: 'Offer Received',     color: '#22c55e', icon: '🎉', bgDim: 'rgba(34, 197, 94, 0.1)' },
    { id: 'rejected',  title: 'Archived / Closed',  color: '#64748b', icon: '📁', bgDim: 'rgba(100, 116, 139, 0.1)' },
  ],

  _editingId: null,
  _container: null,
  _onNavigate: null,
  _viewMode: 'kanban', // 'kanban' | 'table'
  _searchQuery: '',
  _activeStageFilter: 'all', // 'all' | stageId

  render(container, state, onNavigate) {
    this._container = container;
    this._onNavigate = onNavigate;

    const jobs = state.jobApplications || [];

    container.innerHTML = `
      <div class="view-container job-tracker-view">

        <!-- ── Top Header Card ────────────────────────────────────── -->
        <div class="tracker-header glass-card">
          <div class="tracker-header-content">
            <div class="tracker-header-title">
              <div class="header-icon-glow">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="2" y="7" width="20" height="14" rx="2"/>
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                </svg>
              </div>
              <div>
                <h2 class="gradient-text-gold">Job Application Pipeline</h2>
                <p>Track applications, match scores, interview stages, and compensation across target tech companies.</p>
              </div>
            </div>

            <div class="tracker-header-actions">
              <!-- Search bar -->
              <div class="input-with-icon search-box">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <input type="text" class="text-input input-enhanced" id="job-search"
                       placeholder="Filter company or role…" value="${this._escape(this._searchQuery)}" autocomplete="off"/>
              </div>

              <!-- View mode toggle -->
              <div class="segmented-control">
                <button class="segmented-btn ${this._viewMode === 'kanban' ? 'active' : ''}" id="btn-view-kanban" title="Kanban Board View">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="3" width="7" height="18" rx="1"/>
                    <rect x="14" y="3" width="7" height="11" rx="1"/>
                  </svg>
                  Board
                </button>
                <button class="segmented-btn ${this._viewMode === 'table' ? 'active' : ''}" id="btn-view-table" title="Table List View">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="8" y1="6" x2="21" y2="6"/>
                    <line x1="8" y1="12" x2="21" y2="12"/>
                    <line x1="8" y1="18" x2="21" y2="18"/>
                    <line x1="3" y1="6" x2="3.01" y2="6"/>
                    <line x1="3" y1="12" x2="3.01" y2="12"/>
                    <line x1="3" y1="18" x2="3.01" y2="18"/>
                  </svg>
                  Table
                </button>
              </div>

              <!-- Add Application Button -->
              <button class="btn btn-gold btn-add-job" id="btn-add-job" aria-label="Add new application">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                <span>Add Application</span>
              </button>
            </div>
          </div>
        </div>

        <!-- ── Interactive Metrics Overview Strip ────────────────── -->
        <div class="tracker-metrics-grid" id="tracker-stats">
          ${this._renderStats(jobs)}
        </div>

        <!-- ── Main Pipeline Area (Kanban or Table) ──────────────── -->
        <div class="pipeline-viewport">
          ${this._viewMode === 'kanban' ? this._renderKanbanBoard(jobs) : this._renderTableView(jobs)}
        </div>

        <!-- ── Modal Dialog ──────────────────────────────────────── -->
        <div class="job-modal-overlay" id="job-modal" hidden>
          <div class="job-modal glass-card-elevated" role="dialog" aria-labelledby="job-modal-title" aria-modal="true">
            <div class="job-modal-header">
              <div class="modal-header-info">
                <h3 id="job-modal-title">Add Job Application</h3>
                <p class="modal-subtitle">Record role details, compensation, and interview progress.</p>
              </div>
              <button class="btn btn-ghost btn-icon-sm" id="btn-modal-close" aria-label="Close modal">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            <form id="job-form" class="job-modal-body" novalidate>
              <div class="form-row form-row-2">
                <div>
                  <label class="input-label" for="job-company">Company Name <span class="req">*</span></label>
                  <input type="text" id="job-company" class="text-input input-enhanced" required
                         placeholder="e.g. Google DeepMind" autocomplete="organization"/>
                </div>
                <div>
                  <label class="input-label" for="job-role">Role Title <span class="req">*</span></label>
                  <input type="text" id="job-role" class="text-input input-enhanced" required
                         placeholder="e.g. Senior AI Engineer"/>
                </div>
              </div>

              <div class="form-row form-row-2">
                <div>
                  <label class="input-label" for="job-location">Location</label>
                  <input type="text" id="job-location" class="text-input input-enhanced" placeholder="Remote / London / SF"/>
                </div>
                <div>
                  <label class="input-label" for="job-salary">Compensation / Salary</label>
                  <input type="text" id="job-salary" class="text-input input-enhanced" placeholder="e.g. £120k – £150k + Equity"/>
                </div>
              </div>

              <!-- Interactive Stage Radio Card Picker -->
              <div class="form-row">
                <label class="input-label">Pipeline Stage</label>
                <div class="stage-picker-grid" id="stage-picker-grid">
                  ${this._stages.map((s) => `
                    <label class="stage-picker-card" data-stage="${s.id}">
                      <input type="radio" name="job-stage-radio" value="${s.id}" class="hidden" />
                      <span class="stage-picker-icon">${s.icon}</span>
                      <span class="stage-picker-title">${s.title}</span>
                    </label>
                  `).join('')}
                </div>
              </div>

              <div class="form-row form-row-2">
                <div>
                  <label class="input-label" for="job-match">ATS Match Score (%)</label>
                  <input type="number" id="job-match" class="text-input input-enhanced" min="0" max="100" value="85"/>
                </div>
                <div>
                  <label class="input-label" for="job-tags">Tags <span class="hint-text">(comma-separated)</span></label>
                  <input type="text" id="job-tags" class="text-input input-enhanced" placeholder="AI/LLM, Remote, Staff, React"/>
                </div>
              </div>

              <div class="form-row">
                <label class="input-label" for="job-notes">Application Notes</label>
                <textarea id="job-notes" class="text-input input-enhanced" rows="3"
                          placeholder="Referral contact, key requirements, interview preparation notes…"></textarea>
              </div>

              <div class="job-modal-footer">
                <button type="button" class="btn btn-secondary" id="btn-modal-cancel">Cancel</button>
                <button type="submit" class="btn btn-gold" id="btn-modal-save">Save Application</button>
              </div>
            </form>
          </div>
        </div>

      </div>
    `;

    this._bindEvents(container, state, onNavigate);
  },

  // ── Stats Strip Renderer ──────────────────────────────────────────────────

  _renderStats(jobs) {
    const total = jobs.length;
    const interviewing = jobs.filter((j) => j.stage === 'interview').length;
    const offers = jobs.filter((j) => j.stage === 'offer').length;
    const avgMatch = total
      ? Math.round(jobs.reduce((s, j) => s + (Number(j.matchScore) || 0), 0) / total)
      : 0;

    return `
      <div class="stat-card-mini glass-card ${this._activeStageFilter === 'all' ? 'active-filter' : ''}" data-filter="all" title="Click to view all applications">
        <div class="stat-icon-wrap violet">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
        </div>
        <div class="stat-info">
          <div class="stat-val-num">${total}</div>
          <div class="stat-val-label">Total Applications</div>
        </div>
      </div>

      <div class="stat-card-mini glass-card ${this._activeStageFilter === 'interview' ? 'active-filter' : ''}" data-filter="interview" title="Click to filter Interviewing applications">
        <div class="stat-icon-wrap gold">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
        </div>
        <div class="stat-info">
          <div class="stat-val-num">${interviewing}</div>
          <div class="stat-val-label">Interviewing</div>
        </div>
      </div>

      <div class="stat-card-mini glass-card ${this._activeStageFilter === 'offer' ? 'active-filter' : ''}" data-filter="offer" title="Click to filter Offers">
        <div class="stat-icon-wrap green">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        </div>
        <div class="stat-info">
          <div class="stat-val-num">${offers}</div>
          <div class="stat-val-label">Offers Received</div>
        </div>
      </div>

      <div class="stat-card-mini glass-card">
        <div class="stat-icon-wrap blue">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
        </div>
        <div class="stat-info">
          <div class="stat-val-num">${avgMatch}%</div>
          <div class="stat-val-label">Avg Candidate Match</div>
        </div>
      </div>
    `;
  },

  // ── Kanban Board Renderer ─────────────────────────────────────────────────

  _renderKanbanBoard(jobs) {
    const q = this._searchQuery.toLowerCase();
    const filteredJobs = jobs.filter((j) => {
      if (this._activeStageFilter !== 'all' && j.stage !== this._activeStageFilter) return false;
      if (!q) return true;
      return (
        j.company.toLowerCase().includes(q) ||
        j.role.toLowerCase().includes(q) ||
        (j.location || '').toLowerCase().includes(q) ||
        (j.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });

    return `
      <div class="kanban-board" id="kanban-board">
        ${this._stages
          .map((stage) => {
            const stageJobs = filteredJobs.filter((j) => j.stage === stage.id);
            return `
              <div class="kanban-column glass-card" data-stage="${stage.id}" style="--stage-color: ${stage.color}; --stage-bg-dim: ${stage.bgDim};">
                <div class="kanban-column-header">
                  <div class="kanban-column-title">
                    <span class="stage-icon-badge" style="background: ${stage.bgDim}; color: ${stage.color};">${stage.icon}</span>
                    <span class="stage-name">${stage.title}</span>
                    <span class="column-count-pill">${stageJobs.length}</span>
                  </div>
                  <button class="btn-col-add" data-stage="${stage.id}" title="Add application to ${stage.title}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </button>
                </div>

                <div class="kanban-column-body" data-stage="${stage.id}">
                  ${
                    stageJobs.length === 0
                      ? `<div class="kanban-empty-drop" data-stage="${stage.id}">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.4"><path d="M12 5v14M5 12h14"/></svg>
                          <span>Drop card here or click +</span>
                         </div>`
                      : stageJobs.map((job) => this._renderKanbanCard(job, stage)).join('')
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  },

  _renderKanbanCard(job, stage) {
    const score = Number(job.matchScore) || 0;
    const scoreClass = score >= 85 ? 'score-high' : score >= 70 ? 'score-mid' : 'score-low';
    const initial = (job.company || 'C').charAt(0).toUpperCase();

    return `
      <div class="kanban-card glass-card-elevated" data-id="${job.id}" draggable="true" tabindex="0" role="button" aria-label="${this._escape(job.role)} at ${this._escape(job.company)}">
        <div class="card-accent-bar" style="background: ${stage.color};"></div>

        <div class="card-top-row">
          <div class="company-brand">
            <span class="company-avatar" style="background: linear-gradient(135deg, ${stage.color} 0%, var(--k-violet) 100%);">${initial}</span>
            <span class="company-name">${this._escape(job.company)}</span>
          </div>
          <span class="match-score-badge ${scoreClass}">${score}% Match</span>
        </div>

        <div class="role-title">${this._escape(job.role)}</div>

        <div class="card-details-row">
          <span class="detail-badge" title="Location">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            ${this._escape(job.location || 'Remote')}
          </span>
          <span class="detail-badge" title="Salary">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            ${this._escape(job.salary || 'Competitive')}
          </span>
        </div>

        ${
          job.notes
            ? `<div class="card-notes-preview" title="${this._escape(job.notes)}">
                ${this._escape(job.notes.length > 80 ? job.notes.slice(0, 80) + '…' : job.notes)}
              </div>`
            : ''
        }

        ${
          (job.tags || []).length
            ? `<div class="card-tags-row">${(job.tags || [])
                .slice(0, 3)
                .map((t) => `<span class="chip-tag">${this._escape(t)}</span>`)
                .join('')}</div>`
            : ''
        }

        <div class="card-bottom-row">
          <span class="job-date-text">${job.date || 'Added recently'}</span>
          <div class="card-actions-group">
            <button class="btn-card-action btn-edit-job" data-id="${job.id}" title="Edit Application">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn-card-action btn-delete-job" data-id="${job.id}" title="Delete Application">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  },

  // ── Table View Renderer ───────────────────────────────────────────────────

  _renderTableView(jobs) {
    const q = this._searchQuery.toLowerCase();
    const filteredJobs = jobs.filter((j) => {
      if (this._activeStageFilter !== 'all' && j.stage !== this._activeStageFilter) return false;
      if (!q) return true;
      return (
        j.company.toLowerCase().includes(q) ||
        j.role.toLowerCase().includes(q) ||
        (j.location || '').toLowerCase().includes(q)
      );
    });

    return `
      <div class="table-container glass-card">
        <table class="pipeline-table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Role Title</th>
              <th>Stage</th>
              <th>Location</th>
              <th>Compensation</th>
              <th>ATS Match</th>
              <th>Date</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredJobs.length === 0
                ? `<tr><td colspan="8" class="table-empty">No job applications found matching your criteria.</td></tr>`
                : filteredJobs
                    .map((job) => {
                      const stageObj = this._stages.find((s) => s.id === job.stage) || this._stages[1];
                      const score = Number(job.matchScore) || 0;
                      const scoreClass = score >= 85 ? 'score-high' : score >= 70 ? 'score-mid' : 'score-low';
                      return `
                        <tr class="table-row-interactive btn-edit-job" data-id="${job.id}">
                          <td class="td-company">
                            <span class="company-avatar" style="background: linear-gradient(135deg, ${stageObj.color} 0%, var(--k-violet) 100%);">${(job.company || 'C').charAt(0)}</span>
                            <strong>${this._escape(job.company)}</strong>
                          </td>
                          <td class="td-role">${this._escape(job.role)}</td>
                          <td>
                            <span class="stage-badge" style="background:${stageObj.bgDim};color:${stageObj.color};border:1px solid ${stageObj.color}33;">
                              ${stageObj.icon} ${stageObj.title}
                            </span>
                          </td>
                          <td>${this._escape(job.location || 'Remote')}</td>
                          <td>${this._escape(job.salary || 'Competitive')}</td>
                          <td><span class="match-score-badge ${scoreClass}">${score}%</span></td>
                          <td class="td-date">${job.date || 'Recent'}</td>
                          <td style="text-align:right;" onclick="event.stopPropagation()">
                            <button class="btn btn-ghost btn-xs btn-edit-job" data-id="${job.id}">Edit</button>
                            <button class="btn btn-ghost btn-xs btn-delete-job" data-id="${job.id}" style="color:#ef4444;">Delete</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    `;
  },

  // ── Event Binding ─────────────────────────────────────────────────────────

  _bindEvents(container, state, onNavigate) {
    // View mode switch
    container.querySelector('#btn-view-kanban')?.addEventListener('click', () => {
      this._viewMode = 'kanban';
      this.render(container, Store._state, onNavigate);
    });

    container.querySelector('#btn-view-table')?.addEventListener('click', () => {
      this._viewMode = 'table';
      this.render(container, Store._state, onNavigate);
    });

    // Stat card filter clicks
    container.querySelectorAll('.stat-card-mini[data-filter]').forEach((card) => {
      card.addEventListener('click', () => {
        const filter = card.dataset.filter;
        this._activeStageFilter = this._activeStageFilter === filter ? 'all' : filter;
        this.render(container, Store._state, onNavigate);
      });
    });

    // Column header '+' button
    container.querySelectorAll('.btn-col-add').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const stage = btn.dataset.stage;
        this._editingId = null;
        this._openModal(null, stage);
      });
    });

    // Open add modal
    container.querySelector('#btn-add-job')?.addEventListener('click', () => {
      this._editingId = null;
      this._openModal(null);
    });

    // Close modal triggers
    const closeModal = () => this._closeModal();
    container.querySelector('#btn-modal-close')?.addEventListener('click', closeModal);
    container.querySelector('#btn-modal-cancel')?.addEventListener('click', closeModal);
    container.querySelector('#job-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'job-modal') closeModal();
    });

    // Form submit
    container.querySelector('#job-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this._saveJob(container);
    });

    // Search filter
    container.querySelector('#job-search')?.addEventListener('input', (e) => {
      this._searchQuery = e.target.value;
      const q = this._searchQuery.toLowerCase().trim();

      if (this._viewMode === 'kanban') {
        container.querySelectorAll('.kanban-card').forEach((card) => {
          const company = card.querySelector('.company-name')?.textContent.toLowerCase() || '';
          const role = card.querySelector('.role-title')?.textContent.toLowerCase() || '';
          card.style.display = !q || company.includes(q) || role.includes(q) ? '' : 'none';
        });
      } else {
        container.querySelectorAll('.pipeline-table tbody tr').forEach((tr) => {
          const text = tr.textContent.toLowerCase();
          tr.style.display = !q || text.includes(q) ? '' : 'none';
        });
      }
    });

    this._bindCardActions(container);
    if (this._viewMode === 'kanban') {
      this._bindDragAndDrop(container);
    }
  },

  _bindCardActions(container) {
    // Click card to edit
    container.querySelectorAll('.kanban-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-card-action')) return;
        const id = card.dataset.id;
        const job = (Store._state.jobApplications || []).find((j) => j.id === id);
        if (job) {
          this._editingId = id;
          this._openModal(job);
        }
      });
    });

    // Edit action button
    container.querySelectorAll('.btn-edit-job').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const job = (Store._state.jobApplications || []).find((j) => j.id === id);
        if (job) {
          this._editingId = id;
          this._openModal(job);
        }
      });
    });

    // Delete action button
    container.querySelectorAll('.btn-delete-job').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        if (!confirm('Are you sure you want to remove this application from your pipeline?')) return;
        const s = Store._state;
        s.jobApplications = (s.jobApplications || []).filter((j) => j.id !== id);
        Store.save();
        this.render(container, s, this._onNavigate);
      });
    });
  },

  _bindDragAndDrop(container) {
    let draggedId = null;

    container.querySelectorAll('.kanban-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        draggedId = card.dataset.id;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedId);
        setTimeout(() => (card.style.opacity = '0.4'), 0);
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        card.style.opacity = '';
        container.querySelectorAll('.kanban-column-body').forEach((col) => {
          col.classList.remove('drag-over');
        });
        draggedId = null;
      });
    });

    container.querySelectorAll('.kanban-column-body').forEach((col) => {
      col.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        col.classList.add('drag-over');
      });

      col.addEventListener('dragleave', (e) => {
        if (!col.contains(e.relatedTarget)) {
          col.classList.remove('drag-over');
        }
      });

      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain') || draggedId;
        const newStage = col.dataset.stage;
        if (!id || !newStage) return;

        const job = (Store._state.jobApplications || []).find((j) => j.id === id);
        if (!job || job.stage === newStage) return;

        if (typeof Store.updateJobStage === 'function') {
          Store.updateJobStage(id, newStage);
        } else {
          job.stage = newStage;
          Store.save();
        }
        this.render(container, Store._state, this._onNavigate);
      });
    });
  },

  // ── Modal Operations ──────────────────────────────────────────────────────

  _openModal(job, defaultStage = 'applied') {
    const modal = this._container.querySelector('#job-modal');
    const title = this._container.querySelector('#job-modal-title');
    if (!modal) return;

    title.textContent = job ? 'Edit Job Application' : 'Add Job Application';

    this._container.querySelector('#job-company').value = job?.company || '';
    this._container.querySelector('#job-role').value = job?.role || '';
    this._container.querySelector('#job-location').value = job?.location || '';
    this._container.querySelector('#job-salary').value = job?.salary || '';
    this._container.querySelector('#job-match').value = job?.matchScore ?? 85;
    this._container.querySelector('#job-tags').value = (job?.tags || []).join(', ');
    this._container.querySelector('#job-notes').value = job?.notes || '';

    // Bind Stage Radio Cards
    const targetStage = job?.stage || defaultStage;
    const stageCards = this._container.querySelectorAll('.stage-picker-card');
    stageCards.forEach((card) => {
      const radio = card.querySelector('input[type="radio"]');
      const isSelected = radio.value === targetStage;
      radio.checked = isSelected;
      card.classList.toggle('selected', isSelected);

      card.onclick = () => {
        stageCards.forEach((c) => {
          c.classList.remove('selected');
          c.querySelector('input[type="radio"]').checked = false;
        });
        card.classList.add('selected');
        radio.checked = true;
      };
    });

    modal.hidden = false;
    setTimeout(() => this._container.querySelector('#job-company')?.focus(), 50);
  },

  _closeModal() {
    const modal = this._container.querySelector('#job-modal');
    if (modal) modal.hidden = true;
    this._editingId = null;
  },

  _saveJob(container) {
    const company = container.querySelector('#job-company')?.value.trim();
    const role = container.querySelector('#job-role')?.value.trim();
    if (!company || !role) {
      alert('Company Name and Role Title are required.');
      return;
    }

    const location = container.querySelector('#job-location')?.value.trim() || 'Remote';
    const salary = container.querySelector('#job-salary')?.value.trim() || 'Competitive';
    const selectedRadio = container.querySelector('input[name="job-stage-radio"]:checked');
    const stage = selectedRadio ? selectedRadio.value : 'applied';
    const matchScore = Math.min(100, Math.max(0, Number(container.querySelector('#job-match')?.value) || 85));
    const tagsRaw = container.querySelector('#job-tags')?.value || '';
    const tags = tagsRaw.split(',').map((t) => t.trim()).filter(Boolean);
    const notes = container.querySelector('#job-notes')?.value.trim() || '';

    const payload = {
      company,
      role,
      location,
      salary,
      stage,
      matchScore,
      tags,
      notes,
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    };

    if (this._editingId) {
      const job = (Store._state.jobApplications || []).find((j) => j.id === this._editingId);
      if (job) {
        Object.assign(job, payload);
        Store.save();
      }
    } else {
      if (typeof Store.addJobApplication === 'function') {
        Store.addJobApplication(payload);
      } else {
        const s = Store._state;
        s.jobApplications = s.jobApplications || [];
        s.jobApplications.push({
          id: 'job_' + Date.now(),
          ...payload,
        });
        Store.save();
      }
    }

    this._closeModal();
    this.render(container, Store._state, this._onNavigate);
  },

  _escape(str) {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },
};
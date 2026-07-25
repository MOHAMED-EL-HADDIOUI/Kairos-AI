// Kairos AI — Job Application Tracker View (Modernized v3.0)
// Senior-grade: dynamic updates, DnD, modal form, solid UX
window.KairosJobTrackerView = {
  _stages: [
    { id: 'wishlist', title: 'Wishlist / Saved', color: '#64748b', icon: '🔖' },
    { id: 'applied',  title: 'Applied',          color: '#3b82f6', icon: '📬' },
    { id: 'interview',title: 'Interviewing',     color: '#7c3aed', icon: '🎤' },
    { id: 'offer',    title: 'Offer Received',   color: '#22c55e', icon: '🎉' },
    { id: 'rejected', title: 'Archived / Rejected', color: '#ef4444', icon: '📁' },
  ],

  _editingId: null, // null = create mode
  _container: null,
  _onNavigate: null,

  render(container, state, onNavigate) {
    this._container = container;
    this._onNavigate = onNavigate;

    const jobs = state.jobApplications || [];

    container.innerHTML = `
      <div class="view-container job-tracker-view">

        <!-- Header -->
        <div class="tracker-header elevated-card">
          <div class="tracker-header-content">
            <div class="tracker-header-title">
              <div class="header-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="2" y="7" width="20" height="14" rx="2"/>
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                </svg>
              </div>
              <div>
                <h2>Job Application Pipeline</h2>
                <p>Track applications, match rates, interview stages, and offers across top AI & Tech companies.</p>
              </div>
            </div>
            <div class="tracker-header-actions">
              <div class="tracker-search-wrap">
                <div class="input-with-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="11" cy="11" r="8"/>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                  </svg>
                  <input type="text" class="text-input input-enhanced" id="job-search"
                         placeholder="Search company or role…" autocomplete="off"/>
                </div>
              </div>
              <button class="btn btn-gold" id="btn-add-job" aria-label="Add new job application">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                <span>Add Application</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Stats strip -->
        <div class="tracker-stats" id="tracker-stats">
          ${this._renderStats(jobs)}
        </div>

        <!-- Kanban -->
        <div class="kanban-board" id="kanban-board">
          ${this._renderBoard(jobs)}
        </div>

        <!-- Modal (hidden by default) -->
        <div class="job-modal-overlay" id="job-modal" hidden>
          <div class="job-modal elevated-card" role="dialog" aria-labelledby="job-modal-title" aria-modal="true">
            <div class="job-modal-header">
              <h3 id="job-modal-title">Add Job Application</h3>
              <button class="btn btn-ghost btn-icon-sm" id="btn-modal-close" aria-label="Close modal">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
            <form id="job-form" class="job-modal-body" novalidate>
              <div class="form-row">
                <label for="job-company">Company <span class="req" aria-hidden="true">*</span></label>
                <input type="text" id="job-company" class="text-input input-enhanced" required
                       placeholder="e.g. Google DeepMind" autocomplete="organization"/>
              </div>
              <div class="form-row">
                <label for="job-role">Role Title <span class="req" aria-hidden="true">*</span></label>
                <input type="text" id="job-role" class="text-input input-enhanced" required
                       placeholder="e.g. Senior Software Engineer"/>
              </div>
              <div class="form-row form-row-2">
                <div>
                  <label for="job-location">Location</label>
                  <input type="text" id="job-location" class="text-input input-enhanced" placeholder="Remote / London / SF"/>
                </div>
                <div>
                  <label for="job-salary">Salary / Compensation</label>
                  <input type="text" id="job-salary" class="text-input input-enhanced" placeholder="£120k – £160k + equity"/>
                </div>
              </div>
              <div class="form-row form-row-2">
                <div>
                  <label for="job-stage">Stage</label>
                  <select id="job-stage" class="text-input input-enhanced">
                    ${this._stages.map((s) => `<option value="${s.id}">${s.icon} ${s.title}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label for="job-match">Match Score (%)</label>
                  <input type="number" id="job-match" class="text-input input-enhanced" min="0" max="100" value="85"/>
                </div>
              </div>
              <div class="form-row">
                <label for="job-tags">Tags <span class="hint">(comma-separated)</span></label>
                <input type="text" id="job-tags" class="text-input input-enhanced" placeholder="AI, Backend, Staff, Hybrid"/>
              </div>
              <div class="form-row">
                <label for="job-notes">Notes</label>
                <textarea id="job-notes" class="text-input input-enhanced" rows="4"
                          placeholder="Referral, contact, deadline, interview notes…"></textarea>
              </div>
              <div class="job-modal-footer">
                <button type="button" class="btn btn-secondary" id="btn-modal-cancel">Cancel</button>
                <button type="submit" class="btn btn-primary" id="btn-modal-save">Save Application</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;

    this._bindEvents(container, state, onNavigate);
  },

  // ── Render helpers ───────────────────────────────────────────────────────

  _renderStats(jobs) {
    const total = jobs.length;
    const interviewing = jobs.filter((j) => j.stage === 'interview').length;
    const offers = jobs.filter((j) => j.stage === 'offer').length;
    const avgMatch = total
      ? Math.round(jobs.reduce((s, j) => s + (Number(j.matchScore) || 0), 0) / total)
      : 0;

    return `
      <div class="stat-chip elevated-card interactive-item">
        <span class="stat-val">${total}</span>
        <span class="stat-label">Total</span>
      </div>
      <div class="stat-chip elevated-card interactive-item">
        <span class="stat-val">${interviewing}</span>
        <span class="stat-label">Interviewing</span>
      </div>
      <div class="stat-chip elevated-card interactive-item">
        <span class="stat-val">${offers}</span>
        <span class="stat-label">Offers</span>
      </div>
      <div class="stat-chip elevated-card interactive-item">
        <span class="stat-val">${avgMatch}%</span>
        <span class="stat-label">Avg Match</span>
      </div>
    `;
  },

  _renderBoard(jobs) {
    return this._stages
      .map((stage) => {
        const stageJobs = jobs.filter((j) => j.stage === stage.id);
        return `
          <div class="kanban-column elevated-card" data-stage="${stage.id}" style="--stage-color: ${stage.color}">
            <div class="kanban-column-header">
              <div class="kanban-column-title">
                <span class="stage-icon">${stage.icon}</span>
                <span class="stage-name">${stage.title}</span>
                <span class="column-count badge chip-primary">${stageJobs.length}</span>
              </div>
            </div>
            <div class="kanban-column-body" data-stage="${stage.id}">
              ${
                stageJobs.length === 0
                  ? `<div class="kanban-empty-drop"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 5v14M5 12h14"/></svg><span>Drop applications here</span></div>`
                  : stageJobs.map((job) => this._renderCard(job)).join('')
              }
            </div>
          </div>
        `;
      })
      .join('');
  },

  _renderCard(job) {
    const score = Number(job.matchScore) || 0;
    const scoreClass =
      score >= 85 ? 'score-high' : score >= 70 ? 'score-mid' : 'score-low';
    const scoreLabel = score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : 'Needs Work';

    return `
      <div class="kanban-card elevated-card card-hover-lift" data-id="${job.id}" draggable="true" tabindex="0" role="button" aria-label="${job.role} at ${job.company}, ${score}% match">
        <div class="card-top">
          <span class="company-name">${this._escape(job.company)}</span>
          <span class="match-score-badge ${scoreClass}">${score}% Match</span>
        </div>

        <div class="role-title">${this._escape(job.role)}</div>

        <div class="card-details">
          <span title="Location" class="detail-item">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            ${this._escape(job.location || 'Remote')}
          </span>
          <span title="Compensation" class="detail-item">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            ${this._escape(job.salary || 'Competitive')}
          </span>
        </div>

        ${
          job.notes
            ? `<div class="card-notes" title="${this._escape(job.notes)}">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                ${this._escape(job.notes.length > 100 ? job.notes.slice(0, 100) + '…' : job.notes)}
              </div>`
            : ''
        }

        ${
          (job.tags || []).length
            ? `<div class="card-tags">${(job.tags || [])
                .map((t) => `<span class="chip chip-outline">${this._escape(t)}</span>`)
                .join('')}</div>`
            : ''
        }

        <div class="card-footer">
          <span class="job-date">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            ${job.date ? 'Applied ' + this._escape(job.date) : 'Recently added'}
          </span>
          <div class="card-actions">
            <button class="btn btn-ghost btn-icon-sm btn-edit-job" data-id="${job.id}" title="Edit" aria-label="Edit application">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="btn btn-ghost btn-icon-sm btn-delete-job" data-id="${job.id}" title="Delete" aria-label="Delete application">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;
  },

  // ── Events ───────────────────────────────────────────────────────────────

  _bindEvents(container, state, onNavigate) {
    // Add
    container.querySelector('#btn-add-job')?.addEventListener('click', () => {
      this._editingId = null;
      this._openModal(null);
    });

    // Modal close / cancel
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

    // Search
    container.querySelector('#job-search')?.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      container.querySelectorAll('.kanban-card').forEach((card) => {
        const company = card.querySelector('.company-name')?.textContent.toLowerCase() || '';
        const role = card.querySelector('.role-title')?.textContent.toLowerCase() || '';
        card.style.display = !q || company.includes(q) || role.includes(q) ? '' : 'none';
      });
    });

    // Card actions + DnD
    this._bindCardEvents(container);
    this._bindDragAndDrop(container);
  },

  _bindCardEvents(container) {
    // Edit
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

    // Delete
    container.querySelectorAll('.btn-delete-job').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        if (!confirm('Remove this application from the pipeline?')) return;
        const s = Store._state;
        s.jobApplications = (s.jobApplications || []).filter((j) => j.id !== id);
        Store.save();
        this.render(container, s, this._onNavigate);
      });
    });

    // Keyboard support for cards
    container.querySelectorAll('.kanban-card').forEach((card) => {
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const editBtn = card.querySelector('.btn-edit-job');
          if (editBtn) editBtn.click();
        }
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
        // Add visual feedback
        setTimeout(() => card.style.opacity = '0.5', 0);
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

  // ── Modal ────────────────────────────────────────────────────────────────

  _openModal(job) {
    const modal = this._container.querySelector('#job-modal');
    const title = this._container.querySelector('#job-modal-title');
    if (!modal) return;

    title.textContent = job ? 'Edit Application' : 'Add Job Application';

    this._container.querySelector('#job-company').value = job?.company || '';
    this._container.querySelector('#job-role').value = job?.role || '';
    this._container.querySelector('#job-location').value = job?.location || '';
    this._container.querySelector('#job-salary').value = job?.salary || '';
    this._container.querySelector('#job-stage').value = job?.stage || 'applied';
    this._container.querySelector('#job-match').value = job?.matchScore ?? 85;
    this._container.querySelector('#job-tags').value = (job?.tags || []).join(', ');
    this._container.querySelector('#job-notes').value = job?.notes || '';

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
      alert('Company and Role are required.');
      return;
    }

    const location = container.querySelector('#job-location')?.value.trim() || 'Remote';
    const salary = container.querySelector('#job-salary')?.value.trim() || 'Competitive';
    const stage = container.querySelector('#job-stage')?.value || 'applied';
    const matchScore = Math.min(100, Math.max(0, Number(container.querySelector('#job-match')?.value) || 85));
    const tagsRaw = container.querySelector('#job-tags')?.value || '';
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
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
      date: new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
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

  // ── Utils ────────────────────────────────────────────────────────────────

  _escape(str) {
    return (str || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  },
};
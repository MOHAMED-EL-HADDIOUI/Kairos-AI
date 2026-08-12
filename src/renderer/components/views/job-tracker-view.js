// Kairos AI â€” Job Application Pipeline View (v5.0)
//
// UI/UX overhaul. What this pass addresses, in the order the problems mattered:
//
//   1. Emoji were doing structural work. The five pipeline stages â€” the single
//      most important vocabulary on this screen â€” were labelled with ðŸ”– ðŸ“¬ ðŸŽ¤
//      ðŸŽ‰ ðŸ“. Emoji render differently on every OS, are read aloud verbatim by
//      screen readers ("bookmark tab", "party popper") and cannot inherit
//      stroke weight or colour. They are now SVG, drawn from the same 24px
//      stroke set as the rest of the app.
//   2. "Avg Candidate Match" was dishonest. It divided the sum of match scores
//      by the total number of applications, counting every unscored row as a
//      zero â€” so adding a job you had not scored yet visibly dropped your
//      average. It now averages only the rows that carry a score, and hides
//      itself when none do.
//   3. An empty pipeline showed five columns of "Drop card here or click +".
//      A first-time user got a scaffold with no explanation and no obvious
//      first move. There is now a real empty state with one primary action.
//   4. Destructive delete was a native confirm() â€” a modal interrupt for an
//      action that is trivially reversible. Replaced with immediate delete
//      plus a 6-second Undo toast, matching the Chat view.
//   5. Validation was an alert(). Errors now appear beneath the field that
//      caused them, the field is marked aria-invalid, and focus moves to it.
//   6. Drag-and-drop was the only way to change a stage. Keyboard users could
//      not move a card at all. Cards now respond to â†/â†’ to shift stage.
//
// XSS: all user content escaped via _escape().
const _t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);
window.KairosJobTrackerView = {
  _t(key, fallback) {
    return window.KairosI18nEngine
      ? window.KairosI18nEngine.t(key, fallback)
      : fallback || key;
  },
  // Stage colours live in kairos-ui.css as --stage-* custom properties so the
  // board re-themes with the rest of the app instead of pinning five hex
  // literals into the markup.
  _stages: [
    { id: 'wishlist', title: _t('jobTracker.stageWishlist'), subtitle: _t('jobTracker.stageWishlistSub') },
    { id: 'applied', title: _t('jobTracker.stageApplied'), subtitle: _t('jobTracker.stageAppliedSub') },
    { id: 'interview', title: _t('jobTracker.stageInterview'), subtitle: _t('jobTracker.stageInterviewSub') },
    { id: 'offer', title: _t('jobTracker.stageOffer'), subtitle: _t('jobTracker.stageOfferSub') },
    { id: 'rejected', title: _t('jobTracker.stageClosed'), subtitle: _t('jobTracker.stageClosedSub') },
  ],

  // Line icons, 24px grid, stroke-based â€” one visual language with the sidebar
  // and every other view.
  _stageIcons: {
    wishlist: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    applied:
      '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    interview:
      '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>',
    offer:
      '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    rejected:
      '<path d="M21 8v13H3V8"/><rect x="1" y="3" width="22" height="5" rx="1"/><line x1="10" y1="12" x2="14" y2="12"/>',
  },

  _editingId: null,
  _container: null,
  _onNavigate: null,
  _viewMode: 'kanban', // 'kanban' | 'table'
  _searchQuery: '',
  _activeStageFilter: 'all', // 'all' | stageId
  _lastTrigger: null, // element that opened the modal, so focus can return

  _stageIcon(id, size = 14) {
    const paths = this._stageIcons[id] || this._stageIcons.applied;
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  },

  render(container, state, onNavigate) {
    this._container = container;
    this._onNavigate = onNavigate;

    const jobs = state.jobApplications || [];

    container.innerHTML = `
      <div class="view-container job-tracker-view">

        <!-- â”€â”€ Header â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ -->
        <div class="tracker-header glass-card">
          <div class="tracker-header-content">
            <div class="tracker-header-title">
              <div class="header-icon-glow">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="2" y="7" width="20" height="14" rx="2"/>
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                </svg>
              </div>
              <div>
                <h2 class="gradient-text-gold">${this._t('jobTracker.pipelineTitle')}</h2>
                <p>${this._headerSummary(jobs)}</p>
              </div>
            </div>

            <div class="tracker-header-actions">
              <div class="input-with-icon search-box">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <label class="sr-only" for="job-search">${this._t('jobTracker.filterLabel')}</label>
                <input type="text" class="text-input input-enhanced" id="job-search"
                       placeholder="${this._t('jobTracker.filterPlaceholder')}" value="${this._escape(this._searchQuery)}" autocomplete="off"/>
              </div>

              <!-- Segmented control is a real radiogroup: it is a choice
                   between two exclusive states, not two independent buttons. -->
              <div class="segmented-control" role="radiogroup" aria-label="Pipeline layout">
                <button type="button" role="radio" aria-checked="${this._viewMode === 'kanban'}"
                        class="segmented-btn ${this._viewMode === 'kanban' ? 'active' : ''}" id="btn-view-kanban">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="18" rx="1"/>
                    <rect x="14" y="3" width="7" height="11" rx="1"/>
                  </svg>
                  Board
                </button>
                <button type="button" role="radio" aria-checked="${this._viewMode === 'table'}"
                        class="segmented-btn ${this._viewMode === 'table' ? 'active' : ''}" id="btn-view-table">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                    <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
                    <line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
                  </svg>
                  Table
                </button>
              </div>

              <button class="btn btn-gold btn-add-job" id="btn-add-job">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                <span>${this._t('jobTracker.addApplication')}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- â”€â”€ Metrics â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ -->
        <div class="tracker-metrics-grid k-stagger" id="tracker-stats">
          ${this._renderStats(jobs)}
        </div>

        <!-- â”€â”€ Pipeline â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ -->
        <div class="pipeline-viewport">
          ${
            jobs.length === 0
              ? this._renderFirstRun()
              : this._viewMode === 'kanban'
                ? this._renderKanbanBoard(jobs)
                : this._renderTableView(jobs)
          }
        </div>

        <!-- â”€â”€ Add / edit dialog â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ -->
        <div class="job-modal-overlay" id="job-modal" hidden aria-hidden="true">
          <div class="job-modal glass-card-elevated" role="dialog" aria-labelledby="job-modal-title" aria-modal="true">
            <div class="job-modal-header">
              <div class="modal-header-info">
                <h3 id="job-modal-title">${this._t('jobTracker.addModalTitle')}</h3>
                <p class="modal-subtitle">${this._t('jobTracker.addModalDesc')}</p>
              </div>
              <button type="button" class="btn btn-ghost btn-icon-sm" id="btn-modal-close" aria-label="Close dialog">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            <form id="job-form" class="job-modal-body" novalidate>
              <div class="form-row form-row-2">
                <div class="field">
                  <label class="input-label" for="job-company">${this._t('jobTracker.companyLabel')} <span class="req" aria-hidden="true">*</span></label>
                  <input type="text" id="job-company" class="text-input input-enhanced" required
                         aria-describedby="job-company-error" placeholder="e.g. Google DeepMind" autocomplete="organization"/>
                  <p class="field-error" id="job-company-error" role="alert" hidden></p>
                </div>
                <div class="field">
                  <label class="input-label" for="job-role">${this._t('jobTracker.roleLabel')} <span class="req" aria-hidden="true">*</span></label>
                  <input type="text" id="job-role" class="text-input input-enhanced" required
                         aria-describedby="job-role-error" placeholder="e.g. Senior AI Engineer"/>
                  <p class="field-error" id="job-role-error" role="alert" hidden></p>
                </div>
              </div>

              <div class="form-row form-row-2">
                <div class="field">
                  <label class="input-label" for="job-location">${this._t('jobTracker.locationLabel')}</label>
                  <input type="text" id="job-location" class="text-input input-enhanced" placeholder="${this._t('jobTracker.locationPlaceholder')}"/>
                </div>
                <div class="field">
                  <label class="input-label" for="job-salary">${this._t('jobTracker.compensationLabel')}</label>
                  <input type="text" id="job-salary" class="text-input input-enhanced" placeholder="e.g. Â£120k â€“ Â£150k + equity"/>
                </div>
              </div>

              <fieldset class="form-row stage-fieldset">
                <legend class="input-label">${this._t('jobTracker.stageSelectLabel')}</legend>
                <div class="stage-picker-grid" id="stage-picker-grid">
                  ${this._stages
                    .map(
                      (s) => `
                    <label class="stage-picker-card" data-stage="${s.id}" style="--stage-color: var(--stage-${s.id});">
                      <input type="radio" name="job-stage-radio" value="${s.id}" class="hidden" />
                      <span class="stage-picker-icon">${this._stageIcon(s.id, 16)}</span>
                      <span class="stage-picker-title">${s.title}</span>
                    </label>
                  `
                    )
                    .join('')}
                </div>
              </fieldset>

              <div class="form-row form-row-2">
                <div class="field">
                  <label class="input-label" for="job-match">${this._t('jobTracker.matchScoreLabel')}</label>
                  <input type="number" id="job-match" class="text-input input-enhanced" min="0" max="100" value="85"
                         aria-describedby="job-match-hint" inputmode="numeric"/>
                  <p class="field-hint" id="job-match-hint">${this._t('jobTracker.matchScoreDesc')}</p>
                </div>
                <div class="field">
                  <label class="input-label" for="job-tags">${this._t('jobTracker.tagsLabel')}</label>
                  <input type="text" id="job-tags" class="text-input input-enhanced"
                         aria-describedby="job-tags-hint" placeholder="${this._t('jobTracker.tagsPlaceholder')}"/>
                  <p class="field-hint" id="job-tags-hint">${this._t('jobTracker.tagsHint')}</p>
                </div>
              </div>

              <div class="form-row field">
                <label class="input-label" for="job-notes">${this._t('jobTracker.notesLabel')}</label>
                <textarea id="job-notes" class="text-input input-enhanced" rows="3"
                          placeholder="${this._t('jobTracker.notesPlaceholder')}"></textarea>
              </div>

              <div class="job-modal-footer">
                <button type="button" class="btn btn-secondary" id="btn-modal-cancel">${this._t('jobTracker.cancel')}</button>
                <button type="submit" class="btn btn-gold" id="btn-modal-save">
                  <span class="btn-label">${this._t('jobTracker.saveApplication')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>

      </div>
    `;

    this._bindEvents(container, state, onNavigate);
  },

  // â”€â”€ Header summary â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Replaces a fixed marketing sentence with the state of the pipeline. On an
  // empty board it says what the screen is for instead of describing features
  // the user has not reached yet.
  _headerSummary(jobs) {
    if (!jobs.length) {
      return this._t('jobTracker.emptyHint');
    }
    const counts = this._stages.map((s) => ({
      s,
      n: jobs.filter((j) => j.stage === s.id).length,
    }));
    const live = counts.filter((c) => c.n && c.s.id !== 'rejected');
    if (!live.length) return `${jobs.length} archived Â· nothing active`;
    return live.map((c) => `${c.n} ${c.s.title.toLowerCase()}`).join(' Â· ');
  },

  // â”€â”€ Metrics â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  _renderStats(jobs) {
    const total = jobs.length;
    const interviewing = jobs.filter((j) => j.stage === 'interview').length;
    const offers = jobs.filter((j) => j.stage === 'offer').length;

    // Only rows that carry a real score participate. Previously an unscored
    // application was averaged in as a zero, so the headline number fell every
    // time the user added a job â€” the opposite of what the action means.
    const scored = jobs.filter(
      (j) => j.matchScore !== undefined && j.matchScore !== null && j.matchScore !== ''
    );
    const avgMatch = scored.length
      ? Math.round(scored.reduce((s, j) => s + (Number(j.matchScore) || 0), 0) / scored.length)
      : null;

    const card = ({ filter, tone, icon, value, label, note }) => {
      const active = filter && this._activeStageFilter === filter;
      const tag = filter ? 'button' : 'div';
      const attrs = filter
        ? `type="button" data-filter="${filter}" aria-pressed="${active}"`
        : 'aria-hidden="false"';
      return `
        <${tag} class="stat-card-mini glass-card ${active ? 'active-filter' : ''}" ${attrs}>
          <div class="stat-icon-wrap ${tone}">${icon}</div>
          <div class="stat-info">
            <div class="stat-val-num">${value}</div>
            <div class="stat-val-label">${label}</div>
          </div>
          ${note ? `<div class="stat-val-note">${note}</div>` : ''}
        </${tag}>`;
    };

    const svg = (paths) =>
      `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

    return [
      card({
        filter: 'all',
        tone: 'violet',
        icon: svg(
          '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>'
        ),
        value: total,
        label: total === 1 ? this._t('jobTracker.statApplication') : this._t('jobTracker.statApplications'),
        note: this._activeStageFilter === 'all' ? this._t('jobTracker.showingAll') : this._t('jobTracker.showAll'),
      }),
      card({
        filter: 'interview',
        tone: 'gold',
        icon: svg(this._stageIcons.interview),
        value: interviewing,
        label: this._t('jobTracker.statInterviewing'),
        note: interviewing ? this._t('jobTracker.filterToThese') : this._t('jobTracker.noneScheduled'),
      }),
      card({
        filter: 'offer',
        tone: 'green',
        icon: svg(this._stageIcons.offer),
        value: offers,
        label: offers === 1 ? this._t('jobTracker.statOffer') : this._t('jobTracker.statOffers'),
        note: offers ? this._t('jobTracker.filterToThese') : this._t('jobTracker.noneYet'),
      }),
      // Suppressed entirely when nothing is scored â€” a "0%" placeholder reads
      // as a bad result rather than as missing data.
      avgMatch === null
        ? card({
            tone: 'blue',
            icon: svg(
              '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>'
            ),
            value: 'â€”',
            label: this._t('jobTracker.statAvgMatch'),
            note: this._t('jobTracker.addScore'),
          })
        : card({
            tone: 'blue',
            icon: svg(
              '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>'
            ),
            value: `${avgMatch}%`,
            label: 'Avg match',
            note: this._t('jobTracker.acrossScored').replace('{n}', scored.length),
          }),
    ].join('');
  },

  // â”€â”€ First run â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // An empty board previously rendered five columns of dashed drop zones. That
  // is a scaffold, not an onboarding: it shows the machinery before the user
  // has any reason to care about it.
  // Keeps the #kanban-board id â€” the board is still the region being described,
  // it just has nothing in it yet, and downstream code (and the e2e suite)
  // treats that id as "the pipeline surface".
  _renderFirstRun() {
    return `
      <div id="kanban-board" class="kanban-board-empty">
      <div class="tracker-first-run glass-card">
        <div class="empty-state-icon empty-state-icon-lg">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="7" width="20" height="14" rx="2"/>
            <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
          </svg>
        </div>
        <h3 class="empty-state-title">${this._t('jobTracker.emptyTracked')}</h3>
        <p class="empty-state-description">
          Add the first role you are chasing. Cards move left to right as you progress â€”
          drag them, or use the arrow keys when a card is focused.
        </p>
        <div class="tracker-first-run-stages" aria-hidden="true">
          ${this._stages
            .map(
              (s, i) => `
            <span class="first-run-stage" style="--stage-color: var(--stage-${s.id});">
              ${this._stageIcon(s.id, 13)} ${s.title}
            </span>
            ${i < this._stages.length - 1 ? '<span class="first-run-arrow">â†’</span>' : ''}
          `
            )
            .join('')}
        </div>
        <button class="btn btn-gold btn-lg" id="btn-empty-add-job">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add your first application
        </button>
      </div>
      </div>
    `;
  },

  // â”€â”€ Kanban â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  _filter(jobs) {
    const q = this._searchQuery.toLowerCase().trim();
    return jobs.filter((j) => {
      if (this._activeStageFilter !== 'all' && j.stage !== this._activeStageFilter) return false;
      if (!q) return true;
      return (
        String(j.company || '')
          .toLowerCase()
          .includes(q) ||
        String(j.role || '')
          .toLowerCase()
          .includes(q) ||
        String(j.location || '')
          .toLowerCase()
          .includes(q) ||
        (j.tags || []).some((t) => String(t).toLowerCase().includes(q))
      );
    });
  },

  _renderKanbanBoard(jobs) {
    const filteredJobs = this._filter(jobs);

    return `
      <div class="kanban-board" id="kanban-board">
        ${this._stages
          .map((stage) => {
            const stageJobs = filteredJobs.filter((j) => j.stage === stage.id);
            return `
              <section class="kanban-column glass-card" data-stage="${stage.id}"
                       style="--stage-color: var(--stage-${stage.id}); --stage-bg-dim: var(--stage-${stage.id}-dim);"
                       aria-label="${stage.title}, ${stageJobs.length} application${stageJobs.length === 1 ? '' : 's'}">
                <div class="kanban-column-header">
                  <div class="kanban-column-title">
                    <span class="stage-icon-badge">${this._stageIcon(stage.id, 13)}</span>
                    <span class="stage-name">${stage.title}</span>
                    <span class="column-count-pill">${stageJobs.length}</span>
                  </div>
                  <button class="btn-col-add" data-stage="${stage.id}"
                          aria-label="Add application to ${stage.title}" title="${this._t('jobTracker.addToStage').replace('{stage}', stage.title)}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </button>
                </div>

                <div class="kanban-column-body k-stagger" data-stage="${stage.id}">
                  ${
                    stageJobs.length === 0
                      ? `<div class="kanban-empty-drop" data-stage="${stage.id}">
                          <span class="kanban-empty-hint">${this._escape(stage.subtitle)}</span>
                          <button type="button" class="kanban-empty-add" data-stage="${stage.id}">${this._t('jobTracker.addHere')}</button>
                         </div>`
                      : stageJobs.map((job) => this._renderKanbanCard(job, stage)).join('')
                  }
                </div>
              </section>
            `;
          })
          .join('')}
      </div>
    `;
  },

  _renderKanbanCard(job, stage) {
    const hasScore =
      job.matchScore !== undefined && job.matchScore !== null && job.matchScore !== '';
    const score = Number(job.matchScore) || 0;
    const scoreClass = score >= 85 ? 'score-high' : score >= 70 ? 'score-mid' : 'score-low';
    const initial = (job.company || 'C').charAt(0).toUpperCase();
    const stageIndex = this._stages.findIndex((s) => s.id === stage.id);

    return `
      <article class="kanban-card glass-card-elevated" data-id="${job.id}" data-stage-index="${stageIndex}"
               draggable="true" tabindex="0" role="button"
               aria-label="${this._escape(job.role)} at ${this._escape(job.company)}, ${stage.title}. Press Enter to edit, left or right arrow to change stage.">
        <div class="card-accent-bar"></div>

        <div class="card-top-row">
          <div class="company-brand">
            <span class="company-avatar" aria-hidden="true">${this._escape(initial)}</span>
            <span class="company-name">${this._escape(job.company)}</span>
          </div>
          ${
            hasScore
              ? `<span class="match-score-badge ${scoreClass}" title="${this._t('jobTracker.cvMatchScore')}">${score}%</span>`
              : ''
          }
        </div>

        <div class="role-title">${this._escape(job.role)}</div>

        <div class="card-details-row">
          ${
            job.location
              ? `<span class="detail-badge">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  ${this._escape(job.location)}
                </span>`
              : ''
          }
          ${
            job.salary
              ? `<span class="detail-badge">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                  ${this._escape(job.salary)}
                </span>`
              : ''
          }
        </div>

        ${
          job.notes
            ? `<div class="card-notes-preview">${this._escape(
                job.notes.length > 80 ? job.notes.slice(0, 80) + 'â€¦' : job.notes
              )}</div>`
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
          <span class="job-date-text">${this._escape(job.date || this._t('jobTracker.recentlyAdded'))}</span>
          <div class="card-actions-group">
            <button class="btn-card-action btn-edit-job" data-id="${job.id}" aria-label="Edit ${this._escape(job.company)} application">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn-card-action btn-card-danger btn-delete-job" data-id="${job.id}" aria-label="Delete ${this._escape(job.company)} application">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
            </button>
          </div>
        </div>
      </article>
    `;
  },

  // â”€â”€ Table â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  _renderTableView(jobs) {
    const filteredJobs = this._filter(jobs);

    return `
      <div class="table-container glass-card">
        <table class="pipeline-table">
          <caption class="sr-only">${this._t('jobTracker.jobsShown').replace('{n}', filteredJobs.length)}</caption>
          <thead>
            <tr>
              <th scope="col">${this._t('jobTracker.companyLabel')}</th>
              <th scope="col">${this._t('jobTracker.roleLabel')}</th>
              <th scope="col">${this._t('jobTracker.stageSelectLabel')}</th>
              <th scope="col">${this._t('jobTracker.locationLabel')}</th>
              <th scope="col">${this._t('jobTracker.compensationLabel')}</th>
              <th scope="col" class="th-num">${this._t('jobTracker.matchHeader')}</th>
              <th scope="col">${this._t('jobTracker.addedHeader')}</th>
              <th scope="col" class="th-actions">${this._t('jobTracker.actionsHeader')}</th>
            </tr>
          </thead>
          <tbody>
            ${
              filteredJobs.length === 0
                ? `<tr><td colspan="8" class="table-empty">${
                    this._searchQuery.trim()
                      ? this._t('jobTracker.noMatches').replace('{q}', this._escape(this._searchQuery)).replace('{n}', jobs.length)
                      : this._t('jobTracker.noStageJobs')
                  }</td></tr>`
                : filteredJobs
                    .map((job) => {
                      const stageObj =
                        this._stages.find((s) => s.id === job.stage) || this._stages[1];
                      const hasScore =
                        job.matchScore !== undefined &&
                        job.matchScore !== null &&
                        job.matchScore !== '';
                      const score = Number(job.matchScore) || 0;
                      const scoreClass =
                        score >= 85 ? 'score-high' : score >= 70 ? 'score-mid' : 'score-low';
                      return `
                        <tr class="table-row-interactive btn-edit-job" data-id="${job.id}" tabindex="0">
                          <td class="td-company">
                            <span class="company-avatar" style="--stage-color: var(--stage-${stageObj.id});" aria-hidden="true">${this._escape((job.company || 'C').charAt(0).toUpperCase())}</span>
                            <strong>${this._escape(job.company)}</strong>
                          </td>
                          <td class="td-role">${this._escape(job.role)}</td>
                          <td>
                            <span class="stage-badge" style="--stage-color: var(--stage-${stageObj.id}); --stage-bg-dim: var(--stage-${stageObj.id}-dim);">
                              ${this._stageIcon(stageObj.id, 12)} ${stageObj.title}
                            </span>
                          </td>
                          <td>${this._escape(job.location || 'â€”')}</td>
                          <td>${this._escape(job.salary || 'â€”')}</td>
                          <td class="td-num">${hasScore ? `<span class="match-score-badge ${scoreClass}">${score}%</span>` : 'â€”'}</td>
                          <td class="td-date">${this._escape(job.date || 'â€”')}</td>
                          <td class="td-actions">
                            <button class="btn btn-ghost btn-xs btn-edit-job" data-id="${job.id}">${this._t('jobTracker.edit')}</button>
                            <button class="btn btn-ghost btn-xs btn-danger-text btn-delete-job" data-id="${job.id}">${this._t('jobTracker.delete')}</button>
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

  // â”€â”€ Events â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  _bindEvents(container, state, onNavigate) {
    const rerender = () => this.render(container, Store._state, onNavigate);

    container.querySelector('#btn-view-kanban')?.addEventListener('click', () => {
      if (this._viewMode === 'kanban') return;
      this._viewMode = 'kanban';
      rerender();
    });

    container.querySelector('#btn-view-table')?.addEventListener('click', () => {
      if (this._viewMode === 'table') return;
      this._viewMode = 'table';
      rerender();
    });

    // Stat cards double as stage filters. Toggling off returns to 'all'.
    container.querySelectorAll('.stat-card-mini[data-filter]').forEach((card) => {
      card.addEventListener('click', () => {
        const filter = card.dataset.filter;
        this._activeStageFilter =
          filter === 'all' || this._activeStageFilter === filter ? 'all' : filter;
        rerender();
      });
    });

    // Every "add" affordance funnels into one modal, pre-seeded with the stage
    // the user clicked from, so the common case needs no extra choice.
    const openAdd = (trigger, stage) => {
      this._editingId = null;
      this._lastTrigger = trigger || null;
      this._openModal(null, stage || 'applied');
    };

    container.querySelectorAll('.btn-col-add, .kanban-empty-add').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openAdd(btn, btn.dataset.stage);
      });
    });

    container
      .querySelector('#btn-add-job')
      ?.addEventListener('click', (e) => openAdd(e.currentTarget));
    container
      .querySelector('#btn-empty-add-job')
      ?.addEventListener('click', (e) => openAdd(e.currentTarget));

    // â”€â”€ Modal dismissal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const closeModal = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      this._closeModal();
    };

    container.querySelector('#btn-modal-close')?.addEventListener('click', closeModal);
    container.querySelector('#btn-modal-cancel')?.addEventListener('click', closeModal);

    const modalEl = container.querySelector('#job-modal');
    if (modalEl) {
      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) closeModal(e);
      });
    }

    // Escape closes; Tab is trapped inside the dialog so keyboard focus cannot
    // wander onto the inert page behind the scrim.
    const onKeyDown = (e) => {
      const modal = this._container?.querySelector('#job-modal');
      const isOpen = modal && (modal.classList.contains('is-open') || !modal.hidden);
      if (!isOpen) return;

      if (e.key === 'Escape' || e.keyCode === 27) {
        e.preventDefault();
        this._closeModal();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = [
          ...modal.querySelectorAll(
            'button, input:not(.hidden), textarea, select, [tabindex]:not([tabindex="-1"])'
          ),
        ].filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    if (this._modalKeyHandler) {
      document.removeEventListener('keydown', this._modalKeyHandler);
    }
    this._modalKeyHandler = onKeyDown;
    document.addEventListener('keydown', this._modalKeyHandler);

    container.querySelector('#job-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._saveJob(container);
    });

    // Clear a field's error the moment the user starts fixing it â€” leaving it
    // on screen while they type reads as "still wrong".
    ['#job-company', '#job-role'].forEach((sel) => {
      container.querySelector(sel)?.addEventListener('input', (e) => {
        if (e.target.value.trim()) this._clearFieldError(e.target);
      });
    });

    // â”€â”€ Search â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // Filters in place rather than re-rendering: the board keeps its scroll
    // position and cards do not flash out and back in on every keystroke.
    container.querySelector('#job-search')?.addEventListener('input', (e) => {
      this._searchQuery = e.target.value;
      const q = this._searchQuery.toLowerCase().trim();

      if (this._viewMode === 'kanban') {
        container.querySelectorAll('.kanban-column').forEach((col) => {
          let visible = 0;
          col.querySelectorAll('.kanban-card').forEach((card) => {
            const company = card.querySelector('.company-name')?.textContent.toLowerCase() || '';
            const role = card.querySelector('.role-title')?.textContent.toLowerCase() || '';
            const match = !q || company.includes(q) || role.includes(q);
            card.style.display = match ? '' : 'none';
            if (match) visible++;
          });
          const pill = col.querySelector('.column-count-pill');
          if (pill) pill.textContent = String(visible);
          col.classList.toggle('column-filtered-empty', q !== '' && visible === 0);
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
    const openEdit = (id, trigger) => {
      const job = (Store._state.jobApplications || []).find((j) => j.id === id);
      if (!job) return;
      this._editingId = id;
      this._lastTrigger = trigger || null;
      this._openModal(job);
    };

    container.querySelectorAll('.kanban-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-card-action')) return;
        openEdit(card.dataset.id, card);
      });

      // Keyboard parity with drag-and-drop. Without this a keyboard-only user
      // can read the board but can never advance an application on it.
      card.addEventListener('keydown', (e) => {
        if (e.target.closest('.btn-card-action')) return;

        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openEdit(card.dataset.id, card);
          return;
        }

        const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!delta) return;
        e.preventDefault();

        const current = Number(card.dataset.stageIndex);
        const next = current + delta;
        if (next < 0 || next >= this._stages.length) return;
        this._moveJob(card.dataset.id, this._stages[next].id, { refocus: true });
      });
    });

    container.querySelectorAll('.btn-edit-job').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.btn-delete-job')) return;
        e.stopPropagation();
        openEdit(el.dataset.id, el);
      });
    });

    container.querySelectorAll('.table-row-interactive').forEach((row) => {
      row.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        openEdit(row.dataset.id, row);
      });
    });

    // Destructive, but trivially reversible â€” so it is reversible rather than
    // confirmed. A confirm() dialog costs every user a click to protect
    // against a mistake that Undo already covers.
    container.querySelectorAll('.btn-delete-job').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const id = btn.dataset.id;
        const s = Store._state;
        const list = s.jobApplications || [];
        const index = list.findIndex((j) => j.id === id);
        if (index === -1) return;

        const removed = list[index];
        Store.deleteJobApplication(id);
        this.render(container, s, this._onNavigate);

        this._showUndoToast(container, this._t('jobTracker.removedToast').replace('{n}', removed.company || this._t('jobTracker.applicationNoun')), () => {
          Store.addJobApplication(removed);
          this.render(container, Store._state, this._onNavigate);
        });
      });
    });
  },

  // Single path for every stage change â€” drag, keyboard, or otherwise â€” so the
  // persistence and re-render behaviour cannot drift between them.
  _moveJob(id, newStage, { refocus = false } = {}) {
    const job = (Store._state.jobApplications || []).find((j) => j.id === id);
    if (!job || job.stage === newStage) return;

    Store.updateJobStage(id, newStage);

    this.render(this._container, Store._state, this._onNavigate);

    if (refocus) {
      const moved = this._container?.querySelector(`.kanban-card[data-id="${id}"]`);
      moved?.focus();
      this._announce(`Moved to ${this._stages.find((s) => s.id === newStage)?.title || newStage}`);
    }
  },

  // Off-screen live region: a card silently jumping columns is invisible to a
  // screen reader, so the outcome is spoken.
  _announce(message) {
    let region = document.getElementById('tracker-live-region');
    if (!region) {
      region = document.createElement('div');
      region.id = 'tracker-live-region';
      region.className = 'sr-only';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    region.textContent = message;
  },

  _showUndoToast(container, message, onUndo) {
    container.querySelector('#tracker-undo-toast')?.remove();

    const toast = document.createElement('div');
    toast.id = 'tracker-undo-toast';
    toast.className = 'k-undo-toast tracker-undo-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    const label = document.createElement('span');
    label.textContent = message;

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'k-undo-btn';
    undoBtn.textContent = this._t('chat.undo');

    toast.append(label, undoBtn);
    container.appendChild(toast);

    const dismiss = () => {
      clearTimeout(timer);
      toast.remove();
    };
    const timer = setTimeout(dismiss, 6000);
    undoBtn.addEventListener('click', () => {
      dismiss();
      onUndo();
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
        // Highlight only the columns the card is not already in.
        container.querySelectorAll('.kanban-column').forEach((col) => {
          if (col.dataset.stage !== card.closest('.kanban-column')?.dataset.stage) {
            col.classList.add('drop-candidate');
          }
        });
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        container.querySelectorAll('.kanban-column').forEach((col) => {
          col.classList.remove('drop-candidate');
        });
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
        if (!col.contains(e.relatedTarget)) col.classList.remove('drag-over');
      });

      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain') || draggedId;
        const newStage = col.dataset.stage;
        if (!id || !newStage) return;
        this._moveJob(id, newStage);
      });
    });
  },

  // â”€â”€ Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  _openModal(job, defaultStage = 'applied') {
    const modal = this._container?.querySelector('#job-modal');
    const title = this._container?.querySelector('#job-modal-title');
    if (!modal) return;

    if (title) title.textContent = job ? this._t('jobTracker.editModalTitle') : this._t('jobTracker.addModalTitle');

    const saveBtn = this._container.querySelector('#btn-modal-save .btn-label');
    if (saveBtn) saveBtn.textContent = job ? this._t('jobTracker.saveChangesBtn') : this._t('jobTracker.saveApplication');

    const companyEl = this._container.querySelector('#job-company');
    const roleEl = this._container.querySelector('#job-role');
    const locationEl = this._container.querySelector('#job-location');
    const salaryEl = this._container.querySelector('#job-salary');
    const matchEl = this._container.querySelector('#job-match');
    const tagsEl = this._container.querySelector('#job-tags');
    const notesEl = this._container.querySelector('#job-notes');

    if (companyEl) companyEl.value = job?.company || '';
    if (roleEl) roleEl.value = job?.role || '';
    if (locationEl) locationEl.value = job?.location || '';
    if (salaryEl) salaryEl.value = job?.salary || '';
    if (matchEl) matchEl.value = job?.matchScore ?? 85;
    if (tagsEl) tagsEl.value = (job?.tags || []).join(', ');
    if (notesEl) notesEl.value = job?.notes || '';

    [companyEl, roleEl].forEach((el) => el && this._clearFieldError(el));

    const targetStage = job?.stage || defaultStage;
    const stageCards = this._container.querySelectorAll('.stage-picker-card');
    stageCards.forEach((card) => {
      const radio = card.querySelector('input[type="radio"]');
      if (!radio) return;
      const isSelected = radio.value === targetStage;
      radio.checked = isSelected;
      card.classList.toggle('selected', isSelected);

      card.onclick = (e) => {
        e.preventDefault();
        stageCards.forEach((c) => {
          c.classList.remove('selected');
          const r = c.querySelector('input[type="radio"]');
          if (r) r.checked = false;
        });
        card.classList.add('selected');
        radio.checked = true;
      };
    });

    modal.hidden = false;
    modal.removeAttribute('hidden');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    modal.style.removeProperty('display');
    if (getComputedStyle(modal).display === 'none') {
      modal.style.setProperty('display', 'flex', 'important');
    }

    document.body.style.overflow = 'hidden';

    setTimeout(() => companyEl?.focus(), 50);
  },

  _closeModal() {
    const modal = this._container?.querySelector('#job-modal');
    if (modal) {
      modal.hidden = true;
      modal.setAttribute('hidden', '');
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      modal.style.setProperty('display', 'none', 'important');
    }
    const form = this._container?.querySelector('#job-form');
    if (form) form.reset();
    ['#job-company', '#job-role'].forEach((sel) => {
      const el = this._container?.querySelector(sel);
      if (el) this._clearFieldError(el);
    });
    const saveBtn = this._container?.querySelector('#btn-modal-save');
    saveBtn?.classList.remove('is-loading');
    saveBtn?.removeAttribute('aria-busy');

    this._editingId = null;
    document.body.style.overflow = '';

    // Focus goes back where it came from, so keyboard users are not dumped at
    // the top of the document after every save or cancel.
    const trigger = this._lastTrigger;
    this._lastTrigger = null;
    if (trigger && document.body.contains(trigger)) {
      trigger.focus();
    } else {
      this._container?.querySelector('#btn-add-job')?.focus();
    }
  },

  // â”€â”€ Validation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  _setFieldError(input, message) {
    if (!input) return;
    input.setAttribute('aria-invalid', 'true');
    const msg = this._container?.querySelector(`#${input.id}-error`);
    if (msg) {
      msg.textContent = message;
      msg.hidden = false;
    }
  },

  _clearFieldError(input) {
    if (!input) return;
    input.removeAttribute('aria-invalid');
    const msg = this._container?.querySelector(`#${input.id}-error`);
    if (msg) {
      msg.textContent = '';
      msg.hidden = true;
    }
  },

  _saveJob(container) {
    const companyEl = container.querySelector('#job-company');
    const roleEl = container.querySelector('#job-role');
    const company = companyEl?.value.trim();
    const role = roleEl?.value.trim();

    // Errors sit under the field that caused them and focus moves to the first
    // one. The previous alert() named the problem but left the user to find it.
    let firstInvalid = null;
    if (!company) {
      this.this._setFieldError(companyEl, this._t('jobTracker.companyRequired'));
      firstInvalid = firstInvalid || companyEl;
    } else {
      this._clearFieldError(companyEl);
    }
    if (!role) {
      this.this._setFieldError(roleEl, this._t('jobTracker.roleRequired'));
      firstInvalid = firstInvalid || roleEl;
    } else {
      this._clearFieldError(roleEl);
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const location = container.querySelector('#job-location')?.value.trim() || '';
    const salary = container.querySelector('#job-salary')?.value.trim() || '';
    const selectedRadio = container.querySelector('input[name="job-stage-radio"]:checked');
    const stage = selectedRadio ? selectedRadio.value : 'applied';
    const rawMatch = container.querySelector('#job-match')?.value;
    const matchScore =
      rawMatch === '' || rawMatch === undefined || rawMatch === null
        ? null
        : Math.min(100, Math.max(0, Number(rawMatch) || 0));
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

    const isEdit = Boolean(this._editingId);
    if (isEdit) {
      Store.updateJob(this._editingId, payload);
    } else {
      Store.addJobApplication(payload);
    }

    this._closeModal();
    this.render(container, Store._state, this._onNavigate);

    // Confirm the write happened. Without this the dialog just vanishes and
    // the user has to hunt the board for their card to know it worked.
    this._announce(isEdit ? `${company} updated` : `${company} added to ${stage}`);
    this._flashNewest(container, company);
  },

  // Brief highlight on the card that was just written, so the eye is led to
  // the result instead of scanning five columns for it.
  _flashNewest(container, company) {
    const cards = [...container.querySelectorAll('.kanban-card')];
    const target = cards.find((c) => c.querySelector('.company-name')?.textContent === company);
    if (!target) return;
    target.classList.add('card-just-saved');
    setTimeout(() => target.classList.remove('card-just-saved'), 1400);
  },

  _escape(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },
};

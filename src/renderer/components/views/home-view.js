// Kairos AI — Home Dashboard View (v5.0)
//
// This screen previously rendered a demo: it greeted "Alex", reported 48
// resumes tailored, a 94.2% average ATS match, 12 tracked applications and two
// offers from "OpenAI & Vercel", and listed three documents that did not exist.
// None of it came from state — the numbers were literal defaults and the cards
// were static markup. On the app's highest-traffic screen that is a trust
// defect: a user with an empty workspace was shown someone else's career, and a
// user with a real workspace was shown numbers that ignored it.
//
// Everything below is derived from `state`. Where there is nothing to show, the
// view says so and offers the action that fixes it, rather than inventing data.
//
// XSS: this view now renders user-controlled strings (usernames, company names,
// job titles, conversation titles), so every interpolation is escaped.
window.KairosHomeView = {
  render(container, state, onNavigate) {
    const escapeHtml = (str) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

    const jobs = state.jobApplications || [];
    const chats = state.chatConversations || [];
    const documents = state.documents || [];
    const activity = state.recentActivity || [];

    // ── Derived metrics ──────────────────────────────────────────────────
    // Each of these is countable from what the user actually has. Metrics that
    // cannot be computed honestly (an "ATS match rate" with no scoring run, a
    // month-over-month trend with no history) are not shown at all — a number
    // the product cannot stand behind is worse than no number.
    const stageOf = (job) => String(job.stage || '').toLowerCase();
    const activeStages = ['applied', 'interview', 'interviewing', 'offer'];
    const activeApplications = jobs.filter((j) => activeStages.includes(stageOf(j))).length;
    const interviewing = jobs.filter((j) => stageOf(j).startsWith('interview')).length;
    const offers = jobs.filter((j) => stageOf(j) === 'offer').length;

    const scored = jobs.filter((j) => typeof j.matchScore === 'number');
    const avgMatch = scored.length
      ? Math.round(scored.reduce((sum, j) => sum + j.matchScore, 0) / scored.length)
      : null;

    const isFirstRun = !jobs.length && !chats.length && !documents.length;

    // ── Greeting ─────────────────────────────────────────────────────────
    const user = state.currentUser || {};
    const displayName = user.full_name || user.fullName || user.username || '';
    const hour = new Date().getHours();
    const partOfDay = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const greeting = displayName
      ? `${partOfDay}, <span class="gradient-text">${escapeHtml(displayName.split(' ')[0])}</span>`
      : partOfDay;

    // The subtitle summarises the real pipeline. With an empty workspace it
    // states the situation plainly instead of pretending there is progress.
    const subtitle = isFirstRun
      ? 'Nothing tracked yet. Start with a resume, a conversation, or your first application — everything you create here stays on this machine.'
      : [
          activeApplications
            ? `<strong>${activeApplications} active application${activeApplications === 1 ? '' : 's'}</strong>`
            : null,
          interviewing ? `<strong>${interviewing} at interview stage</strong>` : null,
          offers ? `<strong>${offers} offer${offers === 1 ? '' : 's'}</strong>` : null,
          chats.length
            ? `<strong>${chats.length} saved conversation${chats.length === 1 ? '' : 's'}</strong>`
            : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Your workspace is ready.';

    // ── Stat cards ───────────────────────────────────────────────────────
    // Built from a list so an unavailable metric is omitted rather than
    // filled with a placeholder.
    const icon = (paths) =>
      `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

    const metrics = [
      {
        tone: 'violet',
        value: jobs.length,
        label: jobs.length === 1 ? 'Application tracked' : 'Applications tracked',
        note: activeApplications ? `${activeApplications} still active` : 'None active yet',
        icon: icon(
          '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>'
        ),
      },
      {
        tone: 'blue',
        value: interviewing,
        label: 'At interview stage',
        note: offers ? `${offers} offer${offers === 1 ? '' : 's'} received` : 'No offers yet',
        icon: icon(
          '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/>'
        ),
      },
      {
        tone: 'gold',
        value: documents.length,
        label: documents.length === 1 ? 'Document' : 'Documents',
        note: 'Resumes, letters and exports',
        icon: icon(
          '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>'
        ),
      },
      // Only rendered once at least one application carries a real score.
      avgMatch !== null
        ? {
            tone: 'green',
            value: `${avgMatch}%`,
            label: 'Average match score',
            note: `Across ${scored.length} scored application${scored.length === 1 ? '' : 's'}`,
            icon: icon('<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'),
          }
        : {
            tone: 'green',
            value: chats.length,
            label: chats.length === 1 ? 'Conversation' : 'Conversations',
            note: 'Saved AI threads',
            icon: icon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
          },
    ];

    const metricsHtml = metrics
      .map(
        (m) => `
          <div class="stat-card">
            <div class="stat-card-icon ${m.tone}">${m.icon}</div>
            <div class="stat-card-value">${escapeHtml(m.value)}</div>
            <div class="stat-card-label">${escapeHtml(m.label)}</div>
            <div class="stat-card-note">${escapeHtml(m.note)}</div>
          </div>`
      )
      .join('');

    // ── Continue working ─────────────────────────────────────────────────
    // Both collections are unshift-ordered (newest first), so the head of each
    // is genuinely the most recent thing the user touched.
    const resumeItems = [
      ...documents.slice(0, 2).map((doc) => ({
        tone: 'violet',
        title: doc.title || 'Untitled document',
        description: doc.type ? `Document · ${doc.type}` : 'Document',
        action: 'Open',
        tab: 'documents',
        icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
      })),
      ...jobs.slice(0, 2).map((job) => ({
        tone: 'gold',
        title: [job.role, job.company].filter(Boolean).join(' @ ') || 'Untitled application',
        description: job.stage ? `Stage: ${job.stage}` : 'No stage set',
        action: 'View',
        tab: 'job-tracker',
        icon: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
      })),
      ...chats.slice(0, 2).map((chat) => ({
        tone: 'blue',
        title: chat.title || 'Untitled conversation',
        description: `${(chat.messages || []).length} message${(chat.messages || []).length === 1 ? '' : 's'}`,
        action: 'Open',
        tab: 'chat',
        icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
      })),
    ].slice(0, 4);

    const emptyState = (title, description, actionLabel, tab) => `
      <div class="empty-state">
        <div class="empty-state-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
          </svg>
        </div>
        <div class="empty-state-title">${escapeHtml(title)}</div>
        <div class="empty-state-description">${escapeHtml(description)}</div>
        ${
          actionLabel
            ? `<button class="btn btn-secondary btn-sm empty-state-action" data-goto="${escapeHtml(tab)}">${escapeHtml(actionLabel)}</button>`
            : ''
        }
      </div>`;

    const resumeHtml = resumeItems.length
      ? `<div class="list k-stagger home-list">
          ${resumeItems
            .map(
              (item, i) => `
            <div class="list-item card-interactive" data-goto="${escapeHtml(item.tab)}" role="button" tabindex="0" data-index="${i}">
              <div class="avatar avatar-${item.tone}">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${item.icon}</svg>
              </div>
              <div class="list-item-content">
                <div class="list-item-title">${escapeHtml(item.title)}</div>
                <div class="list-item-description">${escapeHtml(item.description)}</div>
              </div>
              <span class="list-item-cta">${escapeHtml(item.action)}</span>
            </div>`
            )
            .join('')}
        </div>`
      : emptyState(
          'Nothing in progress',
          'Documents, applications and conversations you work on will appear here so you can pick up where you left off.',
          'Build a resume',
          'cv'
        );

    // ── Recent activity ──────────────────────────────────────────────────
    const activityHtml = activity.length
      ? `<div class="list k-stagger home-list">
          ${activity
            .map(
              (item) => `
            <div class="list-item">
              <div class="avatar avatar-sm avatar-violet">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <div class="list-item-content">
                <div class="list-item-title">${escapeHtml(item.title)}</div>
                <div class="list-item-description">${escapeHtml(item.time)}</div>
              </div>
              ${item.badge ? `<span class="badge badge-violet">${escapeHtml(item.badge)}</span>` : ''}
            </div>`
            )
            .join('')}
        </div>`
      : emptyState(
          'No activity yet',
          'Your recent generations, edits and application changes will be listed here.',
          null,
          null
        );

    // ── Next steps ───────────────────────────────────────────────────────
    // Replaces the "Smart AI Recommendations" cards, which were two hardcoded
    // suggestions referencing a Vercel application and a model launch. These
    // are real, always-valid entry points and adapt to what is missing.
    const nextSteps = [
      !documents.length && {
        tab: 'cv',
        title: 'Build your first resume',
        body: 'Import an existing CV or start from a template, then tailor it to a specific role.',
        path: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
      },
      !jobs.length && {
        tab: 'job-tracker',
        title: 'Track an application',
        body: 'Keep every role, stage and next step on one board instead of in a spreadsheet.',
        path: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
      },
      !state.settings?.apiKey && {
        tab: 'settings',
        title: 'Connect a model provider',
        body: 'Add an API key to enable AI generation. Keys are encrypted with your OS keychain.',
        path: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
      },
      {
        tab: 'chat',
        title: 'Ask about a role',
        body: 'Use chat to research a company, rehearse interview answers, or rewrite a bullet point.',
        path: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
      },
    ]
      .filter(Boolean)
      .slice(0, 2);

    const nextStepsHtml = nextSteps
      .map(
        (step) => `
        <div class="card card-interactive card-highlighted next-step" data-goto="${escapeHtml(step.tab)}" role="button" tabindex="0">
          <div class="next-step-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${step.path}</svg>
          </div>
          <div class="card-title">${escapeHtml(step.title)}</div>
          <div class="card-body">${escapeHtml(step.body)}</div>
        </div>`
      )
      .join('');

    container.innerHTML = `
      <div class="view-container home-view">
        <!-- Hero: the product's opening statement. A stage panel with an
             aurora backdrop and a gradient headline — the same "surface"
             vocabulary as the rest of the app, but weighted as the page's
             centre of gravity. -->
        <div class="home-hero k-stage">
          <span class="k-stage-sheen" aria-hidden="true"></span>
          <div class="hero-content">
            <span class="hero-badge k-eyebrow">
              <span class="badge-dot" aria-hidden="true"></span>
              Local workspace · Your data stays on this device
            </span>
            <h1 class="hero-title">${greeting}</h1>
            <p class="hero-subtitle">${subtitle}</p>
            <div class="hero-actions">
              <button class="btn btn-gold btn-lg" id="btn-hero-cv">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                </svg>
                Tailor a resume
              </button>
              <button class="btn btn-secondary btn-lg" id="btn-hero-chat">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
                Open chat
              </button>
              <button class="btn btn-ghost btn-lg" id="btn-hero-tracker">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                </svg>
                Job tracker
              </button>
            </div>
          </div>
        </div>

        <!-- Metrics -->
        <div class="card-grid card-grid-4 k-stagger home-metrics">${metricsHtml}</div>

        <!-- Two columns -->
        <div class="home-columns">
          <div class="home-column">
            <div class="k-section-head">
              <h2 class="k-section-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                Continue working
              </h2>
              ${documents.length ? '<button class="btn btn-ghost btn-sm" id="btn-view-all-docs">View all</button>' : ''}
            </div>
            ${resumeHtml}

            <div class="k-section-head" style="margin-top: var(--sp-6)">
              <h2 class="k-section-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
                Next steps
              </h2>
            </div>
            <div class="card-grid card-grid-2 k-stagger">${nextStepsHtml}</div>
          </div>

          <div class="home-column">
            <div class="k-section-head">
              <h2 class="k-section-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                Recent activity
              </h2>
            </div>
            ${activityHtml}
          </div>
        </div>
      </div>
    `;

    // ── Bindings ─────────────────────────────────────────────────────────
    container.querySelector('#btn-hero-cv')?.addEventListener('click', () => onNavigate('cv'));
    container.querySelector('#btn-hero-chat')?.addEventListener('click', () => onNavigate('chat'));
    container
      .querySelector('#btn-hero-tracker')
      ?.addEventListener('click', () => onNavigate('job-tracker'));
    container
      .querySelector('#btn-view-all-docs')
      ?.addEventListener('click', () => onNavigate('documents'));

    // One delegated handler for every [data-goto] card. Keyboard users get the
    // same affordance as mouse users — these are role="button" with tabindex,
    // so Enter and Space must activate them.
    container.querySelectorAll('[data-goto]').forEach((el) => {
      const go = () => onNavigate(el.dataset.goto);
      el.addEventListener('click', go);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      });
    });
  },
};

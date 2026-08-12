// Kairos AI — Team View v3.0
// XSS Protection: Team member names and roles are mock data (static)
// Last reviewed: 2026-07-26
/* global Store, KairosIcons */

const TeamView = (() => {
  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);
  // XSS Protection: all interpolated member/doc/activity fields are escaped so
  // the view stays safe even if the mock roster is later wired to real data.
  function _escape(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  const MOCK_MEMBERS = [
    {
      id: 'm-1',
      name: 'You',
      role: 'Owner',
      avatar: 'user',
      status: 'online',
      lastActive: 'Now',
      contributions: 48,
    },
    {
      id: 'm-2',
      name: 'Alex Reyes',
      role: 'Career Advisor',
      avatar: 'user',
      status: 'online',
      lastActive: '5m ago',
      contributions: 12,
    },
    {
      id: 'm-3',
      name: 'Jordan Kim',
      role: 'Resume Reviewer',
      avatar: 'user',
      status: 'offline',
      lastActive: '2h ago',
      contributions: 7,
    },
    {
      id: 'm-4',
      name: 'Sam Patel',
      role: 'Technical Mentor',
      avatar: 'user',
      status: 'away',
      lastActive: '30m ago',
      contributions: 22,
    },
  ];

  const SHARED_DOCS = [
    {
      id: 'sd-1',
      name: 'Senior Engineer Resume Template 2026.tex',
      sharedBy: 'Alex Reyes',
      date: '2026-07-22',
      comments: 3,
    },
    {
      id: 'sd-2',
      name: 'Interview Prep Notes — System Design.md',
      sharedBy: 'Sam Patel',
      date: '2026-07-20',
      comments: 7,
    },
    {
      id: 'sd-3',
      name: 'ATS Optimization Checklist.md',
      sharedBy: 'You',
      date: '2026-07-18',
      comments: 1,
    },
  ];

  function render(container) {
    container.innerHTML = `
      <div class="team-layout">
        <!-- Header -->
        <div class="team-header">
          <div>
            <h1 class="team-title">${t('team.title')}</h1>
            <p class="team-subtitle">${t('team.subtitle')}</p>
          </div>
          <button class="btn-team-invite" id="btn-team-invite">+ ${t('team.invite')}</button>
        </div>

        <div class="team-body">
          <!-- Left Column -->
          <div class="team-left">
            <!-- Members -->
            <div class="team-section">
              <div class="team-section-header">
                <h3 class="team-section-title">${t('team.members')} <span class="team-member-count">${MOCK_MEMBERS.length}</span></h3>
              </div>
              <div class="team-members-list">
                ${MOCK_MEMBERS.map(
                  (m) => `
                  <div class="team-member-card">
                    <div class="team-member-avatar-wrap">
                      <div class="team-member-avatar">${KairosIcons.get(m.avatar, 18)}</div>
                      <div class="team-status-dot team-status-${m.status}"></div>
                    </div>
                    <div class="team-member-info">
                      <div class="team-member-name">${_escape(m.name)} ${m.id === 'm-1' ? `<span class="team-you-badge">${t('team.you')}</span>` : ''}</div>
                      <div class="team-member-role">${_escape(m.role)}</div>
                      <div class="team-member-last">${t('team.lastActive').replace('{n}', _escape(m.lastActive))}</div>
                    </div>
                    <div class="team-member-contribs">
                      <div class="team-contrib-count">${_escape(m.contributions)}</div>
                      <div class="team-contrib-label">${t('team.actions')}</div>
                    </div>
                  </div>
                `
                ).join('')}
              </div>
            </div>

            <!-- Shared Documents -->
            <div class="team-section">
              <div class="team-section-header">
                <h3 class="team-section-title">${t('team.sharedDocs')}</h3>
                <button class="btn-team-share" id="btn-team-share-doc">${t('team.share')}</button>
              </div>
              <div class="team-shared-docs">
                ${SHARED_DOCS.map(
                  (doc) => `
                  <div class="team-shared-doc">
                    <div class="team-doc-icon">${KairosIcons.get('document', 16)}</div>
                    <div class="team-doc-info">
                      <div class="team-doc-name">${_escape(doc.name)}</div>
                      <div class="team-doc-meta">${t('team.sharedBy').replace('{n}', _escape(doc.sharedBy))} · ${_escape(doc.date)}</div>
                    </div>
                    <div class="team-doc-comments">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                      ${_escape(doc.comments)}
                    </div>
                  </div>
                `
                ).join('')}
              </div>
            </div>
          </div>

          <!-- Right Column: Activity Feed -->
          <div class="team-right">
            <div class="team-section">
              <h3 class="team-section-title">${t('team.activityFeed')}</h3>
              <div class="team-activity-feed">
                ${renderActivityFeed()}
              </div>
            </div>

            <!-- Team Goals -->
            <div class="team-section">
              <h3 class="team-section-title">${t('team.sharedGoals')}</h3>
              <div class="team-goals">
                ${renderGoals()}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    bindEvents(container);
  }

  function renderActivityFeed() {
    const activities = [
      {
        actor: 'Alex Reyes',
        action: 'left a comment on',
        target: 'Senior Engineer Resume',
        time: '8m ago',
        icon: 'chat',
      },
      {
        actor: 'Sam Patel',
        action: 'shared',
        target: 'System Design Notes',
        time: '1h ago',
        icon: 'document',
      },
      {
        actor: 'You',
        action: 'updated stage of',
        target: 'Vercel Application',
        time: '3h ago',
        icon: 'building',
      },
      {
        actor: 'Jordan Kim',
        action: 'reviewed',
        target: 'Cover Letter Draft v2',
        time: '5h ago',
        icon: 'checkCircle',
      },
      {
        actor: 'Alex Reyes',
        action: 'suggested edits on',
        target: 'Portfolio Case Study',
        time: '1d ago',
        icon: 'pen',
      },
    ];
    return activities
      .map(
        (a) => `
      <div class="team-activity-item">
        <div class="team-activity-icon">${KairosIcons.get(a.icon, 16)}</div>
        <div class="team-activity-text">
          <span class="team-activity-actor">${_escape(a.actor)}</span>
          <span class="team-activity-action"> ${_escape(a.action)} </span>
          <span class="team-activity-target">${_escape(a.target)}</span>
        </div>
        <div class="team-activity-time">${_escape(a.time)}</div>
      </div>
    `
      )
      .join('');
  }

  function renderGoals() {
    const goals = [
      { label: 'Submit 5 applications this week', progress: 60, current: 3, total: 5 },
      { label: 'Complete interview prep checklist', progress: 80, current: 8, total: 10 },
      { label: 'Finalize portfolio case studies', progress: 40, current: 2, total: 5 },
    ];
    return goals
      .map(
        (g) => `
      <div class="team-goal">
        <div class="team-goal-header">
          <span class="team-goal-label">${_escape(g.label)}</span>
          <span class="team-goal-fraction">${_escape(g.current)}/${_escape(g.total)}</span>
        </div>
        <div class="team-goal-track">
          <div class="team-goal-fill" style="width:${g.progress}%"></div>
        </div>
      </div>
    `
      )
      .join('');
  }

  function bindEvents(container) {
    const btnInvite = container.querySelector('#btn-team-invite');
    if (btnInvite) {
      btnInvite.addEventListener('click', () => {
        showToast('Invite system coming in v3.1 (Cloud Sync)', 'info');
      });
    }
    const btnShare = container.querySelector('#btn-team-share-doc');
    if (btnShare) {
      btnShare.addEventListener('click', () => {
        showToast('Document sharing requires Cloud Sync (v3.1)', 'info');
      });
    }
  }

  function showToast(msg, type) {
    const tc = document.querySelector('#toast-container');
    if (!tc) return;
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.textContent = msg;
    tc.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  return { render };
})();

// Published on window because app.js dispatches through `if (window.TeamView)`.
// `const TeamView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.TeamView = TeamView;
}

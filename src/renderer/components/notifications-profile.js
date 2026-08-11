// Kairos AI — Notification Drawer & Profile Modal Component
/* global KairosIcons, Store */
window.KairosNotificationsProfile = {
  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  formatTokens(n) {
    const value = Number(n) || 0;
    if (value >= 1000) {
      return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    }
    return String(value);
  },

  // Recompute the profile modal from real data every time it is opened:
  // identity comes from the authenticated profile, stats are derived from
  // actual state (documents, jobs, token usage) — never hardcoded.
  async refreshProfile() {
    const overlay = document.querySelector('#profile-modal-overlay');
    if (!overlay) return;

    const state = window.Store && Store.getState ? Store.getState() : {};
    const jobs = state.jobApplications || [];
    const documents = state.documents || [];

    // ── Stats ───────────────────────────────────────────────────────────
    const cvCount = documents.filter((d) =>
      /^(cv|resume|cover|cover_letter)$/i.test(String(d.type || ''))
    ).length;

    const scored = jobs.filter((j) => typeof j.matchScore === 'number');
    const peakAts = scored.length ? Math.max(...scored.map((j) => j.matchScore)) : null;

    const tokensUsed = window.Store && Store._state ? Store._state.totalTokens || 0 : 0;

    const setStat = (key, value) => {
      const el = overlay.querySelector(`[data-stat="${key}"]`);
      if (el) el.textContent = value;
    };
    const setItemVisible = (key, visible) => {
      const el = overlay.querySelector(`[data-stat-item="${key}"]`);
      if (el) el.style.display = visible ? '' : 'none';
    };

    setStat('cv-count', cvCount);
    setStat('peak-ats', peakAts === null ? '—' : `${Math.round(peakAts)}%`);
    setStat('tokens', this.formatTokens(tokensUsed));
    setStat('job-count', jobs.length);
    setItemVisible('peak-ats', peakAts !== null);

    // ── Identity ────────────────────────────────────────────────────────
    const avatarEl = overlay.querySelector('#profile-modal-avatar');
    const nameEl = overlay.querySelector('#profile-modal-name');
    const titleEl = overlay.querySelector('#profile-modal-title');
    const emailEl = overlay.querySelector('#profile-modal-email');
    const badgeEl = overlay.querySelector('#profile-modal-badge');

    // Title = most recent job target (from real applications, not a fake one)
    const latestJob = jobs[0];
    if (latestJob && latestJob.role && titleEl) {
      titleEl.textContent = this.escapeHtml(
        `${latestJob.role}${latestJob.company ? ` at ${latestJob.company}` : ''}`
      );
      titleEl.style.display = '';
    } else if (titleEl) {
      titleEl.textContent = '';
      titleEl.style.display = 'none';
    }

    try {
      if (!window.cvgenie || !window.cvgenie.auth) return;
      const user = await window.cvgenie.auth.getCurrentUser();
      if (!user) return;

      const displayName = user.full_name || user.fullName || user.username || 'Kairos User';

      if (avatarEl) avatarEl.textContent = this.escapeHtml(displayName[0].toUpperCase());
      if (nameEl) nameEl.textContent = this.escapeHtml(displayName);
      if (emailEl) {
        if (user.email) {
          emailEl.textContent = this.escapeHtml(user.email);
          emailEl.style.display = '';
        } else {
          emailEl.textContent = '';
          emailEl.style.display = 'none';
        }
      }

      // Honest badge: whether the local profile is password-protected
      if (badgeEl) {
        const users = await window.cvgenie.auth.listUsers();
        const profile = (users || []).find((u) => u.id === user.id);
        badgeEl.textContent = profile && profile.has_password ? 'Password Protected' : 'Local Profile';
        badgeEl.style.display = '';
      }
    } catch (error) {
      console.error('[Profile] Failed to load profile data:', error);
    }
  },

  renderDrawers(container, state) {
    const notifications = state.notifications || [];

    const overlay = document.createElement('div');
    overlay.id = 'kairos-drawers-root';
    overlay.innerHTML = `
      <!-- Notifications Drawer Overlay -->
      <div class="drawer-overlay hidden" id="notif-drawer-overlay">
        <div class="drawer-panel" id="notif-drawer">
          <div class="drawer-header">
            <h3>Notifications (${notifications.length})</h3>
            <button class="btn-close-drawer" id="btn-close-notif">${KairosIcons.get('close', 14)}</button>
          </div>
          <div class="drawer-body">
            ${notifications
              .map(
                (n) => `
              <div class="notif-item ${n.unread ? 'unread' : ''}">
                <div class="notif-title">${this.escapeHtml(n.title)}</div>
                <div class="notif-text">${this.escapeHtml(n.text)}</div>
                <div class="notif-time">${this.escapeHtml(n.time)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>

      <!-- Profile Modal Overlay -->
      <div class="modal-overlay hidden" id="profile-modal-overlay">
        <div class="modal-card">
          <div class="modal-header">
            <h3>User Profile & Career Stats</h3>
            <button class="btn-close-drawer" id="btn-close-profile">${KairosIcons.get('close', 14)}</button>
          </div>
          <div class="modal-body">
            <div class="profile-card-top">
              <div class="profile-avatar-large" id="profile-modal-avatar">?</div>
              <div class="profile-user-info">
                <div class="profile-user-name" id="profile-modal-name">Loading...</div>
                <div class="profile-user-title" id="profile-modal-title" style="display: none;"></div>
                <div class="profile-user-email" id="profile-modal-email" style="display: none;"></div>
                <div class="badge badge-purple" id="profile-modal-badge" style="display: none;">Local Profile</div>
              </div>
            </div>

            <div class="profile-stats-grid" id="profile-modal-stats">
              <div class="pstat-item" data-stat-item="cv-count">
                <div class="pstat-num" data-stat="cv-count">0</div>
                <div class="pstat-label">CV Generations</div>
              </div>
              <div class="pstat-item" data-stat-item="peak-ats">
                <div class="pstat-num" data-stat="peak-ats">—</div>
                <div class="pstat-label">Peak ATS Score</div>
              </div>
              <div class="pstat-item" data-stat-item="tokens">
                <div class="pstat-num" data-stat="tokens">0</div>
                <div class="pstat-label">Tokens Used</div>
              </div>
              <div class="pstat-item" data-stat-item="job-count">
                <div class="pstat-num" data-stat="job-count">0</div>
                <div class="pstat-label">Job Pipeline</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Bind Close Handlers
    document.querySelector('#btn-close-notif')?.addEventListener('click', () => {
      document.querySelector('#notif-drawer-overlay')?.classList.add('hidden');
    });
    document.querySelector('#notif-drawer-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'notif-drawer-overlay') {
        document.querySelector('#notif-drawer-overlay')?.classList.add('hidden');
      }
    });

    document.querySelector('#btn-close-profile')?.addEventListener('click', () => {
      document.querySelector('#profile-modal-overlay')?.classList.add('hidden');
    });
    document.querySelector('#profile-modal-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'profile-modal-overlay') {
        document.querySelector('#profile-modal-overlay')?.classList.add('hidden');
      }
    });

    // Fill the modal once at startup so it is ready when first opened
    this.refreshProfile();
  },

  toggleNotifications() {
    const el = document.querySelector('#notif-drawer-overlay');
    if (el) el.classList.toggle('hidden');
  },

  toggleProfile() {
    const el = document.querySelector('#profile-modal-overlay');
    if (el) {
      el.classList.toggle('hidden');
      // Refresh on every open so identity and stats stay current
      if (!el.classList.contains('hidden')) {
        this.refreshProfile();
      }
    }
  },
};

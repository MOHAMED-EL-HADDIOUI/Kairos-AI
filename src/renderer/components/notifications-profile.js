// Kairos AI — Notification Drawer & Profile Modal Component
window.KairosNotificationsProfile = {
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
            <button class="btn-close-drawer" id="btn-close-notif">✕</button>
          </div>
          <div class="drawer-body">
            ${notifications
              .map(
                (n) => `
              <div class="notif-item ${n.unread ? 'unread' : ''}">
                <div class="notif-title">${n.title}</div>
                <div class="notif-text">${n.text}</div>
                <div class="notif-time">${n.time}</div>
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
            <button class="btn-close-drawer" id="btn-close-profile">✕</button>
          </div>
          <div class="modal-body">
            <div class="profile-card-top">
              <div class="profile-avatar-large">AK</div>
              <div class="profile-user-info">
                <div class="profile-user-name">Alex Kairos</div>
                <div class="profile-user-title">Senior AI & Frontend Architect</div>
                <div class="badge badge-purple">Pro AI Tier Member</div>
              </div>
            </div>

            <div class="profile-stats-grid">
              <div class="pstat-item">
                <div class="pstat-num">48</div>
                <div class="pstat-label">CV Generations</div>
              </div>
              <div class="pstat-item">
                <div class="pstat-num">96%</div>
                <div class="pstat-label">Peak ATS Score</div>
              </div>
              <div class="pstat-item">
                <div class="pstat-num">124.5k</div>
                <div class="pstat-label">Tokens Used</div>
              </div>
              <div class="pstat-item">
                <div class="pstat-num">12</div>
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
  },

  toggleNotifications() {
    const el = document.querySelector('#notif-drawer-overlay');
    if (el) el.classList.toggle('hidden');
  },

  toggleProfile() {
    const el = document.querySelector('#profile-modal-overlay');
    if (el) el.classList.toggle('hidden');
  },
};

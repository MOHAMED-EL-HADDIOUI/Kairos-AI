/* global window, KairosIcons, escapeHtml */
// Kairos AI â€” Authentication View (Login/Signup)

window.AuthView = (function () {
  let currentMode = 'select'; // 'select', 'create', 'login'
  let users = [];
  let selectedUser = null;

  const t = (key, fallback) =>
    window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key;

  async function render(container) {
    try {
      users = await window.cvgenie.auth.listUsers();

      if (users.length === 0) {
        currentMode = 'create';
      }

      container.innerHTML = `
        <div class="auth-view">
          <div class="auth-container">
            <div class="auth-header">
              <img src="assets/kairos-logo.png" alt="Kairos AI" class="auth-logo" />
              <h1>Kairos AI</h1>
              <p class="auth-subtitle">Your AI-Powered Career Operating System</p>
            </div>
            
            ${currentMode === 'select' ? renderProfileSelect() : ''}
            ${currentMode === 'create' ? renderCreateProfile() : ''}
            ${currentMode === 'login' ? renderLoginForm() : ''}
          </div>
        </div>
      `;

      attachEventListeners(container);
    } catch (error) {
      console.error('[AuthView] Render error:', error);
      container.innerHTML = `
        <div class="auth-view">
          <div class="auth-container">
            <div class="error-message">
              <h2>${KairosIcons.get('alertTriangle', 20)} ${t('auth.authenticationError')}</h2>
              <p>${escapeHtml(error.message)}</p>
              <button class="btn btn-primary" onclick="location.reload()">${t('auth.retry')}</button>
            </div>
          </div>
        </div>
      `;
    }
  }

  function renderProfileSelect() {
    return `
      <div class="profile-select">
        <h2></h2>
        <p class="section-description"></p>
        
        <div class="profile-list">
          ${users
            .map(
              (u) => `
            <div class="profile-card" data-user-id="${u.id}" data-has-password="${u.has_password}">
              <div class="profile-avatar">${u.username[0].toUpperCase()}</div>
              <div class="profile-info">
                <div class="profile-name">${u.username}</div>
                ${u.last_login ? `<div class="profile-last-login">${t('auth.lastLogin')}${formatDate(u.last_login)}</div>` : ''}
              </div>
              ${u.has_password ? `<div class="profile-locked">${KairosIcons.get('lock', 14)}</div>` : ''}
            </div>
          `
            )
            .join('')}
        </div>
        
        <button class="btn btn-outline btn-create-profile" id="btnCreateProfile">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="16"></line>
            <line x1="8" y1="12" x2="16" y2="12"></line>
          </svg>
          ${t('auth.createNewProfile')}
        </button>
      </div>
    `;
  }

  function renderCreateProfile() {
    return `
      <div class="create-profile">
        <h2></h2>
        <p class="section-description"></p>
        
        <form id="createProfileForm" class="auth-form">
          <div class="form-group">
            <label for="username"></label>
            <input 
              type="text" 
              id="username" 
              name="username"
              required 
              minlength="3" 
              maxlength="20" 
              pattern="[a-zA-Z0-9_]+"
              placeholder=""
              autocomplete="username"
            />
            <small class="form-hint"></small>
          </div>
          
          <div class="form-group">
            <label for="password"></label>
            <input 
              type="password" 
              id="password" 
              name="password"
              minlength="8"
              placeholder=""
              autocomplete="new-password"
            />
            <small class="form-hint"></small>
          </div>
          
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"></button>
            ${
              users.length > 0
                ? '<button type="button" class="btn btn-outline" id="btnBackToSelect"></button>'
                : ''
            }
          </div>
        </form>
      </div>
    `;
  }

  function renderLoginForm() {
    if (!selectedUser) {
      currentMode = 'select';
      return renderProfileSelect();
    }

    return `
      <div class="login-form">
        <div class="profile-avatar large">${selectedUser.username[0].toUpperCase()}</div>
        <h2>${t('auth.welcomeBackName', t('auth.welcomeBack'))}, ${selectedUser.username}</h2>
        <p class="section-description"></p>
        
        <form id="loginForm" class="auth-form">
          <div class="form-group">
            <label for="password"></label>
            <input 
              type="password" 
              id="password" 
              name="password"
              required 
              autofocus
              placeholder=""
              autocomplete="current-password"
            />
          </div>
          
          <div class="form-actions">
            <button type="submit" class="btn btn-primary"></button>
            <button type="button" class="btn btn-outline" id="btnBackToSelect"></button>
          </div>
        </form>
      </div>
    `;
  }

  function attachEventListeners(container) {
    // Profile selection
    const profileCards = container.querySelectorAll('.profile-card');
    profileCards.forEach((card) => {
      card.addEventListener('click', () => {
        const userId = parseInt(card.dataset.userId, 10);
        const hasPassword = card.dataset.hasPassword === 'true';
        handleProfileSelect(userId, hasPassword);
      });
    });

    // Create profile form
    const createForm = container.querySelector('#createProfileForm');
    if (createForm) {
      createForm.addEventListener('submit', handleCreateProfile);
    }

    // Login form
    const loginForm = container.querySelector('#loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', handleLogin);
    }

    // Back buttons
    const btnBackToSelect = container.querySelector('#btnBackToSelect');
    if (btnBackToSelect) {
      btnBackToSelect.addEventListener('click', () => {
        currentMode = 'select';
        selectedUser = null;
        render(container);
      });
    }

    // Create profile button
    const btnCreateProfile = container.querySelector('#btnCreateProfile');
    if (btnCreateProfile) {
      btnCreateProfile.addEventListener('click', () => {
        currentMode = 'create';
        render(container);
      });
    }
  }

  async function handleProfileSelect(userId, hasPassword) {
    const user = users.find((u) => u.id === userId);
    if (!user) return;

    if (hasPassword) {
      // Show password prompt
      currentMode = 'login';
      selectedUser = user;
      render(document.querySelector('.auth-view'));
    } else {
      // Login without password
      await performLogin(user.username, null);
    }
  }

  async function handleCreateProfile(e) {
    e.preventDefault();

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = t('auth.creating');

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value || null;

    try {
      const result = await window.cvgenie.auth.createUser(username, password);

      if (result.success) {
        // Auto-login after creation
        await performLogin(username, password);
      } else {
        showError(result.error || 'Failed to create profile');
        submitBtn.disabled = false;
        submitBtn.textContent = t('auth.createProfile');
      }
    } catch (error) {
      console.error('[AuthView] Create profile error:', error);
      showError('An error occurred. Please try again.');
      submitBtn.disabled = false;
      submitBtn.textContent = t('auth.createProfile');
    }
  }

  async function handleLogin(e) {
    e.preventDefault();

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = t('auth.loggingIn');

    const password = document.getElementById('password').value;

    try {
      await performLogin(selectedUser.username, password);
    } catch (error) {
      console.error('[AuthView] Login error:', error);
      showError('Incorrect password');
      submitBtn.disabled = false;
      submitBtn.textContent = t('auth.login');
      document.getElementById('password').value = '';
      document.getElementById('password').focus();
    }
  }

  async function performLogin(username, password) {
    const result = await window.cvgenie.auth.login(username, password);

    if (result.success) {
      console.log('[AuthView] Login successful:', result.user);
      // Reload to show main app
      window.location.reload();
    } else if (result.retryAfter) {
      // Locked out â€” surface the wait time instead of a generic error
      document.getElementById('password').value = '';
      showError(result.error || `Too many attempts. Try again in ${result.retryAfter}s.`);
    } else {
      throw new Error(result.error || t('auth.loginFailed'));
    }
  }

  function showError(message) {
    // Create temporary error toast
    const toast = document.createElement('div');
    toast.className = 'auth-error-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('show');
    }, 10);

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  function formatDate(timestamp) {
    if (!timestamp) return t('auth.never');
    const date = new Date(timestamp * 1000);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return t('auth.justNow');
    if (diffMins < 60) return t('auth.minAgo').replace('{n}', diffMins);
    if (diffHours < 24) return t('auth.hourAgo').replace('{n}', diffHours);
    if (diffDays < 7) return t('auth.dayAgo').replace('{n}', diffDays);
    return date.toLocaleDateString();
  }

  return {
    render,
  };
})();



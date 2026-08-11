/* global window, KairosIcons, escapeHtml */
// Kairos AI — Authentication View (Login/Signup)

window.AuthView = (function () {
  let currentMode = 'select'; // 'select', 'create', 'login'
  let users = [];
  let selectedUser = null;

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
              <h2>${KairosIcons.get('alertTriangle', 20)} Authentication Error</h2>
              <p>${escapeHtml(error.message)}</p>
              <button class="btn btn-primary" onclick="location.reload()">Retry</button>
            </div>
          </div>
        </div>
      `;
    }
  }

  function renderProfileSelect() {
    return `
      <div class="profile-select">
        <h2>Welcome Back</h2>
        <p class="section-description">Select your profile to continue</p>
        
        <div class="profile-list">
          ${users
            .map(
              (u) => `
            <div class="profile-card" data-user-id="${u.id}" data-has-password="${u.has_password}">
              <div class="profile-avatar">${u.username[0].toUpperCase()}</div>
              <div class="profile-info">
                <div class="profile-name">${u.username}</div>
                ${u.last_login ? `<div class="profile-last-login">Last login: ${formatDate(u.last_login)}</div>` : ''}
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
          Create New Profile
        </button>
      </div>
    `;
  }

  function renderCreateProfile() {
    return `
      <div class="create-profile">
        <h2>Create Profile</h2>
        <p class="section-description">Set up your Kairos AI profile</p>
        
        <form id="createProfileForm" class="auth-form">
          <div class="form-group">
            <label for="username">Username *</label>
            <input 
              type="text" 
              id="username" 
              name="username"
              required 
              minlength="3" 
              maxlength="20" 
              pattern="[a-zA-Z0-9_]+"
              placeholder="Enter your username"
              autocomplete="username"
            />
            <small class="form-hint">3-20 characters, letters, numbers, and underscore only</small>
          </div>
          
          <div class="form-group">
            <label for="password">Password (Optional)</label>
            <input 
              type="password" 
              id="password" 
              name="password"
              minlength="8"
              placeholder="Leave blank for no password"
              autocomplete="new-password"
            />
            <small class="form-hint">At least 8 characters. Leave blank if this is your personal computer.</small>
          </div>
          
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Create Profile</button>
            ${
              users.length > 0
                ? '<button type="button" class="btn btn-outline" id="btnBackToSelect">Back</button>'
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
        <h2>Welcome Back, ${selectedUser.username}</h2>
        <p class="section-description">Enter your password to continue</p>
        
        <form id="loginForm" class="auth-form">
          <div class="form-group">
            <label for="password">Password</label>
            <input 
              type="password" 
              id="password" 
              name="password"
              required 
              autofocus
              placeholder="Enter your password"
              autocomplete="current-password"
            />
          </div>
          
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Login</button>
            <button type="button" class="btn btn-outline" id="btnBackToSelect">Back</button>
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
    submitBtn.textContent = 'Creating...';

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
        submitBtn.textContent = 'Create Profile';
      }
    } catch (error) {
      console.error('[AuthView] Create profile error:', error);
      showError('An error occurred. Please try again.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Profile';
    }
  }

  async function handleLogin(e) {
    e.preventDefault();

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Logging in...';

    const password = document.getElementById('password').value;

    try {
      await performLogin(selectedUser.username, password);
    } catch (error) {
      console.error('[AuthView] Login error:', error);
      showError('Incorrect password');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Login';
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
      // Locked out — surface the wait time instead of a generic error
      document.getElementById('password').value = '';
      showError(result.error || `Too many attempts. Try again in ${result.retryAfter}s.`);
    } else {
      throw new Error(result.error || 'Login failed');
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
    if (!timestamp) return 'Never';
    const date = new Date(timestamp * 1000);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    return date.toLocaleDateString();
  }

  return {
    render,
  };
})();

# ADR 002: Local Authentication & Multi-User Support

**Date:** 2025-01-25  
**Status:** Proposed  
**Context:** Phase 1, Item 2 — Critical Blocker

---

## Problem Statement

Kairos AI currently operates in single-user mode with no authentication:
- All data belongs to a hardcoded "default" user (id=1)
- No login/logout functionality
- API keys stored globally, not per-user
- Cannot support multiple local profiles
- Not enterprise-ready

**Audit Findings:**
- **SEC-01 (CRITICAL):** No authentication system — anyone with access can view all data
- **Phase 1, Item 2:** Must implement before any multi-user features

---

## Decision

Implement **local profile-based authentication** with the following design:

### Architecture

```
┌─────────────────────────────────────────────────────┐
│  Login Screen (first launch or logout)             │
│  ┌─────────────────────────────────────────────┐   │
│  │  Select Profile  │  Create New Profile      │   │
│  │  - User 1        │  - Username              │   │
│  │  - User 2        │  - Optional Password     │   │
│  └─────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────┐
│  Main Application (authenticated session)           │
│  - All data scoped to user_id                       │
│  - API keys per user (encrypted via safeStorage)    │
│  - Logout button in settings                        │
└─────────────────────────────────────────────────────┘
```

### Features

1. **Profile Management**
   - Create local user profiles (username required, password optional)
   - List existing profiles on login screen
   - Delete profile (with confirmation)
   - Switch users (logout → login)

2. **Session Management**
   - Active session stored in main process memory
   - Session ID tracked per BrowserWindow
   - Auto-logout on app quit
   - Optional "Remember me" (stores last user ID)

3. **Password Handling**
   - Passwords are **optional** (use case: single personal computer)
   - If set, use bcrypt hash (10 rounds) stored in `users.password_hash`
   - Validation in main process (never send plain password to renderer)
   - No password recovery (local app, no email)

4. **API Key Storage**
   - Moved from global to per-user
   - Encrypted via Electron `safeStorage` in main process
   - Stored in `user_settings.api_key_encrypted`
   - Decrypted only when needed for API calls

5. **Data Isolation**
   - All queries filtered by `user_id`
   - Store.js uses `currentUserId` from session
   - Foreign key constraints prevent cross-user data access

---

## Implementation Plan

### Phase 1: Core Authentication (Week 1)

#### 1.1 Main Process — Session Management (`src/main/auth.js`)

New file with:
- `createUser(username, passwordHash)` — Create user in DB
- `validateUser(username, password)` — Check credentials
- `getSession(windowId)` — Get active user for window
- `setSession(windowId, userId)` — Set active user
- `clearSession(windowId)` — Logout
- `listUsers()` — Get all profiles
- `deleteUser(userId)` — Remove user and all data

#### 1.2 Main Process — IPC Handlers (`src/main/main.js`)

Add handlers:
```javascript
ipcMain.handle('auth:createUser', async (event, { username, password }) => {
  const hash = password ? await bcrypt.hash(password, 10) : null;
  return authService.createUser(username, hash);
});

ipcMain.handle('auth:login', async (event, { username, password }) => {
  const user = await authService.validateUser(username, password);
  if (user) {
    authService.setSession(event.sender.id, user.id);
    return { success: true, user: { id: user.id, username: user.username } };
  }
  return { success: false, error: 'Invalid credentials' };
});

ipcMain.handle('auth:logout', async (event) => {
  authService.clearSession(event.sender.id);
  return { success: true };
});

ipcMain.handle('auth:getCurrentUser', async (event) => {
  const session = authService.getSession(event.sender.id);
  return session ? { ...session, password_hash: undefined } : null;
});

ipcMain.handle('auth:listUsers', async () => {
  return authService.listUsers();
});

ipcMain.handle('auth:deleteUser', async (event, userId) => {
  return authService.deleteUser(userId);
});
```

#### 1.3 Preload — Bridge (`src/main/preload.js`)

Add to `window.cvgenie`:
```javascript
auth: {
  createUser: (username, password) => ipcRenderer.invoke('auth:createUser', { username, password }),
  login: (username, password) => ipcRenderer.invoke('auth:login', { username, password }),
  logout: () => ipcRenderer.invoke('auth:logout'),
  getCurrentUser: () => ipcRenderer.invoke('auth:getCurrentUser'),
  listUsers: () => ipcRenderer.invoke('auth:listUsers'),
  deleteUser: (userId) => ipcRenderer.invoke('auth:deleteUser', userId),
}
```

#### 1.4 Renderer — Auth UI (`src/renderer/components/auth-view.js`)

New login/signup screen:
```javascript
window.AuthView = (function () {
  let currentMode = 'select'; // 'select', 'create', 'login'
  let users = [];

  async function render(container) {
    users = await window.cvgenie.auth.listUsers();
    
    if (users.length === 0) {
      currentMode = 'create';
    }

    container.innerHTML = `
      <div class="auth-container">
        ${currentMode === 'select' ? renderProfileSelect() : ''}
        ${currentMode === 'create' ? renderCreateProfile() : ''}
        ${currentMode === 'login' ? renderLoginForm() : ''}
      </div>
    `;
    
    attachEventListeners(container);
  }

  function renderProfileSelect() {
    return `
      <div class="profile-select">
        <h1>Welcome to Kairos AI</h1>
        <p>Select your profile to continue</p>
        <div class="profile-list">
          ${users.map(u => `
            <div class="profile-card" data-user-id="${u.id}">
              <div class="profile-avatar">${u.username[0].toUpperCase()}</div>
              <div class="profile-name">${u.username}</div>
              ${u.password_hash ? '<div class="profile-locked">🔒</div>' : ''}
            </div>
          `).join('')}
        </div>
        <button class="btn btn-outline" onclick="window.AuthView.switchMode('create')">
          Create New Profile
        </button>
      </div>
    `;
  }

  function renderCreateProfile() {
    return `
      <div class="create-profile">
        <h1>Create Profile</h1>
        <form id="createProfileForm">
          <div class="form-group">
            <label for="username">Username</label>
            <input type="text" id="username" required minlength="3" maxlength="20" />
          </div>
          <div class="form-group">
            <label for="password">Password (optional)</label>
            <input type="password" id="password" minlength="8" />
            <small>Leave blank if this is your personal computer</small>
          </div>
          <button type="submit" class="btn btn-primary">Create Profile</button>
          ${users.length > 0 ? '<button type="button" class="btn btn-outline" onclick="window.AuthView.switchMode(\'select\')">Back</button>' : ''}
        </form>
      </div>
    `;
  }

  function renderLoginForm() {
    return `
      <div class="login-form">
        <h1>Welcome Back</h1>
        <form id="loginForm">
          <div class="form-group">
            <label for="password">Enter Password</label>
            <input type="password" id="password" required autofocus />
          </div>
          <button type="submit" class="btn btn-primary">Login</button>
          <button type="button" class="btn btn-outline" onclick="window.AuthView.switchMode('select')">Back</button>
        </form>
      </div>
    `;
  }

  async function handleProfileSelect(userId) {
    const user = users.find(u => u.id === userId);
    if (user.password_hash) {
      currentMode = 'login';
      selectedUser = user;
      render(document.querySelector('.auth-container').parentElement);
    } else {
      const result = await window.cvgenie.auth.login(user.username, null);
      if (result.success) {
        window.location.reload(); // Reload to main app
      }
    }
  }

  async function handleCreateProfile(e) {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value || null;

    const result = await window.cvgenie.auth.createUser(username, password);
    if (result.success) {
      const loginResult = await window.cvgenie.auth.login(username, password);
      if (loginResult.success) {
        window.location.reload();
      }
    } else {
      alert(result.error || 'Failed to create profile');
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    const password = document.getElementById('password').value;
    const result = await window.cvgenie.auth.login(selectedUser.username, password);
    
    if (result.success) {
      window.location.reload();
    } else {
      alert('Incorrect password');
    }
  }

  return {
    render,
    switchMode: (mode) => {
      currentMode = mode;
      render(document.querySelector('.auth-container').parentElement);
    },
  };
})();
```

#### 1.5 App Startup Logic (`src/renderer/components/app.js`)

Modify initialization:
```javascript
async function init() {
  // Check authentication first
  const currentUser = await window.cvgenie.auth.getCurrentUser();
  
  if (!currentUser) {
    // Show login screen
    dom.mainViewport.innerHTML = '<div id="auth-root"></div>';
    await window.AuthView.render(document.getElementById('auth-root'));
    return;
  }

  // User is authenticated, load app normally
  Store._currentUserId = currentUser.id;
  await Store.load();
  switchTab('home');
}
```

#### 1.6 Store Modification (`src/renderer/lib/store.js`)

Change from:
```javascript
const CURRENT_USER_ID = 1; // Default user for single-user mode
```

To:
```javascript
let CURRENT_USER_ID = 1; // Will be set from session

const Store = {
  setCurrentUser(userId) {
    CURRENT_USER_ID = userId;
  },
  getCurrentUserId() {
    return CURRENT_USER_ID;
  },
  // ... rest of store
};
```

#### 1.7 Settings View — Logout Button (`src/renderer/components/views/settings-view.js`)

Add logout section:
```javascript
<div class="settings-section">
  <h3>Account</h3>
  <button class="btn btn-outline" id="logoutBtn">
    <svg>...</svg> Logout
  </button>
</div>
```

Handler:
```javascript
document.getElementById('logoutBtn').addEventListener('click', async () => {
  if (confirm('Are you sure you want to logout?')) {
    await window.cvgenie.auth.logout();
    window.location.reload();
  }
});
```

---

### Phase 2: API Key Migration (Week 1)

Move API key storage from localStorage to per-user encrypted storage:

#### 2.1 Main Process — Secure API Key Storage

```javascript
// src/main/auth.js
const { safeStorage } = require('electron');

async function setUserApiKey(userId, apiKey) {
  const encrypted = safeStorage.encryptString(apiKey);
  const base64 = encrypted.toString('base64');
  
  await db.run(
    'UPDATE user_settings SET api_key_encrypted = ? WHERE user_id = ?',
    [base64, userId]
  );
}

async function getUserApiKey(userId) {
  const result = await db.query(
    'SELECT api_key_encrypted FROM user_settings WHERE user_id = ?',
    [userId]
  );
  
  if (result.rows.length === 0 || !result.rows[0].api_key_encrypted) {
    return null;
  }
  
  const encrypted = Buffer.from(result.rows[0].api_key_encrypted, 'base64');
  return safeStorage.decryptString(encrypted);
}
```

#### 2.2 IPC Handlers

```javascript
ipcMain.handle('auth:setApiKey', async (event, apiKey) => {
  const session = authService.getSession(event.sender.id);
  if (!session) throw new Error('Not authenticated');
  
  await authService.setUserApiKey(session.id, apiKey);
  return { success: true };
});

ipcMain.handle('auth:getApiKey', async (event) => {
  const session = authService.getSession(event.sender.id);
  if (!session) return null;
  
  return authService.getUserApiKey(session.id);
});
```

#### 2.3 Settings View — API Key Input

Update settings to use new secure storage:
```javascript
async function loadApiKey() {
  const apiKey = await window.cvgenie.auth.getApiKey();
  document.getElementById('apiKeyInput').value = apiKey || '';
}

async function saveApiKey() {
  const apiKey = document.getElementById('apiKeyInput').value.trim();
  await window.cvgenie.auth.setApiKey(apiKey);
  showToast('API key saved securely', 'success');
}
```

---

### Phase 3: Data Migration (Week 2)

Migrate existing data from default user (id=1) to proper user profiles:

#### 3.1 Migration Service Update

```javascript
// src/database/migration-service.js
async function migrateToMultiUser(db) {
  console.log('[Migration] Checking multi-user migration...');
  
  const flagPath = path.join(app.getPath('userData'), '.multi_user_migration_complete');
  if (fs.existsSync(flagPath)) {
    console.log('[Migration] Multi-user migration already completed');
    return;
  }

  // Check if there's data in default user
  const jobCount = await db.query(
    'SELECT COUNT(*) as count FROM job_applications WHERE user_id = 1'
  );

  if (jobCount.rows[0].count === 0) {
    console.log('[Migration] No data to migrate');
    fs.writeFileSync(flagPath, new Date().toISOString());
    return;
  }

  // Prompt user: keep as single user or create profile?
  // For now, assume single user wants to stay as default
  console.log('[Migration] Existing data remains under default user (id=1)');
  
  fs.writeFileSync(flagPath, new Date().toISOString());
}
```

---

## Security Considerations

1. **Password Storage**
   - bcrypt with 10 rounds (industry standard)
   - Hash verification in main process only
   - Never send plaintext password to renderer

2. **API Key Encryption**
   - Electron safeStorage uses OS-level encryption:
     - Windows: DPAPI
     - macOS: Keychain
     - Linux: libsecret
   - Keys encrypted at rest
   - Decrypted only when needed

3. **Session Management**
   - Session stored in main process memory (not localStorage)
   - Tied to BrowserWindow lifecycle
   - No persistent session tokens (re-login required)

4. **Data Isolation**
   - All DB queries filter by user_id
   - Foreign key constraints enforce boundaries
   - No cross-user data leakage possible

---

## Testing Strategy

### Unit Tests (`tests/auth.test.js`)

- User creation with/without password
- Login validation (correct/incorrect password)
- Session management (set/get/clear)
- API key encryption/decryption
- User deletion cascade

### Integration Tests

- Full login flow (UI → IPC → DB)
- Data isolation (create 2 users, verify data separation)
- API key per-user storage

### Manual Testing

1. First launch — creates profile
2. Create second profile — data isolated
3. Logout → Login — session restored
4. Set API key per user — verify separation
5. Delete user — all data removed

---

## Rollout Plan

### Week 1: Core Implementation
- Implement auth service
- Add IPC handlers
- Create login UI
- Update app startup logic

### Week 2: Integration & Testing
- Migrate API key storage
- Add logout functionality
- Write tests
- Manual QA

### Week 3: Polish & Documentation
- Error handling improvements
- User feedback (loading states, error messages)
- Update README with multi-user instructions
- Create completion summary

---

## Success Criteria

- ✅ Users can create local profiles
- ✅ Passwords are optional
- ✅ Login/logout works correctly
- ✅ API keys stored per-user, encrypted
- ✅ All data scoped to user_id
- ✅ Existing single-user data migrated smoothly
- ✅ No cross-user data leakage
- ✅ All tests passing

---

## Future Enhancements (Phase 3+)

- Profile avatars (upload image)
- Profile settings (bio, preferences)
- Export user data
- Import user data
- Cloud sync preparation
- SSO/LDAP integration (enterprise)
- Role-based access control

---

**Status:** Ready for implementation  
**Next:** Create `src/main/auth.js` service layer

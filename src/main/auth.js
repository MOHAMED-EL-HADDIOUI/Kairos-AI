/**
 * Kairos AI — Authentication Service
 * Handles user management, session management, and secure API key storage
 */

const bcrypt = require('bcryptjs');
let safeStorage;
try {
  ({ safeStorage } = require('electron'));
} catch (_error) {
  // Electron not available (test environment)
  safeStorage = null;
}

class AuthService {
  constructor(database, mockSafeStorage = null) {
    this.db = database;
    // Map of windowId -> session { id, username, created_at }
    this.sessions = new Map();
    // Allow injection of safeStorage for testing
    this.safeStorage = mockSafeStorage || safeStorage;
    // Session timeout tracking
    this.sessionTimeouts = new Map();
    this.SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
    // Login brute-force protection: windowId:username -> { failures, firstAt, lockedUntil }
    this.loginAttempts = new Map();
    this.LOGIN_MAX_FAILURES = 5;
    this.LOGIN_WINDOW_MS = 60 * 1000; // sliding window for counting failures
    this.LOGIN_LOCK_MS = 60 * 1000; // lockout duration after max failures
  }

  // ═══════════════════════════════════════════════════════════════
  // USER MANAGEMENT
  // ═══════════════════════════════════════════════════════════════

  /**
   * Create a new user profile
   * @param {string} username - Username (3-20 chars, alphanumeric + underscore)
   * @param {string|null} password - Optional password (will be hashed)
   * @returns {Promise<{success: boolean, userId?: number, error?: string}>}
   */
  async createUser(username, password = null) {
    try {
      // Validate username
      if (!username || username.length < 3 || username.length > 20) {
        return { success: false, error: 'Username must be 3-20 characters' };
      }

      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return {
          success: false,
          error: 'Username can only contain letters, numbers, and underscores',
        };
      }

      // Check if username already exists
      const existing = await this.db.query('SELECT id FROM users WHERE username = ?', [username]);

      if (existing.rows.length > 0) {
        return { success: false, error: 'Username already exists' };
      }

      // Hash password if provided - enforce complexity
      let passwordHash = null;
      if (password) {
        if (password.length < 8) {
          return { success: false, error: 'Password must be at least 8 characters' };
        }
        if (!/[A-Z]/.test(password)) {
          return { success: false, error: 'Password must contain at least one uppercase letter' };
        }
        if (!/[\d$@$!%*#?&]/.test(password)) {
          return { success: false, error: 'Password must contain at least one number or symbol' };
        }
        passwordHash = await bcrypt.hash(password, 10);
      }

      // Create user
      const result = await this.db.run(
        'INSERT INTO users (username, password_hash) VALUES (?, ?)',
        [username, passwordHash]
      );

      const userId = result.lastInsertRowid;

      // Create default settings for user
      await this.db.run(
        `INSERT INTO user_settings (
          user_id, model, template, language, temperature,
          theme, accent_color, auto_save, ollama_host
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          'meta/llama-3.1-70b-instruct',
          'moderncv-banking',
          'en',
          0.3,
          'kairos-dark',
          'violet',
          1,
          'http://localhost:11434',
        ]
      );

      console.log(`[Auth] Created user: ${username} (id=${userId})`);
      return { success: true, userId };
    } catch (error) {
      console.error('[Auth] Error creating user:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Validate user credentials and return user data
   * @param {string} username
   * @param {string|null} password
   * @returns {Promise<{id: number, username: string}|null>}
   */
  async validateUser(username, password = null) {
    try {
      const result = await this.db.query(
        'SELECT id, username, password_hash, is_active FROM users WHERE username = ?',
        [username]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const user = result.rows[0];

      // Check if user is active
      if (!user.is_active) {
        console.warn(`[Auth] Inactive user attempted login: ${username}`);
        return null;
      }

      // If user has no password, allow access
      if (!user.password_hash && !password) {
        await this.recordLogin(user.id);
        return { id: user.id, username: user.username };
      }

      // If user has password, validate it
      if (user.password_hash && password) {
        const isValid = await bcrypt.compare(password, user.password_hash);
        if (isValid) {
          await this.recordLogin(user.id);
          return { id: user.id, username: user.username };
        }
      }

      return null;
    } catch (error) {
      console.error('[Auth] Error validating user:', error);
      return null;
    }
  }

  /**
   * Stamp last_login for a successful authentication.
   * Called for both password and passwordless logins — a passwordless profile
   * is still a login, and leaving last_login NULL made the field useless for
   * the profile picker and for any inactivity audit.
   * @param {number} userId
   */
  async recordLogin(userId) {
    await this.db.run("UPDATE users SET last_login = strftime('%s', 'now') WHERE id = ?", [userId]);
  }

  // ═══════════════════════════════════════════════════════════════
  // LOGIN BRUTE-FORCE PROTECTION
  // ═══════════════════════════════════════════════════════════════

  loginLockKey(windowId, username) {
    return `${windowId}:${String(username || '').toLowerCase()}`;
  }

  /**
   * Check whether a login attempt should be rejected due to repeated failures.
   * Lock is scoped per (window, username) so one profile's lockout never
   * blocks other profiles or windows.
   * @param {number} windowId
   * @param {string} username
   * @returns {{locked: boolean, retryAfterSeconds: number}}
   */
  getLoginLock(windowId, username) {
    const entry = this.loginAttempts.get(this.loginLockKey(windowId, username));
    if (!entry || !entry.lockedUntil) return { locked: false, retryAfterSeconds: 0 };

    if (Date.now() < entry.lockedUntil) {
      return {
        locked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - Date.now()) / 1000)),
      };
    }

    // Lock expired — prune and allow
    this.loginAttempts.delete(this.loginLockKey(windowId, username));
    return { locked: false, retryAfterSeconds: 0 };
  }

  /**
   * Record a failed login attempt. After LOGIN_MAX_FAILURES failures within
   * LOGIN_WINDOW_MS, the (window, username) pair is locked for LOGIN_LOCK_MS.
   * @param {number} windowId
   * @param {string} username
   */
  recordLoginFailure(windowId, username) {
    const key = this.loginLockKey(windowId, username);
    const now = Date.now();
    let entry = this.loginAttempts.get(key);

    // Fresh entry, or sliding window has aged out — restart counting
    if (!entry || now - entry.firstAt > this.LOGIN_WINDOW_MS) {
      entry = { failures: 0, firstAt: now, lockedUntil: 0 };
    }

    entry.failures += 1;
    if (entry.failures >= this.LOGIN_MAX_FAILURES) {
      entry.lockedUntil = now + this.LOGIN_LOCK_MS;
    }
    this.loginAttempts.set(key, entry);
  }

  /**
   * Clear the failure counter after a successful login.
   * @param {number} windowId
   * @param {string} username
   */
  clearLoginFailures(windowId, username) {
    this.loginAttempts.delete(this.loginLockKey(windowId, username));
  }

  /**
   * List all users (without password hashes)
   * @returns {Promise<Array<{id: number, username: string, created_at: number, last_login: number, has_password: boolean}>>}
   */
  async listUsers() {
    try {
      const result = await this.db.query(
        'SELECT id, username, created_at, last_login, password_hash FROM users WHERE is_active = 1 AND deleted_at IS NULL ORDER BY created_at'
      );

      return result.rows.map((user) => ({
        id: user.id,
        username: user.username,
        created_at: user.created_at,
        last_login: user.last_login,
        has_password: !!user.password_hash,
      }));
    } catch (error) {
      console.error('[Auth] Error listing users:', error);
      return [];
    }
  }

  /**
   * Delete a user and all associated data (CASCADE handled by foreign keys)
   * @param {number} userId
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async deleteUser(userId) {
    try {
      // Don't allow deleting last user
      const users = await this.listUsers();
      if (users.length <= 1) {
        return { success: false, error: 'Cannot delete the last user' };
      }

      // Delete user (CASCADE will delete all related data)
      await this.db.run('DELETE FROM users WHERE id = ?', [userId]);

      // Clear any active sessions for this user
      for (const [windowId, session] of this.sessions.entries()) {
        if (session.id === userId) {
          this.sessions.delete(windowId);
        }
      }

      console.log(`[Auth] Deleted user id=${userId}`);
      return { success: true };
    } catch (error) {
      console.error('[Auth] Error deleting user:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Update user password
   * @param {number} userId
   * @param {string|null} newPassword - New password or null to remove password
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async updatePassword(userId, newPassword) {
    try {
      let passwordHash = null;
      if (newPassword) {
        if (newPassword.length < 8) {
          return { success: false, error: 'Password must be at least 8 characters' };
        }
        if (!/[A-Z]/.test(newPassword)) {
          return { success: false, error: 'Password must contain at least one uppercase letter' };
        }
        if (!/[\d$@$!%*#?&]/.test(newPassword)) {
          return { success: false, error: 'Password must contain at least one number or symbol' };
        }
        passwordHash = await bcrypt.hash(newPassword, 10);
      }

      await this.db.run('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);

      console.log(`[Auth] Updated password for user id=${userId}`);
      return { success: true };
    } catch (error) {
      console.error('[Auth] Error updating password:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get a single user profile by id (without password hash)
   * @param {number} userId
   * @returns {Promise<{id: number, username: string, full_name: string|null, email: string|null}|null>}
   */
  async getUserById(userId) {
    try {
      const result = await this.db.query(
        'SELECT id, username, full_name, email, created_at, last_login FROM users WHERE id = ? AND is_active = 1 AND deleted_at IS NULL',
        [userId]
      );
      return result.rows[0] || null;
    } catch (error) {
      console.error('[Auth] Error getting user:', error);
      return null;
    }
  }

  /**
   * Update the profile of an existing user (display name, email, username)
   * @param {number} userId
   * @param {{username?: string, fullName?: string, email?: string}} fields - Only provided fields are updated
   * @returns {Promise<{success: boolean, user?: {id: number, username: string, full_name: string|null, email: string|null}, error?: string}>}
   */
  async updateProfile(userId, fields = {}) {
    try {
      const updates = [];
      const params = [];
      let newUsername = null;

      if (fields.username !== undefined) {
        const username = String(fields.username).trim();
        if (username.length < 3 || username.length > 20) {
          return { success: false, error: 'Username must be 3-20 characters' };
        }
        if (!/^[a-zA-Z0-9_]+$/.test(username)) {
          return {
            success: false,
            error: 'Username can only contain letters, numbers, and underscores',
          };
        }

        // Check uniqueness, excluding self
        const existing = await this.db.query(
          'SELECT id FROM users WHERE username = ? AND id != ?',
          [username, userId]
        );
        if (existing.rows.length > 0) {
          return { success: false, error: 'Username already exists' };
        }

        updates.push('username = ?');
        params.push(username);
        newUsername = username;
      }

      if (fields.fullName !== undefined) {
        const fullName = String(fields.fullName).trim().replace(/[\r\n\t]+/g, ' ');
        if (fullName.length > 80) {
          return { success: false, error: 'Display name must be 80 characters or fewer' };
        }
        updates.push('full_name = ?');
        params.push(fullName || null);
      }

      if (fields.email !== undefined) {
        const email = String(fields.email).trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return { success: false, error: 'Please enter a valid email address' };
        }
        updates.push('email = ?');
        params.push(email || null);
      }

      if (updates.length === 0) {
        return { success: false, error: 'No profile fields provided' };
      }

      params.push(userId);
      await this.db.run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

      console.log(`[Auth] Updated profile for user id=${userId}`);
      const user = await this.getUserById(userId);
      if (user && newUsername) {
        user.username = newUsername;
      }
      return { success: true, user };
    } catch (error) {
      console.error('[Auth] Error updating profile:', error);
      return { success: false, error: error.message };
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // SESSION MANAGEMENT
  // ═══════════════════════════════════════════════════════════════

  /**
   * Set active session for a window
   * @param {number} windowId - BrowserWindow webContents.id
   * @param {number} userId
   * @param {string} username
   */
  setSession(windowId, userId, username) {
    const SESSION_TTL = 30 * 60 * 1000; // 30 minutes

    this.sessions.set(windowId, {
      id: userId,
      username: username,
      created_at: Date.now(),
      last_activity: Date.now(),
      expires_at: Date.now() + SESSION_TTL,
    });
    console.log(`[Auth] Session created: user=${username} window=${windowId} expires_in=30min`);
  }

  validateSession(windowId) {
    const session = this.sessions.get(windowId);
    if (!session || Date.now() > session.expires_at) {
      this.clearSession(windowId);
      return null;
    }
    return session;
  }

  /**
   * Get active session for a window (validates expiration)
   * @param {number} windowId
   * @returns {{id: number, username: string, created_at: number, last_activity: number, expires_at: number}|null}
   */
  getSession(windowId) {
    const session = this.sessions.get(windowId);

    if (!session) {
      return null;
    }

    // Check if session has expired
    if (Date.now() > session.expires_at) {
      console.log(`[Auth] Session expired: user=${session.username} window=${windowId}`);
      this.clearSession(windowId);
      return null;
    }

    return session;
  }

  /**
   * Refresh session activity (extends expiration)
   * @param {number} windowId
   * @returns {boolean} - true if refreshed, false if session doesn't exist or expired
   */
  refreshSession(windowId) {
    const session = this.sessions.get(windowId);

    if (!session) {
      return false;
    }

    // Check if already expired
    if (Date.now() > session.expires_at) {
      this.clearSession(windowId);
      return false;
    }

    // Extend session by 30 minutes from now
    const SESSION_TTL = 30 * 60 * 1000;
    session.last_activity = Date.now();
    session.expires_at = Date.now() + SESSION_TTL;

    this.sessions.set(windowId, session);
    return true;
  }

  /**
   * Clear session for a window
   * @param {number} windowId
   */
  clearSession(windowId) {
    const session = this.sessions.get(windowId);
    if (session) {
      console.log(`[Auth] Session cleared: user=${session.username} window=${windowId}`);
      this.sessions.delete(windowId);
    }

    // Clear timeout
    if (this.sessionTimeouts.has(windowId)) {
      clearTimeout(this.sessionTimeouts.get(windowId));
      this.sessionTimeouts.delete(windowId);
    }
  }

  /**
   * Clear all sessions
   */
  clearAllSessions() {
    console.log(`[Auth] Clearing all sessions (${this.sessions.size} active)`);

    // Clear all timeouts
    for (const timeoutId of this.sessionTimeouts.values()) {
      clearTimeout(timeoutId);
    }
    this.sessionTimeouts.clear();
    this.sessions.clear();
  }

  // ═══════════════════════════════════════════════════════════════
  // API KEY MANAGEMENT (Encrypted Storage)
  // ═══════════════════════════════════════════════════════════════

  /**
   * Set encrypted API key for a user
   * @param {number} userId
   * @param {string} apiKey
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async setUserApiKey(userId, apiKey) {
    try {
      // Require secure storage - no fallback to base64
      if (!this.safeStorage || !this.safeStorage.isEncryptionAvailable()) {
        console.error('[Auth] Encryption unavailable - API key cannot be stored securely');
        throw new Error(
          'Secure storage unavailable. Please ensure Electron safeStorage is properly configured.'
        );
      }

      // Encrypt using OS-level encryption
      const encrypted = this.safeStorage.encryptString(apiKey);
      const base64 = encrypted.toString('base64');

      await this.db.run('UPDATE user_settings SET api_key_encrypted = ? WHERE user_id = ?', [
        base64,
        userId,
      ]);

      console.log(`[Auth] API key encrypted and saved for user id=${userId}`);
      return { success: true };
    } catch (error) {
      console.error('[Auth] Error setting API key:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get decrypted API key for a user
   * @param {number} userId
   * @returns {Promise<string|null>}
   */
  async getUserApiKey(userId) {
    try {
      const result = await this.db.query(
        'SELECT api_key_encrypted FROM user_settings WHERE user_id = ?',
        [userId]
      );

      if (result.rows.length === 0 || !result.rows[0].api_key_encrypted) {
        return null;
      }

      const base64 = result.rows[0].api_key_encrypted;

      if (!this.safeStorage || !this.safeStorage.isEncryptionAvailable()) {
        // Fallback: decode base64
        return Buffer.from(base64, 'base64').toString('utf-8');
      }

      // Decrypt using OS-level encryption
      const encrypted = Buffer.from(base64, 'base64');
      const decrypted = this.safeStorage.decryptString(encrypted);

      return decrypted;
    } catch (error) {
      console.error('[Auth] Error getting API key:', error);
      return null;
    }
  }
}

module.exports = AuthService;

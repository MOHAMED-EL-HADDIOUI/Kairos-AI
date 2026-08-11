/**
 * Authentication handlers: session lifecycle (login/logout), profile
 * management (create, list, delete, update), password change, encrypted API
 * key storage. Brute-force protection on login lives in AuthService.
 */
module.exports = function registerAuthIpc({ ipcMain, authService }) {
  /**
   * Create new user profile
   * Returns: { success: boolean, userId?: number, error?: string }
   */
  ipcMain.handle('auth:createUser', async (event, { username, password }) => {
    try {
      // Profile creation is a pre-login action; refuse while a session is active.
      if (authService.getSession(event.sender.id)) {
        return { success: false, error: 'Log out before creating another profile' };
      }
      return await authService.createUser(username, password);
    } catch (error) {
      console.error('[IPC] auth:createUser error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Validate credentials and create session
   * Returns: { success: boolean, user?: {id, username}, error?: string }
   */
  ipcMain.handle('auth:login', async (event, { username, password }) => {
    try {
      // Brute-force protection: reject attempts while the (window, username)
      // pair is locked after repeated failures.
      const lock = authService.getLoginLock(event.sender.id, username);
      if (lock.locked) {
        return {
          success: false,
          error: `Too many login attempts. Try again in ${lock.retryAfterSeconds}s.`,
          retryAfter: lock.retryAfterSeconds,
        };
      }

      const user = await authService.validateUser(username, password);

      if (user) {
        authService.clearLoginFailures(event.sender.id, username);
        authService.setSession(event.sender.id, user.id, user.username);
        return {
          success: true,
          user: { id: user.id, username: user.username },
        };
      }

      authService.recordLoginFailure(event.sender.id, username);
      return { success: false, error: 'Invalid credentials' };
    } catch (error) {
      console.error('[IPC] auth:login error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Clear session (logout)
   * Returns: { success: boolean }
   */
  ipcMain.handle('auth:logout', async (event) => {
    try {
      authService.clearSession(event.sender.id);
      return { success: true };
    } catch (error) {
      console.error('[IPC] auth:logout error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get current authenticated user for this window
   * Returns: { id: number, username: string, full_name: string|null, email: string|null } | null
   */
  ipcMain.handle('auth:getCurrentUser', async (event) => {
    try {
      const session = authService.getSession(event.sender.id);
      if (!session) {
        return null;
      }
      const user = await authService.getUserById(session.id);
      return user || { id: session.id, username: session.username, full_name: null, email: null };
    } catch (error) {
      console.error('[IPC] auth:getCurrentUser error:', error);
      return null;
    }
  });

  /**
   * List all user profiles (without sensitive data)
   * Returns: Array<{ id, username, created_at, last_login, has_password }>
   */
  ipcMain.handle('auth:listUsers', async () => {
    try {
      return await authService.listUsers();
    } catch (error) {
      console.error('[IPC] auth:listUsers error:', error);
      return [];
    }
  });

  /**
   * Delete user profile and all associated data
   * Returns: { success: boolean, error?: string }
   */
  ipcMain.handle('auth:deleteUser', async (event, userId) => {
    try {
      const session = authService.validateSession(event.sender.id);
      if (!session) {
        return { success: false, error: 'Not authenticated' };
      }
      if (session.id === userId) {
        return { success: false, error: 'Cannot delete the active profile' };
      }
      authService.refreshSession(event.sender.id);
      return await authService.deleteUser(userId);
    } catch (error) {
      console.error('[IPC] auth:deleteUser error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Update user password
   * Returns: { success: boolean, error?: string }
   */
  ipcMain.handle('auth:updatePassword', async (event, { oldPassword, newPassword }) => {
    try {
      const session = authService.getSession(event.sender.id);
      if (!session) {
        return { success: false, error: 'Not authenticated' };
      }

      // Verify the old password unconditionally: an empty/null oldPassword must
      // never bypass the check (audit §2 — old-password bypass on password change).
      const user = await authService.validateUser(session.username, oldPassword);
      if (!user) {
        return { success: false, error: 'Current password is incorrect' };
      }

      return await authService.updatePassword(session.id, newPassword);
    } catch (error) {
      console.error('[IPC] auth:updatePassword error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Update current user profile (display name, email, username)
   * Returns: { success: boolean, user?: { id, username, full_name, email }, error?: string }
   */
  ipcMain.handle('auth:updateProfile', async (event, fields) => {
    try {
      const session = authService.validateSession(event.sender.id);
      if (!session) {
        return { success: false, error: 'Not authenticated' };
      }
      authService.refreshSession(event.sender.id);

      const result = await authService.updateProfile(session.id, fields || {});
      if (result.success && result.user && result.user.username !== session.username) {
        // Keep the session's username in sync with the renamed profile
        const activeSession = authService.getSession(event.sender.id);
        if (activeSession) {
          authService.setSession(event.sender.id, session.id, result.user.username);
        }
      }
      return result;
    } catch (error) {
      console.error('[IPC] auth:updateProfile error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Set encrypted API key for current user
   * Returns: { success: boolean, error?: string }
   */
  ipcMain.handle('auth:setApiKey', async (event, apiKey) => {
    try {
      const session = authService.getSession(event.sender.id);
      if (!session) {
        return { success: false, error: 'Not authenticated' };
      }

      return await authService.setUserApiKey(session.id, apiKey);
    } catch (error) {
      console.error('[IPC] auth:setApiKey error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get decrypted API key for current user
   * Returns: string | null
   */
  ipcMain.handle('auth:getApiKey', async (event) => {
    try {
      const session = authService.getSession(event.sender.id);
      if (!session) {
        return null;
      }

      return await authService.getUserApiKey(session.id);
    } catch (error) {
      console.error('[IPC] auth:getApiKey error:', error);
      return null;
    }
  });
};
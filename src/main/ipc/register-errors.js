/**
 * Strip control characters and cap length of renderer-supplied strings before
 * they are persisted (log-injection hardening for error:report).
 */
const sanitizeErrorField = (value, maxLen = 4096) => {
  if (typeof value !== 'string') return value;
  // Strip C0 control characters and DEL without a control-char regex literal
  // (avoids no-control-regex while still preserving printable Unicode).
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (code < 32 || code === 127) continue;
    out += ch;
  }
  return out.slice(0, maxLen);
};

/**
 * Error reporting + crash-recovery (autosave) handlers.
 */
module.exports = function registerErrorsIpc({ ipcMain, errorHandler, autoSaveService, sessionUserId }) {
  /**
   * Report error from renderer process
   * Returns: { success: boolean }
   */
  ipcMain.handle('error:report', async (event, errorData) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      // Sanitize every string field of the renderer-supplied payload.
      const safeData = {};
      for (const [key, value] of Object.entries(errorData || {})) {
        safeData[key] = typeof value === 'string' ? sanitizeErrorField(value) : value;
      }
      return await errorHandler.handleRendererError(safeData);
    } catch (error) {
      console.error('[IPC] error:report error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get recent errors
   * Returns: Array of error objects
   */
  ipcMain.handle('error:getRecent', async (event, limit = 50, unresolvedOnly = false) => {
    try {
      if (!sessionUserId(event)) return [];
      return await errorHandler.getRecentErrors(limit, unresolvedOnly);
    } catch (error) {
      console.error('[IPC] error:getRecent error:', error);
      return [];
    }
  });

  /**
   * Mark error as resolved
   * Returns: { success: boolean }
   */
  ipcMain.handle('error:markResolved', async (event, errorId) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      return await errorHandler.markErrorResolved(errorId);
    } catch (error) {
      console.error('[IPC] error:markResolved error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get error statistics
   * Returns: { total, unresolved, byCategory, last24Hours }
   */
  ipcMain.handle('error:getStats', async (event) => {
    try {
      if (!sessionUserId(event)) return { total: 0, unresolved: 0, byCategory: [], last24Hours: 0 };
      return await errorHandler.getErrorStats();
    } catch (error) {
      console.error('[IPC] error:getStats error:', error);
      return { total: 0, unresolved: 0, byCategory: [], last24Hours: 0 };
    }
  });

  /**
   * Save recovery state
   * Returns: { success: boolean }
   */
  ipcMain.handle('autosave:saveState', async (event, state) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      return await autoSaveService.saveRecoveryState(state);
    } catch (error) {
      console.error('[IPC] autosave:saveState error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Check for crash and get recovery data
   * Returns: { crashed: boolean, recoveryData?: object }
   */
  ipcMain.handle('autosave:checkCrash', async (event) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { crashed: false };
      return await autoSaveService.checkForCrash(userId);
    } catch (error) {
      console.error('[IPC] autosave:checkCrash error:', error);
      return { crashed: false };
    }
  });

  /**
   * Mark recovery as completed
   * Returns: { success: boolean }
   */
  ipcMain.handle('autosave:markRecovered', async (event, recoveryId) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      return await autoSaveService.markAsRecovered(recoveryId);
    } catch (error) {
      console.error('[IPC] autosave:markRecovered error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Discard recovery state
   * Returns: { success: boolean }
   */
  ipcMain.handle('autosave:discardRecovery', async (event, recoveryId) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      return await autoSaveService.discardRecovery(recoveryId);
    } catch (error) {
      console.error('[IPC] autosave:discardRecovery error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Start auto-save service
   * Returns: { success: boolean }
   */
  ipcMain.handle('autosave:start', async (event) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { success: false, error: 'Not authenticated' };
      autoSaveService.start(userId);
      return { success: true };
    } catch (error) {
      console.error('[IPC] autosave:start error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Stop auto-save service
   * Returns: { success: boolean }
   */
  ipcMain.handle('autosave:stop', async (event) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      autoSaveService.stop();
      return { success: true };
    } catch (error) {
      console.error('[IPC] autosave:stop error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get auto-save status
   * Returns: { isRunning: boolean, interval: number, currentUserId: number }
   */
  ipcMain.handle('autosave:getStatus', async (event) => {
    try {
      if (!sessionUserId(event)) return { isRunning: false, interval: 30000, currentUserId: null };
      return autoSaveService.getStatus();
    } catch (error) {
      console.error('[IPC] autosave:getStatus error:', error);
      return { isRunning: false, interval: 30000, currentUserId: null };
    }
  });
};
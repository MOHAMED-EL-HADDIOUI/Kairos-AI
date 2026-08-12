const { isBackupDestAllowed } = require('../lib/path-guard');

/**
 * Backup & restore handlers. Every operation requires a session and every
 * path is confined to userData/backups or the allowed temp directory.
 */
module.exports = function registerBackupIpc({
  ipcMain,
  backupService,
  sessionUserId,
  isPathAllowed: isBackupDestAllowedFn = isBackupDestAllowed,
}) {
  /**
   * Create manual backup
   * Returns: { success: boolean, path?: string, metadata?: object, error?: string }
   */
  ipcMain.handle('backup:create', async (event) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      return await backupService.createBackup('manual', { trigger: 'user' });
    } catch (error) {
      console.error('[IPC] backup:create error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * List all available backups
   * Returns: Array<{ filename: string, path: string, metadata: object }>
   */
  ipcMain.handle('backup:list', async (event) => {
    try {
      if (!sessionUserId(event)) return [];
      return await backupService.listBackups();
    } catch (error) {
      console.error('[IPC] backup:list error:', error);
      return [];
    }
  });

  /**
   * Restore from backup
   * Returns: { success: boolean, error?: string }
   */
  ipcMain.handle('backup:restore', async (event, backupPath) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      if (!isBackupDestAllowedFn(backupPath)) return { success: false, error: 'Path not allowed' };
      return await backupService.restoreFromBackup(backupPath);
    } catch (error) {
      console.error('[IPC] backup:restore error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Delete specific backup
   * Returns: { success: boolean, error?: string }
   */
  ipcMain.handle('backup:delete', async (event, backupPath) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      if (!isBackupDestAllowedFn(backupPath)) return { success: false, error: 'Path not allowed' };
      return await backupService.deleteBackup(backupPath);
    } catch (error) {
      console.error('[IPC] backup:delete error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Export database to user-chosen location
   * Returns: { success: boolean, path?: string, error?: string }
   */
  ipcMain.handle('backup:export', async (event, { destPath, compress }) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      if (typeof destPath !== 'string' || !isBackupDestAllowedFn(destPath)) {
        return { success: false, error: 'Path not allowed' };
      }
      return await backupService.exportDatabase(destPath, compress);
    } catch (error) {
      console.error('[IPC] backup:export error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Import database from file
   * Returns: { success: boolean, error?: string }
   */
  ipcMain.handle('backup:import', async (event, sourcePath) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      if (!isBackupDestAllowedFn(sourcePath)) return { success: false, error: 'Path not allowed' };
      return await backupService.importDatabase(sourcePath);
    } catch (error) {
      console.error('[IPC] backup:import error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get backup configuration
   * Returns: { enabled: boolean, frequency: string, time: string, keepCount: number, backupOnQuit: boolean }
   */
  ipcMain.handle('backup:getConfig', async (event) => {
    try {
      if (!sessionUserId(event)) return backupService.config;
      return backupService.getConfig();
    } catch (error) {
      console.error('[IPC] backup:getConfig error:', error);
      return backupService.config;
    }
  });

  /**
   * Update backup configuration
   * Returns: { success: boolean }
   */
  ipcMain.handle('backup:setConfig', async (event, config) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      return backupService.setConfig(config);
    } catch (error) {
      console.error('[IPC] backup:setConfig error:', error);
      return { success: false, error: error.message };
    }
  });
};
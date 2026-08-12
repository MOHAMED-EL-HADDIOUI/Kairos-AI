/**
 * Update handlers. Check/status are read-only and intentionally public so the
 * UI can show availability before login; install is the only privileged action
 * and requires a session.
 */
module.exports = function registerUpdatesIpc({
  ipcMain,
  updates,
  sessionUserId,
  getWindow = () => null,
}) {
  const relay = (type) => (payload) => {
    const win = getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('update:event', { type, ...(payload || {}) });
    }
  };

  const EVENT_TYPES = [
    'checking',
    'update-available',
    'update-not-available',
    'download-progress',
    'update-downloaded',
    'error',
  ];
  const attached = EVENT_TYPES.map((type) => {
    const listener = relay(type);
    updates.on(type, listener);
    return { type, listener };
  });

  ipcMain.handle('update:check', async (event, manual) => {
    try {
      return await updates.checkForUpdates({ manual: !!manual });
    } catch (error) {
      console.error('[IPC] update:check error:', error);
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('update:getStatus', async () => {
    try {
      return updates.getStatus();
    } catch (error) {
      console.error('[IPC] update:getStatus error:', error);
      return { status: 'idle', error: error.message };
    }
  });

  ipcMain.handle('update:download', async (event) => {
    try {
      if (!sessionUserId(event)) return { ok: false, error: 'Not authenticated' };
      return await updates.downloadUpdate();
    } catch (error) {
      console.error('[IPC] update:download error:', error);
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('update:install', async (event) => {
    try {
      if (!sessionUserId(event)) return { ok: false, error: 'Not authenticated' };
      return updates.quitAndInstall();
    } catch (error) {
      console.error('[IPC] update:install error:', error);
      return { ok: false, error: error.message };
    }
  });

  return {
    detach: () => attached.forEach(({ type, listener }) => updates.off(type, listener)),
  };
};
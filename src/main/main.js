const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  session,
  shell,
  Tray,
  Menu,
  Notification,
  safeStorage,
} = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');

// Redirect every piece of per-user state — database, migrations, backups,
// electron-store — to a throwaway directory when KAIROS_USER_DATA is set.
// End-to-end tests drive the real app, so without this they would create users
// and job applications in the installed profile's kairos.db and permanently
// mutate real data. This must run before anything reads app.getPath('userData'),
// which is why it sits above the Store construction and the requires below.
if (process.env.KAIROS_USER_DATA) {
  app.setPath('userData', process.env.KAIROS_USER_DATA);
}

// ─── Database Initialization ─────────────────────────────────
const KairosDatabase = require('../database/database');
const MigrationService = require('../database/migration-service');
const AuthService = require('./auth');
const BackupService = require('./backup-service');
const ErrorHandler = require('./error-handler');
const AutoSaveService = require('./autosave-service');
const RateLimiter = require('./rate-limiter');
const CostEstimator = require('./cost-estimator');
const BudgetManager = require('./budget-manager');
const PromptGuard = require('./prompt-guard');

const { isPathAllowed } = require('./lib/path-guard');
const { initSentry } = require('./lib/sentry');
const { loadOrCreateKey } = require('./lib/key-store');
const registerDbIpc = require('./ipc/register-db');
const registerAuthIpc = require('./ipc/register-auth');
const registerBackupIpc = require('./ipc/register-backup');
const registerErrorsIpc = require('./ipc/register-errors');
const registerAiIpc = require('./ipc/register-ai');
const registerFilesIpc = require('./ipc/register-files');
const { createUpdateService } = require('./update-service');
const registerUpdatesIpc = require('./ipc/register-updates');

const dbPath = path.join(app.getPath('userData'), 'kairos.db');
const db = new KairosDatabase(dbPath);
const migrationService = new MigrationService(db, app.getPath('userData'));
const authService = new AuthService(db);
const backupService = new BackupService(db, app.getPath('userData'));
const errorHandler = new ErrorHandler(app, db, initSentry());
const autoSaveService = new AutoSaveService(db);
const rateLimiter = new RateLimiter(db);
const costEstimator = new CostEstimator(db);
const budgetManager = new BudgetManager(db, costEstimator);
const promptGuard = new PromptGuard();

let mainWindow;
let tray = null;
let migrationComplete = false;

/**
 * Resolve the authenticated user for a renderer window, refreshing the session
 * sliding window on every call. Returns null when unauthenticated.
 *
 * Prefer this over trusting renderer-supplied userId parameters: the main
 * process is the identity authority, and no renderer argument can substitute
 * for it.
 */
function sessionUserId(event) {
  const session = authService.validateSession(event.sender.id);
  if (!session) return null;
  authService.refreshSession(event.sender.id);
  return session.id;
}

function createTray() {
  try {
    const iconPath = path.join(__dirname, '..', '..', 'assets', 'kairos-logo.png');
    if (fs.existsSync(iconPath)) {
      tray = new Tray(iconPath);
      const contextMenu = Menu.buildFromTemplate([
        { label: 'Show Kairos AI', click: () => mainWindow?.show() },
        { label: 'New AI Chat', click: () => mainWindow?.webContents.send('nav:navigate', 'chat') },
        { type: 'separator' },
        { label: 'Quit Kairos AI', click: () => app.quit() },
      ]);
      tray.setToolTip('Kairos AI Operating System');
      tray.setContextMenu(contextMenu);
    }
  } catch (e) {
    console.warn('Tray icon creation skipped:', e);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    title: 'Kairos AI',
    frame: false,
    titleBarStyle: 'hidden',
    icon: path.join(__dirname, '..', '..', 'assets', 'kairos-logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      plugins: false,
    },
    backgroundColor: '#0a0a0f',
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.setMenuBarVisibility(false);

  // Security: deny popups/new windows entirely. External links are handed to
  // the OS through shell.openExternal (scheme-validated in preload); a new
  // BrowserWindow would inherit the preload bridge and grant any remote origin
  // full IPC authority, so it is never allowed.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.toString());
      }
    } catch {
      // Malformed URL — deny and move on.
    }
    return { action: 'deny' };
  });

  // Security: block top-level navigation away from the app's own index.html.
  // A bare file:// prefix check would let a crafted <a href="file://..."> or
  // window.location assignment load an arbitrary local HTML file into this
  // window — which then inherits the preload bridge. Only the exact packaged
  // entry page is allowed.
  const indexHtmlUrl = pathToFileURL(path.join(__dirname, '..', 'renderer', 'index.html')).href;
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.split('#')[0] !== indexHtmlUrl) event.preventDefault();
  });

  // DevTools is a development affordance, not a shipping one. This used to run
  // unconditionally, so the packaged app greeted every user with an open
  // inspector; it also raced the e2e harness, which sometimes attached to the
  // DevTools window instead of the app. Opt in explicitly with KAIROS_DEVTOOLS=1
  // when debugging a packaged build.
  const wantsDevTools =
    process.env.KAIROS_DEVTOOLS === '1' || (!app.isPackaged && process.env.NODE_ENV !== 'test');

  if (wantsDevTools) {
    mainWindow.webContents.openDevTools();
  }

  createTray();
}

ipcMain.handle('notify:show', async (event, { title, body }) => {
  if (!sessionUserId(event)) return false;
  if (Notification.isSupported()) {
    new Notification({ title: title || 'Kairos AI', body: body || '' }).show();
    return true;
  }
  return false;
});

// ─── Database Initialization & Migration ─────────────────────
app.whenReady().then(async () => {
  // Setup error handlers FIRST (before anything else can fail)
  try {
    errorHandler.setupMainProcessHandlers();
    console.log('[App] Error handlers initialized');
  } catch (error) {
    console.error('[App] Error handler setup failed:', error);
  }

  // Security headers for any http(s) content the app ever loads. (The local
  // file:// page is governed by the CSP meta tag in index.html; Electron's
  // webRequest API does not intercept the file: scheme.)
  try {
    const CSP = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://integrate.api.nvidia.com https://api.openai.com https://api.anthropic.com https://generativelanguage.googleapis.com https://api.deepseek.com https://api.x.ai https://openrouter.ai https://api.cohere.com https://api.mistral.ai https://api.together.xyz https://api.fireworks.ai https://api-inference.huggingface.co http://localhost:11434 http://localhost:1234 http://localhost:8080 http://localhost:8000 http://localhost:4891 http://localhost:1337",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self'",
      'frame-src blob: data:',
      "worker-src 'self' blob:",
    ].join('; ');
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      try {
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Security-Policy': [CSP],
          },
        });
      } catch {
        callback({ responseHeaders: details.responseHeaders });
      }
    });
  } catch (error) {
    console.warn('[App] Failed to register CSP response headers:', error);
  }

  // Initialize database
  try {
    // Encryption key comes from safeStorage, which requires app ready.
    db.setEncryptionKey(loadOrCreateKey({ safeStorage, userDataPath: app.getPath('userData') }));
    db.init();
    console.log('[App] Database initialized successfully');
  } catch (error) {
    console.error('[App] Database initialization failed:', error);
    // Show error dialog to user
    dialog.showErrorBox(
      'Database Error',
      'Failed to initialize database. The application cannot start. Please contact support.'
    );
    // Must exit - app cannot function without database
    app.quit();
    return;
  }

  // Schedule automatic backups
  try {
    backupService.scheduleBackups();
    console.log('[App] Backup scheduler initialized');
  } catch (error) {
    console.error('[App] Backup scheduler failed:', error);
  }

  createWindow();

  // Trigger migration after window loads
  mainWindow.webContents.on('did-finish-load', async () => {
    if (!migrationComplete && !migrationService.isMigrationComplete()) {
      console.log('[App] Requesting localStorage data for migration...');
      try {
        // Request localStorage data from renderer
        const localStorageData = await mainWindow.webContents.executeJavaScript(`
          (function() {
            const keys = ['kairos_state_v3', 'kairos_state_v2', 'cvgenie_state_v1'];
            for (const key of keys) {
              const data = localStorage.getItem(key);
              if (data) {
                try {
                  return JSON.parse(data);
                } catch (e) {
                  console.warn('Failed to parse localStorage:', e);
                }
              }
            }
            return null;
          })();
        `);

        if (localStorageData) {
          console.log('[App] Starting migration...');
          const result = await migrationService.migrateFromLocalStorage(localStorageData);

          if (result.success) {
            console.log('[App] Migration completed successfully');
            if (result.stats) {
              console.log('[App] Migration stats:', result.stats);
            }
            migrationComplete = true;

            // Notify renderer that migration is complete
            mainWindow.webContents.send('migration:complete', result);
          } else {
            console.error('[App] Migration failed:', result.error);
            dialog.showErrorBox('Migration Error', `Failed to migrate data: ${result.error}`);
          }
        } else {
          console.log('[App] No localStorage data found to migrate');
          migrationService.markMigrationComplete();
          migrationComplete = true;
        }
      } catch (error) {
        console.error('[App] Migration error:', error);
      }
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // Close database before quitting
    db.close();
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('before-quit', async () => {
  // Stop auto-save service
  autoSaveService.stop();

  // Stop update checks
  updates.stop();

  // Create backup on quit if enabled
  const config = backupService.getConfig();
  if (config.backupOnQuit) {
    console.log('[App] Creating backup before quit...');
    try {
      await backupService.createBackup('on-quit', { trigger: 'app-quit' });
      console.log('[App] Backup completed');
    } catch (error) {
      console.error('[App] Backup on quit failed:', error);
    }
  }

  // Cancel scheduled backups
  backupService.cancelScheduledBackups();

  // Clear all auth sessions
  authService.clearAllSessions();

  // Mark clean shutdown (for crash detection)
  try {
    const currentUser = authService.getCurrentUser(mainWindow.id);
    if (currentUser) {
      // Save one final recovery state marking clean shutdown
      await autoSaveService.saveRecoveryState({
        timestamp: Date.now(),
        cleanShutdown: true,
        message: 'App closed normally',
      });
    }
  } catch (error) {
    console.error('[App] Failed to mark clean shutdown:', error);
  }

  // Close database connection
  db.close();
});

// ─── IPC Handler Registration ────────────────────────────────
// Each family registers itself with ipcMain at module load, mirroring the
// previous top-level `ipcMain.handle(...)` calls in this file.

registerDbIpc({ ipcMain, db, authService });

registerAuthIpc({ ipcMain, authService });

registerBackupIpc({ ipcMain, backupService, sessionUserId });

registerErrorsIpc({ ipcMain, errorHandler, autoSaveService, sessionUserId });

registerAiIpc({
  ipcMain,
  authService,
  rateLimiter,
  costEstimator,
  budgetManager,
  promptGuard,
  sessionUserId,
});

registerFilesIpc({
  ipcMain,
  dialog,
  sessionUserId,
  isPathAllowed,
  getMainWindow: () => mainWindow,
});

// ─── Updates ──────────────────────────────────────────────────
// electron-updater self-disables outside packaged builds; the service is a
// thin injectable wrapper so tests never touch the real updater.
const updates = createUpdateService({
  updater: (() => {
    try {
      const { autoUpdater } = require('electron-updater');
      return autoUpdater;
    } catch (error) {
      console.warn('[Update] electron-updater unavailable:', error.message);
      return null;
    }
  })(),
  logger: console,
});

registerUpdatesIpc({
  ipcMain,
  updates,
  sessionUserId,
  getWindow: () => mainWindow,
});

// One early silent check, then the service's own 4h timer.
updates.start();
if (!process.argv.includes('--no-update-check')) {
  updates.checkForUpdates({ manual: false }).catch(() => {});
}

// ─── Temp Directory ───────────────────────────────────────
ipcMain.handle('app:getTempDir', () => {
  return path.join(os.tmpdir(), 'kairos-ai');
});

// ─── Window Controls (frameless) ───────────────────────────
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});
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
} = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { spawn } = require('child_process');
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

const dbPath = path.join(app.getPath('userData'), 'kairos.db');
const db = new KairosDatabase(dbPath);
const migrationService = new MigrationService(db, app.getPath('userData'));
const authService = new AuthService(db);
const backupService = new BackupService(db, app.getPath('userData'));
const errorHandler = new ErrorHandler(app, db);
const autoSaveService = new AutoSaveService(db);
const rateLimiter = new RateLimiter(db);
const costEstimator = new CostEstimator(db);
const budgetManager = new BudgetManager(db, costEstimator);
const promptGuard = new PromptGuard();

let mainWindow;
let tray = null;
let migrationComplete = false;

// ─── Security: Allowed paths for IPC file operations ─────────
function isPathAllowed(filePath) {
  // Reject null bytes and suspicious inputs
  if (filePath === null || filePath === undefined) return false;
  if (typeof filePath !== 'string') return false;
  if (filePath.includes('\0')) return false;
  if (filePath.length > 2048) return false; // Prevent DoS via huge paths

  // Normalize path (resolve ., .., symlinks, mixed separators)
  let normalized;
  try {
    normalized = path.normalize(filePath);
  } catch (e) {
    console.error('[Security] Path normalization failed:', e);
    return false;
  }

  // Resolve to absolute path
  let resolved;
  try {
    // nosemgrep: path-join-resolve-traversal
    resolved = path.resolve(normalized);
  } catch (e) {
    console.error('[Security] Path resolution failed:', e);
    return false;
  }

  // Define allowed base directory
  const tempDir = path.resolve(path.join(os.tmpdir(), 'kairos-ai'));
  const allowedDirs = [tempDir];

  // Check if resolved path is within any allowed directory
  const isAllowed = allowedDirs.some((allowed) => {
    const allowedNormalized = path.normalize(allowed);
    // nosemgrep: path-join-resolve-traversal
    const allowedResolved = path.resolve(allowedNormalized);

    // Ensure allowed directory is absolute
    if (!path.isAbsolute(allowedResolved)) return false;

    // Check containment: resolved must start with allowedResolved + separator
    const allowedWithSep = allowedResolved + path.sep;
    return resolved === allowedResolved || resolved.startsWith(allowedWithSep);
  });

  if (!isAllowed) {
    console.warn(`[Security] Path traversal attempt blocked: ${filePath} -> ${resolved}`);
  }

  return isAllowed;
}

/**
 * Where a renderer-requested database backup may be written.
 *
 * Wider than isPathAllowed() by exactly one directory: the app's own
 * userData/backups folder, which is where BackupService already writes and
 * where a renderer-initiated backup legitimately belongs. Everything else —
 * including the user's Documents folder or a network share — is refused,
 * because the file being copied contains password hashes.
 */
function isBackupDestAllowed(destPath) {
  if (typeof destPath !== 'string') return false;
  if (destPath.includes('\0')) return false;
  if (destPath.length > 2048) return false;

  let resolved;
  try {
    // nosemgrep: path-join-resolve-traversal
    resolved = path.resolve(path.normalize(destPath));
  } catch (e) {
    console.error('[Security] Backup path resolution failed:', e);
    return false;
  }

  // nosemgrep: path-join-resolve-traversal
  const backupsDir = path.resolve(path.join(app.getPath('userData'), 'backups'));
  const withinBackups = resolved !== backupsDir && resolved.startsWith(backupsDir + path.sep);

  if (!withinBackups && !isPathAllowed(destPath)) {
    console.warn(`[Security] Backup destination blocked: ${destPath} -> ${resolved}`);
    return false;
  }
  return true;
}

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

  // Remove auto-login for default user
  // mainWindow.webContents.on('did-finish-load', () => {
  //   // Create session for default user automatically
  //   // authService.setSession(mainWindow.id, 1, 'default');
  // });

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

// ─── Database IPC Handlers ──────────────────────────────────

/**
 * Classify a renderer-supplied SQL string as a read or a write.
 *
 * better-sqlite3's `prepare()` happily accepts DDL and pragmas, so the only
 * thing standing between the renderer and `DROP TABLE users` / `ATTACH
 * DATABASE` is this allowlist. Anything that is not recognisably one of the
 * seven CRUD verbs is rejected outright rather than passed through.
 *
 * @returns {'read'|'write'|null} null when the statement is not allowed
 */
/**
 * Tables that must never be reachable through the generic db:* IPC.
 *
 * The main process already exposes purpose-built, session-gated accessors
 * (auth:*, backup:*) for the data behind them; the renderer has no legitimate
 * business selecting user rows, sessions, or key blobs through the raw SQL
 * channel. Blocking them here keeps password hashes, encrypted API-key blobs
 * and session state out of reach of any renderer-side compromise.
 */
const SENSITIVE_TABLE_RE = /(^|[^a-zA-Z_])(users|sessions|api_keys)([^a-zA-Z_]|$)/i;

function isSensitiveSql(sql) {
  return typeof sql === 'string' && SENSITIVE_TABLE_RE.test(sql);
}

function classifySql(sql) {
  if (typeof sql !== 'string') return null;
  if (isSensitiveSql(sql)) return null; // Crown-jewel tables are denied outright
  const trimmed = sql.trim().toUpperCase();
  if (trimmed.startsWith('SELECT')) return 'read';
  return ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'].some((op) => trimmed.startsWith(op))
    ? 'write'
    : null;
}

/**
 * Execute SELECT query (with session validation)
 * Returns: { success: boolean, rows: Array, error?: string }
 */
ipcMain.handle('db:query', async (event, sql, params = []) => {
  try {
    // Validate session
    const session = authService.validateSession(event.sender.id);
    if (!session) {
      return { success: false, error: 'Not authenticated', rows: [] };
    }

    // Basic SQL injection prevention - only allow SELECT, never on sensitive tables
    const trimmed = sql.trim().toUpperCase();
    if (!trimmed.startsWith('SELECT')) {
      return { success: false, error: 'Only SELECT queries allowed in db:query', rows: [] };
    }
    if (isSensitiveSql(sql)) {
      return { success: false, error: 'Table not accessible via db:query', rows: [] };
    }

    // Security: Refresh session activity on each request
    authService.refreshSession(event.sender.id);

    return db.query(sql, params);
  } catch (error) {
    console.error('[IPC] db:query error:', error);
    return { success: false, error: error.message, rows: [] };
  }
});

/**
 * Execute INSERT, UPDATE, DELETE (with session validation)
 * Returns: { success: boolean, changes: number, lastInsertRowid?: number, error?: string }
 */
ipcMain.handle('db:run', async (event, sql, params = []) => {
  try {
    // Validate session
    const session = authService.validateSession(event.sender.id);
    if (!session) {
      return { success: false, error: 'Not authenticated', changes: 0 };
    }

    // Validate SQL operation type
    const trimmed = sql.trim().toUpperCase();
    const allowed = ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'];
    const isAllowed = allowed.some((op) => trimmed.startsWith(op));

    if (!isAllowed) {
      return {
        success: false,
        error: 'Only INSERT/UPDATE/DELETE/REPLACE allowed in db:run',
        changes: 0,
      };
    }
    if (isSensitiveSql(sql)) {
      return { success: false, error: 'Table not accessible via db:run', changes: 0 };
    }

    // Security: Refresh session activity on each request
    authService.refreshSession(event.sender.id);

    return db.run(sql, params);
  } catch (error) {
    console.error('[IPC] db:run error:', error);
    return { success: false, error: error.message, changes: 0 };
  }
});

/**
 * Execute multiple operations in a transaction
 * operations: [{ sql: string, params: array, type: 'query'|'run' }]
 * Returns: { success: boolean, results: Array, error?: string }
 */
ipcMain.handle('db:transaction', async (event, operations) => {
  try {
    // This handler used to accept `(_, operations)` — no session check and no
    // statement allowlist, while db:query and db:run directly above it had
    // both. Since KairosDatabase.transaction() calls `prepare()` on whatever
    // string it is handed, that made this the one channel through which an
    // unauthenticated renderer could run arbitrary SQL: DDL, pragmas, or a
    // SELECT over the bcrypt hashes in `users`. It is brought in line here.
    const session = authService.validateSession(event.sender.id);
    if (!session) {
      return { success: false, error: 'Not authenticated', results: [] };
    }

    if (!Array.isArray(operations)) {
      return { success: false, error: 'Operations must be an array', results: [] };
    }

    // Validate each operation
    for (const op of operations) {
      if (!op || !op.sql || !op.type) {
        return { success: false, error: 'Each operation must have sql and type', results: [] };
      }
      if (op.type !== 'query' && op.type !== 'run') {
        return { success: false, error: `Invalid operation type: ${op.type}`, results: [] };
      }
      // `type` decides between stmt.all() and stmt.run(); it must agree with
      // the statement itself, or a write could be smuggled in as a 'query'.
      const kind = classifySql(op.sql);
      if (kind === null) {
        return {
          success: false,
          error: 'Only SELECT/INSERT/UPDATE/DELETE/REPLACE allowed in db:transaction',
          results: [],
        };
      }
      if ((op.type === 'query') !== (kind === 'read')) {
        return {
          success: false,
          error: `Operation type "${op.type}" does not match its statement`,
          results: [],
        };
      }
    }

    authService.refreshSession(event.sender.id);

    return db.transaction(operations);
  } catch (error) {
    console.error('[IPC] db:transaction error:', error);
    return { success: false, error: error.message, results: [] };
  }
});

/**
 * Backup database to specified path
 * Returns: { success: boolean, path?: string, error?: string }
 */
ipcMain.handle('db:backup', async (event, destPath) => {
  try {
    // kairos.db holds every user's bcrypt hash alongside their data, and this
    // handler previously took any renderer-supplied path, created the parent
    // directory for it, and wrote the whole database there — unauthenticated.
    // That is an arbitrary-location credential dump, so it now requires a
    // session and confines the destination the same way the file handlers do.
    const session = authService.validateSession(event.sender.id);
    if (!session) {
      return { success: false, error: 'Not authenticated' };
    }

    if (!isBackupDestAllowed(destPath)) {
      return { success: false, error: 'Destination path not allowed' };
    }

    authService.refreshSession(event.sender.id);

    // Validate destination path
    const destDir = path.dirname(destPath);
    if (!fs.existsSync(destDir)) {
      await fs.promises.mkdir(destDir, { recursive: true });
    }

    return await db.backup(destPath);
  } catch (error) {
    console.error('[IPC] db:backup error:', error);
    return { success: false, error: error.message };
  }
});

// ─── Authentication IPC Handlers ────────────────────────────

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

// ─── Backup & Restore IPC Handlers ──────────────────────────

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
    if (!isBackupDestAllowed(backupPath)) return { success: false, error: 'Path not allowed' };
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
    if (!isBackupDestAllowed(backupPath)) return { success: false, error: 'Path not allowed' };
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
    if (typeof destPath !== 'string' || !isBackupDestAllowed(destPath)) {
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
    if (!isBackupDestAllowed(sourcePath)) return { success: false, error: 'Path not allowed' };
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

// ─── Error Handling & Crash Recovery IPC Handlers ─────────────

/**
 * Report error from renderer process
 * Returns: { success: boolean }
 */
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

// ─── Rate Limiting & Cost Control IPC Handlers ─────────────

/**
 * Check rate limit for operation
 * Returns: { allowed: boolean, reason?, retryAfter? }
 */
ipcMain.handle('rateLimit:check', async (event, _userId, operation) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return { allowed: false, reason: 'Not authenticated' };
    return await rateLimiter.checkLimit(userId, operation);
  } catch (error) {
    console.error('[IPC] rateLimit:check error:', error);
    return { allowed: false, reason: 'Rate limit check failed', error: error.message };
  }
});

/**
 * Record API usage
 * Returns: { success: boolean }
 */
ipcMain.handle('rateLimit:record', async (event, _userId, operation) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return { success: false, error: 'Not authenticated' };
    return await rateLimiter.recordUsage(userId, operation);
  } catch (error) {
    console.error('[IPC] rateLimit:record error:', error);
    return { success: false, error: error.message };
  }
});

/**
 * Get rate limit statistics
 * Returns: { minute, hour, day, byOperation, remaining, percentUsed }
 */
ipcMain.handle('rateLimit:getStats', async (event, _userId) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null)
      return { minute: 0, hour: 0, day: 0, byOperation: [], remaining: {}, percentUsed: {} };
    return await rateLimiter.getStats(userId);
  } catch (error) {
    console.error('[IPC] rateLimit:getStats error:', error);
    return { minute: 0, hour: 0, day: 0, byOperation: [], remaining: {}, percentUsed: {} };
  }
});

/**
 * Reset rate limits for user (admin function)
 * Returns: { success: boolean }
 */
ipcMain.handle('rateLimit:reset', async (event, _userId) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return { success: false, error: 'Not authenticated' };
    return await rateLimiter.resetLimits(userId);
  } catch (error) {
    console.error('[IPC] rateLimit:reset error:', error);
    return { success: false, error: error.message };
  }
});

/**
 * Estimate cost for operation
 * Returns: { estimatedCost, estimatedTokens, operation, provider, model }
 */
ipcMain.handle('cost:estimate', async (_, operation, options) => {
  try {
    return costEstimator.estimate(operation, options);
  } catch (error) {
    console.error('[IPC] cost:estimate error:', error);
    return { estimatedCost: 0.01, error: error.message };
  }
});

/**
 * Calculate actual cost from token usage
 * Returns: { inputCost, outputCost, totalCost, totalTokens }
 */
ipcMain.handle('cost:calculateActual', async (_, inputTokens, outputTokens, options) => {
  try {
    return costEstimator.calculateActual(inputTokens, outputTokens, options);
  } catch (error) {
    console.error('[IPC] cost:calculateActual error:', error);
    return { totalCost: 0, error: error.message };
  }
});

/**
 * Record cost in database
 * Returns: { success: boolean }
 */
ipcMain.handle('cost:record', async (event, _userId, operation, estimate, actual) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return { success: false, error: 'Not authenticated' };
    return await costEstimator.recordCost(userId, operation, estimate, actual);
  } catch (error) {
    console.error('[IPC] cost:record error:', error);
    return { success: false, error: error.message };
  }
});

/**
 * Get spending statistics
 * Returns: { total, today, month, byOperation, topCosts }
 */
ipcMain.handle('cost:getStats', async (event, _userId) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return { total: {}, today: {}, month: {}, byOperation: [], topCosts: [] };
    return await costEstimator.getSpendingStats(userId);
  } catch (error) {
    console.error('[IPC] cost:getStats error:', error);
    return { total: {}, today: {}, month: {}, byOperation: [], topCosts: [] };
  }
});

/**
 * Check budget before operation
 * Returns: { allowed: boolean, reason?, alerts?, requiresConfirmation? }
 */
ipcMain.handle('budget:check', async (event, _userId, estimatedCost) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return { allowed: false, reason: 'Not authenticated' };
    return await budgetManager.checkBudget(userId, estimatedCost);
  } catch (error) {
    console.error('[IPC] budget:check error:', error);
    return { allowed: false, reason: 'Budget check failed', error: error.message };
  }
});

/**
 * Get user's budget limits
 * Returns: { daily, monthly, alertThreshold, confirmationThreshold, enabled }
 */
ipcMain.handle('budget:getLimits', async (event, _userId) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return budgetManager.defaultLimits;
    return await budgetManager.getUserLimits(userId);
  } catch (error) {
    console.error('[IPC] budget:getLimits error:', error);
    return budgetManager.defaultLimits;
  }
});

/**
 * Update user's budget limits
 * Returns: { success: boolean }
 */
ipcMain.handle('budget:updateLimits', async (event, _userId, limits) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return { success: false, error: 'Not authenticated' };
    return await budgetManager.updateLimits(userId, limits);
  } catch (error) {
    console.error('[IPC] budget:updateLimits error:', error);
    return { success: false, error: error.message };
  }
});

/**
 * Get budget summary
 * Returns: { limits, spending, remaining, percentUsed, alerts, status }
 */
ipcMain.handle('budget:getSummary', async (event, _userId) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null)
      return {
        limits: {},
        spending: {},
        remaining: {},
        percentUsed: {},
        alerts: [],
        status: 'unknown',
      };
    return await budgetManager.getSummary(userId);
  } catch (error) {
    console.error('[IPC] budget:getSummary error:', error);
    return {
      limits: {},
      spending: {},
      remaining: {},
      percentUsed: {},
      alerts: [],
      status: 'unknown',
    };
  }
});

/**
 * Get unacknowledged budget alerts
 * Returns: Array of alert objects
 */
ipcMain.handle('budget:getAlerts', async (event, _userId) => {
  try {
    const userId = sessionUserId(event);
    if (userId === null) return [];
    return await budgetManager.getUnacknowledgedAlerts(userId);
  } catch (error) {
    console.error('[IPC] budget:getAlerts error:', error);
    return [];
  }
});

/**
 * Acknowledge budget alert
 * Returns: { success: boolean }
 */
ipcMain.handle('budget:acknowledgeAlert', async (event, alertId) => {
  try {
    if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
    return await budgetManager.acknowledgeAlert(alertId);
  } catch (error) {
    console.error('[IPC] budget:acknowledgeAlert error:', error);
    return { success: false, error: error.message };
  }
});

// ─── Prompt Guard (Security) - Centralized Enforcement ─────────────────────────────────────────────────

/**
 * Validate user input for prompt injection attacks
 * Parameters: { input: string, context?: { userId, operation } }
 * Returns: { safe: boolean, violations: [], sanitized: string, severity: string, blocked: boolean }
 */
ipcMain.handle('promptGuard:validate', async (event, { input, context }) => {
  try {
    // Attribute the check to the session that owns this renderer rather than to
    // a renderer-supplied userId. The screening itself runs either way — an
    // unauthenticated caller still gets its prompt inspected — but the identity
    // written into the violation log is one the renderer cannot choose.
    const session = authService.validateSession(event.sender.id);
    return promptGuard.validate(input, {
      ...(context || {}),
      userId: session ? session.id : null,
    });
  } catch (error) {
    console.error('[IPC] promptGuard:validate error:', error);
    return {
      safe: false,
      violations: [{ type: 'validation_error', message: error.message }],
      sanitized: '',
      severity: 'critical',
      blocked: true,
    };
  }
});

// ─── Where AI request enforcement actually happens ───────────────────────────
//
// There is deliberately no `ai:*` IPC channel and no main-process middleware
// wrapping model calls. Inference is issued from the renderer straight to the
// provider's HTTPS endpoint, so a request never crosses into main and main has
// no point at which it could intercept one.
//
// Enforcement therefore lives in the renderer, in NIMClientWrapper.streamChat
// (src/renderer/lib/nim-client-wrapper.js), which runs the full pipeline —
// prompt guard, rate limit, cost estimate, budget check, spend recording — over
// the `promptGuard:*`, `rateLimit:*`, `cost:*` and `budget:*` handlers above.
// A previous revision of this file carried a `validateAIRequest()` helper
// documented as "the centralized enforcement point for all AI operations". It
// was never called by anything and could not have been, given the above; it has
// been removed rather than left to imply a control that was not running.
//
// The consequence is worth stating plainly: because the guard runs renderer-
// side, renderer code that reaches NIMClient without running it is unscreened.
// That is a defence-in-depth limit, not a remote attack surface — the renderer
// runs our own code under contextIsolation — but every AI call site must run
// the pipeline. Four do today: document-studio and portfolio through the
// wrapper, agents and cover-letter through an equivalent inline sequence.
// New call sites should prefer the wrapper over hand-rolling it again.

/**
 * Validate AI model output for prompt leakage
 * Parameters: { output: string }
 * Returns: { safe: boolean, sanitized: string, leakage: boolean }
 */
ipcMain.handle('promptGuard:validateOutput', async (_, { output }) => {
  try {
    return promptGuard.validateOutput(output);
  } catch (error) {
    console.error('[IPC] promptGuard:validateOutput error:', error);
    return {
      safe: false,
      sanitized: output,
      leakage: true,
    };
  }
});

/**
 * Harden a system prompt with protection instructions
 * Parameters: { systemPrompt: string }
 * Returns: { hardened: string }
 */
ipcMain.handle('promptGuard:hardenPrompt', async (_, { systemPrompt }) => {
  try {
    const hardened = promptGuard.hardenSystemPrompt(systemPrompt);
    return { success: true, hardened };
  } catch (error) {
    console.error('[IPC] promptGuard:hardenPrompt error:', error);
    return { success: false, hardened: systemPrompt, error: error.message };
  }
});

/**
 * Get user-friendly error message for violations
 * Parameters: { violations: Array }
 * Returns: { message: string }
 */
ipcMain.handle('promptGuard:getUserMessage', async (_, { violations }) => {
  try {
    const message = promptGuard.getUserMessage(violations);
    return { success: true, message };
  } catch (error) {
    console.error('[IPC] promptGuard:getUserMessage error:', error);
    return {
      success: true,
      message: 'Your request could not be processed.',
    };
  }
});

// ─── File Dialogs ───────────────────────────────────────────
ipcMain.handle('dialog:openCV', async (event) => {
  if (!sessionUserId(event)) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Upload Your CV',
    filters: [
      { name: 'CV Files', extensions: ['pdf', 'md', 'json', 'docx'] },
      { name: 'All Files', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();
  const buffer = await fs.promises.readFile(filePath);
  return {
    path: filePath,
    name: path.basename(filePath),
    ext,
    data: ext === '.pdf' ? buffer.toString('base64') : buffer.toString('utf-8'),
  };
});

/**
 * Save dialogs write the file in main, so a user-chosen destination path is
 * never exposed to — or forgeable by — the renderer. The default file name is
 * sanitized to plain [a-zA-Z0-9._-] characters before being offered.
 */
ipcMain.handle('dialog:saveTex', async (_, { name, content }) => {
  const safe = typeof name === 'string' ? name.replace(/[^a-zA-Z0-9._-]/g, '_') : 'cv-tailored.tex';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save LaTeX File',
    defaultPath: safe,
    filters: [{ name: 'LaTeX Files', extensions: ['tex'] }],
  });
  if (result.canceled) return null;
  if (typeof content !== 'string') throw new Error('Invalid content');
  await fs.promises.writeFile(result.filePath, content, 'utf-8');
  return result.filePath;
});

ipcMain.handle('dialog:savePDF', async (_, { name, pdfPath }) => {
  const safe = typeof name === 'string' ? name.replace(/[^a-zA-Z0-9._-]/g, '_') : 'cv-tailored.pdf';
  if (typeof pdfPath !== 'string' || !isPathAllowed(pdfPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save PDF',
    defaultPath: safe,
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
  });
  if (result.canceled) return null;
  const buffer = await fs.promises.readFile(pdfPath);
  await fs.promises.writeFile(result.filePath, buffer);
  return result.filePath;
});

// ─── File I/O (restricted to temp directory) ────────────────
ipcMain.handle('fs:writeFile', async (event, filePath, content, encoding) => {
  if (!sessionUserId(event)) throw new Error('Not authenticated');
  if (!isPathAllowed(filePath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  await fs.promises.writeFile(filePath, content, encoding || 'utf-8');
  return true;
});

ipcMain.handle('fs:readFile', async (event, filePath, encoding) => {
  if (!sessionUserId(event)) throw new Error('Not authenticated');
  if (!isPathAllowed(filePath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  return await fs.promises.readFile(filePath, encoding || 'utf-8');
});

ipcMain.handle('fs:mkdir', async (event, dirPath) => {
  if (!sessionUserId(event)) throw new Error('Not authenticated');
  if (!isPathAllowed(dirPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  await fs.promises.mkdir(dirPath, { recursive: true });
  return true;
});

// ─── LaTeX Compilation ─────────────────────────────────────
/**
 * Strip LaTeX primitives that can read/write files or escape to the shell.
 *
 * LaTeX is a Turing-complete macro language: \write18, \input, \include and
 * friends let a malicious document touch the filesystem. AI-generated LaTeX is
 * untrusted input, so these are neutralized before the document ever reaches
 * pdflatex. This is defence-in-depth alongside -no-shell-escape and the
 * network-less Docker compile below.
 */
function sanitizeLatex(tex) {
  if (typeof tex !== 'string') return '';
  return tex
    .replace(/\\write18\b[^\r\n]*/gi, '% [blocked] \\write18')
    .replace(/\\shellescape\b[^\r\n]*/gi, '% [blocked]')
    .replace(/\\input\b[^\r\n]*/gi, '% [blocked] \\input')
    .replace(/\\includeonly\b[^\r\n]*/gi, '% [blocked] \\includeonly')
    .replace(/\\include\b[^\r\n]*/gi, '% [blocked] \\include')
    .replace(/\\openout\b[^\r\n]*/gi, '% [blocked] \\openout')
    .replace(/\\newwrite\b[^\r\n]*/gi, '% [blocked] \\newwrite')
    .replace(/\\read\b[^\r\n]*/gi, '% [blocked] \\read');
}

ipcMain.handle('latex:compile', async (event, texPath) => {
  if (!sessionUserId(event)) throw new Error('Not authenticated');
  if (!isPathAllowed(texPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }

  // Security: texPath already validated by isPathAllowed() above.
  // Extract directory and basename for output paths (no traversal risk since
  // texPath is constrained to the allowed temp directory).
  // nosemgrep: path-join-resolve-traversal
  const dir = path.dirname(path.resolve(texPath));
  // Strip leading dots so the basename component can never be "." or "..",
  // and replace anything that is not a safe filename character.
  const basename = path.basename(texPath, '.tex')
    .replace(/^\.+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 128);

  // Security: compile a sanitized copy of the (possibly AI-generated) source
  // so file/shell escape macros never reach pdflatex, and the original file is
  // never mutated on disk.
  let texSource;
  try {
    texSource = await fs.promises.readFile(texPath, 'utf-8');
  } catch {
    return { success: false, error: 'Unable to read LaTeX source' };
  }

  // The ".sanitized.tex" suffix guarantees the joined component is never "." or
  // "..", and basename cannot contain separators, so the result stays inside
  // dir, which isPathAllowed() already confined to the temp directory.
  // nosemgrep: path-join-resolve-traversal
  const sanitizedTexPath = path.join(dir, `${basename}.sanitized.tex`);
  if (!isPathAllowed(sanitizedTexPath)) {
    return { success: false, error: 'Access denied: output path outside allowed directory' };
  }
  await fs.promises.writeFile(sanitizedTexPath, sanitizeLatex(texSource), 'utf-8');
  const sanitizedBasename = path.basename(sanitizedTexPath, '.tex');

  // First, check if pdflatex is available locally
  let localResult = await tryLocalCompile(sanitizedTexPath, dir, sanitizedBasename);
  if (localResult.success) return localResult;

  // Retry once with 1s delay if local pdflatex was found
  if (localResult.pdflatexFound) {
    await new Promise((r) => setTimeout(r, 1000));
    localResult = await tryLocalCompile(sanitizedTexPath, dir, sanitizedBasename);
    if (localResult.success) return localResult;
    // Return local compilation log directly if local pdflatex exists but failed
    return {
      success: false,
      error: `LaTeX Compilation Failed (Local pdflatex):\n${localResult.log || ''}`,
      log: localResult.log || '',
    };
  }

  // Fall back to Docker if pdflatex binary was NOT found at all
  return tryDockerCompile(sanitizedTexPath, dir, sanitizedBasename, localResult.log || '');
});

async function findPdflatex() {
  // Candidates: { bin, extraArgs } — extraArgs are prepended to the compile command
  const candidates = [
    { bin: 'pdflatex.exe', extraArgs: ['--miktex-enable-installer'], pathCheck: false },
    {
      bin: 'C:\\Program Files\\MiKTeX\\miktex\\bin\\x64\\pdflatex.exe',
      extraArgs: ['--miktex-enable-installer'],
      pathCheck: true,
    },
    {
      bin: 'C:\\Users\\asus\\AppData\\Local\\Programs\\MiKTeX\\miktex\\bin\\x64\\pdflatex.exe',
      extraArgs: ['--miktex-enable-installer'],
      pathCheck: true,
    },
    {
      bin: 'C:\\Program Files (x86)\\MiKTeX\\miktex\\bin\\pdflatex.exe',
      extraArgs: ['--miktex-enable-installer'],
      pathCheck: true,
    },
    // MiKTeX doesn't always create pdflatex.exe symlinks — fall back to miktex-pdftex.exe
    {
      bin: 'C:\\Users\\asus\\AppData\\Local\\Programs\\MiKTeX\\miktex\\bin\\x64\\miktex-pdftex.exe',
      extraArgs: ['--undump=pdflatex', '--miktex-enable-installer'],
      pathCheck: true,
    },
    {
      bin: 'miktex-pdftex.exe',
      extraArgs: ['--undump=pdflatex', '--miktex-enable-installer'],
      pathCheck: false,
    },
    { bin: 'pdflatex', extraArgs: [], pathCheck: false },
  ];

  for (const { bin, extraArgs, pathCheck } of candidates) {
    if (pathCheck && !fs.existsSync(bin)) continue;
    try {
      const check = spawn(bin, ['--version'], { timeout: 5000, stdio: 'pipe' });
      const found = await new Promise((resolve) => {
        check.on('close', (code) => resolve(code === 0));
        check.on('error', () => resolve(false));
      });
      if (found) {
        console.log(
          'Found pdflatex at:',
          bin,
          extraArgs.length ? `(with ${extraArgs.join(' ')})` : ''
        );
        return { bin, extraArgs };
      }
    } catch {
      // Continue to next candidate
    }
  }
  console.log('pdflatex not found');
  return null;
}

async function tryLocalCompile(texPath, dir, basename) {
  const result = await findPdflatex();

  if (!result) {
    return {
      success: false,
      pdflatexFound: false,
      log: 'pdflatex not found in PATH or common MiKTeX locations',
    };
  }

  const { bin, extraArgs } = result;
  return new Promise((resolve) => {
    const child = spawn(
      bin,
      [
        // Never auto-install packages over the network and never allow shell
        // escape: a crafted document must not be able to reach the OS.
        ...extraArgs.filter((a) => !/installer/i.test(a)),
        '-interaction=nonstopmode',
        '-halt-on-error',
        '-no-shell-escape',
        '--disable-installer',
        '-output-directory',
        dir,
        texPath,
      ],
      {
        cwd: dir,
        timeout: 30000,
      }
    );

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('close', (code) => {
      // nosemgrep: path-join-resolve-traversal
      const pdfPath = path.join(dir, `${basename}.pdf`);
      if (code === 0 && fs.existsSync(pdfPath)) {
        resolve({ success: true, pdflatexFound: true, pdfPath, log: stdout });
      } else {
        resolve({ success: false, pdflatexFound: true, log: stdout + stderr });
      }
    });

    child.on('error', () => {
      resolve({ success: false, pdflatexFound: true, log: '' });
    });
  });
}
async function tryDockerCompile(texPath, dir, basename, log) {
  const image = 'texlive/texlive:latest';

  // Check if Docker is available
  try {
    const check = spawn('docker', ['info'], { timeout: 10000 });
    await new Promise((resolve, reject) => {
      check.on('close', (code) => (code === 0 ? resolve() : reject()));
      check.on('error', reject);
    });
  } catch {
    return {
      success: false,
      error:
        'pdflatex not found and Docker is not running. Add MiKTeX to your PATH or start Docker.',
      log,
    };
  }

  // Check if image exists locally, pull if not
  const inspect = spawn('docker', ['image', 'inspect', image], { timeout: 10000 });
  const imageExists = await new Promise((resolve) => {
    inspect.on('close', (code) => resolve(code === 0));
    inspect.on('error', () => resolve(false));
  });

  if (!imageExists) {
    // Pull the image with a 10-minute timeout (image is ~3GB)
    const pull = spawn('docker', ['pull', image], { timeout: 600000 });
    const pullResult = await new Promise((resolve) => {
      let pullStderr = '';
      pull.stderr.on('data', (d) => {
        pullStderr += d.toString();
      });
      pull.on('close', (code) => {
        resolve({ success: code === 0, log: pullStderr });
      });
      pull.on('error', () => resolve({ success: false, log: '' }));
    });

    if (!pullResult.success) {
      return {
        success: false,
        error:
          'Failed to pull texlive Docker image (~3GB). Install MiKTeX instead: https://miktex.org/download',
        log: pullResult.log || log,
      };
    }
  }

  // Run the compilation
  return new Promise((resolve) => {
    const child = spawn(
      'docker',
      [
        'run',
        '--rm',
        '--network',
        'none', // no network: a malicious document cannot exfiltrate or fetch
        '-v',
        `${dir}:/data`,
        image,
        'pdflatex',
        '-interaction=nonstopmode',
        '-halt-on-error',
        '-no-shell-escape',
        '-output-directory=/data',
        `/data/${path.basename(texPath)}`,
      ],
      { timeout: 120000 }
    );

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('close', (code) => {
      // nosemgrep: path-join-resolve-traversal
      const pdfPath = path.join(dir, `${basename}.pdf`);
      if (code === 0 && fs.existsSync(pdfPath)) {
        resolve({ success: true, pdfPath, log: stdout, via: 'docker' });
      } else {
        resolve({ success: false, error: stderr || stdout || 'Compilation failed', log });
      }
    });

    child.on('error', () => {
      resolve({
        success: false,
        error: 'Docker compilation failed. Check Docker is running and has enough memory.',
        log,
      });
    });
  });
}

// ─── PDF Preview ───────────────────────────────────────────
ipcMain.handle('latex:getPdfBase64', async (event, pdfPath) => {
  if (!sessionUserId(event)) throw new Error('Not authenticated');
  if (!isPathAllowed(pdfPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  if (!fs.existsSync(pdfPath)) return null;
  const buffer = await fs.promises.readFile(pdfPath);
  return buffer.toString('base64');
});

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

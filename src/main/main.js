const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  safeStorage,
  Tray,
  Menu,
  Notification,
} = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const Store = require('electron-store');

const store = new Store({ name: 'kairos-secure' });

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
  // Reject null bytes
  if (filePath.includes('\0')) return false;

  const resolved = path.resolve(filePath);
  const tempDir = path.resolve(path.join(os.tmpdir(), 'kairos-ai'));

  // Must be inside temp directory (with path separator to prevent prefix attacks)
  return resolved.startsWith(tempDir + path.sep) || resolved === tempDir;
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
      plugins: true,
    },
    backgroundColor: '#0a0a0f',
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.setMenuBarVisibility(false);

  // Open DevTools automatically to debug
  mainWindow.webContents.openDevTools();

  // Auto-login default user immediately
  mainWindow.webContents.on('did-finish-load', () => {
    // Create session for default user automatically
    authService.setSession(mainWindow.id, 1, 'default');
  });

  createTray();
}

ipcMain.handle('notify:show', async (_, { title, body }) => {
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
            dialog.showErrorBox(
              'Migration Error',
              `Failed to migrate data: ${result.error}`
            );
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
 * Execute SELECT query (with session validation)
 * Returns: { success: boolean, rows: Array, error?: string }
 */
ipcMain.handle('db:query', async (event, sql, params = []) => {
  try {
    // Validate session
    const session = authService.getSession(event.sender.id);
    if (!session) {
      return { success: false, error: 'Not authenticated', rows: [] };
    }

    // Basic SQL injection prevention - only allow SELECT
    const trimmed = sql.trim().toUpperCase();
    if (!trimmed.startsWith('SELECT')) {
      return { success: false, error: 'Only SELECT queries allowed in db:query', rows: [] };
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
    const session = authService.getSession(event.sender.id);
    if (!session) {
      return { success: false, error: 'Not authenticated', changes: 0 };
    }

    // Validate SQL operation type
    const trimmed = sql.trim().toUpperCase();
    const allowed = ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'];
    const isAllowed = allowed.some(op => trimmed.startsWith(op));

    if (!isAllowed) {
      return { success: false, error: 'Only INSERT/UPDATE/DELETE/REPLACE allowed in db:run', changes: 0 };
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
ipcMain.handle('db:transaction', async (_, operations) => {
  try {
    if (!Array.isArray(operations)) {
      return { success: false, error: 'Operations must be an array', results: [] };
    }
    
    // Validate each operation
    for (const op of operations) {
      if (!op.sql || !op.type) {
        return { success: false, error: 'Each operation must have sql and type', results: [] };
      }
    }
    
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
ipcMain.handle('db:backup', async (_, destPath) => {
  try {
    // Validate destination path
    const destDir = path.dirname(destPath);
    if (!fs.existsSync(destDir)) {
      await fs.promises.mkdir(destDir, { recursive: true });
    }
    
    return db.backup(destPath);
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
ipcMain.handle('auth:createUser', async (_, { username, password }) => {
  try {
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
    const user = await authService.validateUser(username, password);
    
    if (user) {
      authService.setSession(event.sender.id, user.id, user.username);
      return { 
        success: true, 
        user: { id: user.id, username: user.username } 
      };
    }
    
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
 * Returns: { id: number, username: string } | null
 */
ipcMain.handle('auth:getCurrentUser', async (event) => {
  try {
    const session = authService.getSession(event.sender.id);
    return session || null;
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
ipcMain.handle('auth:deleteUser', async (_, userId) => {
  try {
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

    // Verify old password if user has one
    const user = await authService.validateUser(session.username, oldPassword);
    if (!user && oldPassword) {
      return { success: false, error: 'Current password is incorrect' };
    }

    return await authService.updatePassword(session.id, newPassword);
  } catch (error) {
    console.error('[IPC] auth:updatePassword error:', error);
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
ipcMain.handle('backup:create', async () => {
  try {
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
ipcMain.handle('backup:list', async () => {
  try {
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
ipcMain.handle('backup:restore', async (_, backupPath) => {
  try {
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
ipcMain.handle('backup:delete', async (_, backupPath) => {
  try {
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
ipcMain.handle('backup:export', async (_, { destPath, compress }) => {
  try {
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
ipcMain.handle('backup:import', async (_, sourcePath) => {
  try {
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
ipcMain.handle('backup:getConfig', async () => {
  try {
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
ipcMain.handle('backup:setConfig', async (_, config) => {
  try {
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
ipcMain.handle('error:report', async (_, errorData) => {
  try {
    return await errorHandler.handleRendererError(errorData);
  } catch (error) {
    console.error('[IPC] error:report error:', error);
    return { success: false, error: error.message };
  }
});

/**
 * Get recent errors
 * Returns: Array of error objects
 */
ipcMain.handle('error:getRecent', async (_, limit = 50, unresolvedOnly = false) => {
  try {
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
ipcMain.handle('error:markResolved', async (_, errorId) => {
  try {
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
ipcMain.handle('error:getStats', async () => {
  try {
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
ipcMain.handle('autosave:saveState', async (_, state) => {
  try {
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
ipcMain.handle('autosave:checkCrash', async (_, userId) => {
  try {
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
ipcMain.handle('autosave:markRecovered', async (_, recoveryId) => {
  try {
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
ipcMain.handle('autosave:discardRecovery', async (_, recoveryId) => {
  try {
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
ipcMain.handle('autosave:start', async (_, userId) => {
  try {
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
ipcMain.handle('autosave:stop', async () => {
  try {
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
ipcMain.handle('autosave:getStatus', async () => {
  try {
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
ipcMain.handle('rateLimit:check', async (_, userId, operation) => {
  try {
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
ipcMain.handle('rateLimit:record', async (_, userId, operation) => {
  try {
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
ipcMain.handle('rateLimit:getStats', async (_, userId) => {
  try {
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
ipcMain.handle('rateLimit:reset', async (_, userId) => {
  try {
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
ipcMain.handle('cost:record', async (_, userId, operation, estimate, actual) => {
  try {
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
ipcMain.handle('cost:getStats', async (_, userId) => {
  try {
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
ipcMain.handle('budget:check', async (_, userId, estimatedCost) => {
  try {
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
ipcMain.handle('budget:getLimits', async (_, userId) => {
  try {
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
ipcMain.handle('budget:updateLimits', async (_, userId, limits) => {
  try {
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
ipcMain.handle('budget:getSummary', async (_, userId) => {
  try {
    return await budgetManager.getSummary(userId);
  } catch (error) {
    console.error('[IPC] budget:getSummary error:', error);
    return { limits: {}, spending: {}, remaining: {}, percentUsed: {}, alerts: [], status: 'unknown' };
  }
});

/**
 * Get unacknowledged budget alerts
 * Returns: Array of alert objects
 */
ipcMain.handle('budget:getAlerts', async (_, userId) => {
  try {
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
ipcMain.handle('budget:acknowledgeAlert', async (_, alertId) => {
  try {
    return await budgetManager.acknowledgeAlert(alertId);
  } catch (error) {
    console.error('[IPC] budget:acknowledgeAlert error:', error);
    return { success: false, error: error.message };
  }
});

// ─── Prompt Guard (Security) ─────────────────────────────────────────────────

/**
 * Validate user input for prompt injection attacks
 * Parameters: { input: string, context?: { userId, operation } }
 * Returns: { safe: boolean, violations: [], sanitized: string, severity: string, blocked: boolean }
 */
ipcMain.handle('promptGuard:validate', async (_, { input, context }) => {
  try {
    return promptGuard.validate(input, context || {});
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
ipcMain.handle('dialog:openCV', async () => {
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

ipcMain.handle('dialog:saveTex', async (_, defaultName) => {
  const safe =
    typeof defaultName === 'string'
      ? defaultName.replace(/[^a-zA-Z0-9._-]/g, '_')
      : 'cv-tailored.tex';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save LaTeX File',
    defaultPath: safe,
    filters: [{ name: 'LaTeX Files', extensions: ['tex'] }],
  });
  if (result.canceled) return null;
  return result.filePath;
});

ipcMain.handle('dialog:savePDF', async (_, defaultName) => {
  const safe =
    typeof defaultName === 'string'
      ? defaultName.replace(/[^a-zA-Z0-9._-]/g, '_')
      : 'cv-tailored.pdf';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save PDF',
    defaultPath: safe,
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
  });
  if (result.canceled) return null;
  return result.filePath;
});

// ─── File I/O (restricted to temp directory) ────────────────
ipcMain.handle('fs:writeFile', async (_, filePath, content, encoding) => {
  if (!isPathAllowed(filePath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  await fs.promises.writeFile(filePath, content, encoding || 'utf-8');
  return true;
});

ipcMain.handle('fs:readFile', async (_, filePath, encoding) => {
  if (!isPathAllowed(filePath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  return await fs.promises.readFile(filePath, encoding || 'utf-8');
});

ipcMain.handle('fs:mkdir', async (_, dirPath) => {
  if (!isPathAllowed(dirPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  await fs.promises.mkdir(dirPath, { recursive: true });
  return true;
});

// ─── LaTeX Compilation ─────────────────────────────────────
ipcMain.handle('latex:compile', async (_, texPath) => {
  if (!isPathAllowed(texPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }

  const dir = path.dirname(texPath);
  const basename = path.basename(texPath, '.tex');

  // First, check if pdflatex is available locally
  let localResult = await tryLocalCompile(texPath, dir, basename);
  if (localResult.success) return localResult;

  // Retry once with 1s delay if local pdflatex was found
  if (localResult.pdflatexFound) {
    await new Promise((r) => setTimeout(r, 1000));
    localResult = await tryLocalCompile(texPath, dir, basename);
    if (localResult.success) return localResult;
    // Return local compilation log directly if local pdflatex exists but failed
    return {
      success: false,
      error: `LaTeX Compilation Failed (Local pdflatex):\n${localResult.log || ''}`,
      log: localResult.log || '',
    };
  }

  // Fall back to Docker if pdflatex binary was NOT found at all
  return tryDockerCompile(texPath, dir, basename, localResult.log || '');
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
      [...extraArgs, '-interaction=nonstopmode', '-output-directory', dir, texPath],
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
        '-v',
        `${dir}:/data`,
        image,
        'pdflatex',
        '-interaction=nonstopmode',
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
ipcMain.handle('latex:getPdfBase64', async (_, pdfPath) => {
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

// ─── Secure API Key Storage ─────────────────────────────────
ipcMain.handle('secure:getApiKey', () => {
  const encrypted = store.get('apiKey');
  if (!encrypted) return '';
  try {
    const buf = Buffer.from(encrypted, 'base64');
    return safeStorage.decryptString(buf);
  } catch {
    return '';
  }
});

ipcMain.handle('secure:setApiKey', (_, key) => {
  if (!key || typeof key !== 'string') {
    store.delete('apiKey');
    return true;
  }
  const encrypted = safeStorage.encryptString(key);
  store.set('apiKey', encrypted.toString('base64'));
  return true;
});

ipcMain.handle('secure:clearApiKey', () => {
  store.delete('apiKey');
  return true;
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

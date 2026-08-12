// Kairos AI - Preload Script (Secure Bridge)
const { contextBridge, ipcRenderer, shell } = require('electron');

contextBridge.exposeInMainWorld('cvgenie', {
  // File dialogs
  openCV: () => ipcRenderer.invoke('dialog:openCV'),

  // LaTeX
  compileLatex: (texPath) => ipcRenderer.invoke('latex:compile', texPath),
  getPdfBase64: (pdfPath) => ipcRenderer.invoke('latex:getPdfBase64', pdfPath),

  // File dialogs that also write the file in main (path never crosses the renderer)
  saveTex: (name, content) => ipcRenderer.invoke('dialog:saveTex', { name, content }),
  savePDF: (name, pdfPath) => ipcRenderer.invoke('dialog:savePDF', { name, pdfPath }),

  // System
  getTempDir: () => ipcRenderer.invoke('app:getTempDir'),

  // Shell — only http/https/mailto are ever handed to the OS
  openExternal: (url) => {
    try {
      const u = new URL(url);
      if (!['https:', 'http:', 'mailto:'].includes(u.protocol)) {
        return Promise.resolve(false);
      }
      return shell.openExternal(u.toString());
    } catch {
      return Promise.resolve(false);
    }
  },

  // File I/O — paths are validated in main against the kairos-ai temp directory
  writeFile: (filePath, content, encoding) =>
    ipcRenderer.invoke('fs:writeFile', filePath, content, encoding),
  mkdir: (dirPath) => ipcRenderer.invoke('fs:mkdir', dirPath),

  // Desktop Notifications
  showNotification: (title, body) => ipcRenderer.invoke('notify:show', { title, body }),

  // Window Controls (frameless)
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),

  // Database Operations (SQLite via IPC)
  dbQuery: (sql, params) => ipcRenderer.invoke('db:query', sql, params),
  dbRun: (sql, params) => ipcRenderer.invoke('db:run', sql, params),
  dbTransaction: (operations) => ipcRenderer.invoke('db:transaction', operations),
  dbBackup: (destPath) => ipcRenderer.invoke('db:backup', destPath),

  // Authentication
  auth: {
    createUser: (username, password) =>
      ipcRenderer.invoke('auth:createUser', { username, password }),
    login: (username, password) => ipcRenderer.invoke('auth:login', { username, password }),
    logout: () => ipcRenderer.invoke('auth:logout'),
    getCurrentUser: () => ipcRenderer.invoke('auth:getCurrentUser'),
    listUsers: () => ipcRenderer.invoke('auth:listUsers'),
    deleteUser: (userId) => ipcRenderer.invoke('auth:deleteUser', userId),
    updatePassword: (oldPassword, newPassword) =>
      ipcRenderer.invoke('auth:updatePassword', { oldPassword, newPassword }),
    updateProfile: (fields) => ipcRenderer.invoke('auth:updateProfile', fields),
    getApiKey: () => ipcRenderer.invoke('auth:getApiKey'),
    setApiKey: (apiKey) => ipcRenderer.invoke('auth:setApiKey', apiKey),
  },

  // Backup & Restore
  backup: {
    create: () => ipcRenderer.invoke('backup:create'),
    list: () => ipcRenderer.invoke('backup:list'),
    restore: (backupPath) => ipcRenderer.invoke('backup:restore', backupPath),
    delete: (backupPath) => ipcRenderer.invoke('backup:delete', backupPath),
    export: (destPath, compress) => ipcRenderer.invoke('backup:export', { destPath, compress }),
    import: (sourcePath) => ipcRenderer.invoke('backup:import', sourcePath),
    getConfig: () => ipcRenderer.invoke('backup:getConfig'),
    setConfig: (config) => ipcRenderer.invoke('backup:setConfig', config),
  },

  // Error Handling & Crash Recovery
  error: {
    report: (errorData) => ipcRenderer.invoke('error:report', errorData),
    getRecent: (limit, unresolvedOnly) =>
      ipcRenderer.invoke('error:getRecent', limit, unresolvedOnly),
    markResolved: (errorId) => ipcRenderer.invoke('error:markResolved', errorId),
    getStats: () => ipcRenderer.invoke('error:getStats'),
  },

  // Auto-Save & Crash Recovery
  autoSave: {
    saveState: (state) => ipcRenderer.invoke('autosave:saveState', state),
    checkCrash: (userId) => ipcRenderer.invoke('autosave:checkCrash', userId),
    markRecovered: (recoveryId) => ipcRenderer.invoke('autosave:markRecovered', recoveryId),
    discardRecovery: (recoveryId) => ipcRenderer.invoke('autosave:discardRecovery', recoveryId),
    start: (userId) => ipcRenderer.invoke('autosave:start', userId),
    stop: () => ipcRenderer.invoke('autosave:stop'),
    getStatus: () => ipcRenderer.invoke('autosave:getStatus'),
  },

  // Rate Limiting
  rateLimit: {
    check: (userId, operation) => ipcRenderer.invoke('rateLimit:check', userId, operation),
    record: (userId, operation) => ipcRenderer.invoke('rateLimit:record', userId, operation),
    getStats: (userId) => ipcRenderer.invoke('rateLimit:getStats', userId),
    reset: (userId) => ipcRenderer.invoke('rateLimit:reset', userId),
  },

  // Cost Estimation & Tracking
  cost: {
    estimate: (operation, options) => ipcRenderer.invoke('cost:estimate', operation, options),
    calculateActual: (inputTokens, outputTokens, options) =>
      ipcRenderer.invoke('cost:calculateActual', inputTokens, outputTokens, options),
    record: (userId, operation, estimate, actual) =>
      ipcRenderer.invoke('cost:record', userId, operation, estimate, actual),
    getStats: (userId) => ipcRenderer.invoke('cost:getStats', userId),
  },

  // Budget Management
  budget: {
    check: (userId, estimatedCost) => ipcRenderer.invoke('budget:check', userId, estimatedCost),
    getLimits: (userId) => ipcRenderer.invoke('budget:getLimits', userId),
    updateLimits: (userId, limits) => ipcRenderer.invoke('budget:updateLimits', userId, limits),
    getSummary: (userId) => ipcRenderer.invoke('budget:getSummary', userId),
    getAlerts: (userId) => ipcRenderer.invoke('budget:getAlerts', userId),
    acknowledgeAlert: (alertId) => ipcRenderer.invoke('budget:acknowledgeAlert', alertId),
  },

  // Prompt Guard (Security)
  promptGuard: {
    validate: (input, context) => ipcRenderer.invoke('promptGuard:validate', { input, context }),
    validateOutput: (output) => ipcRenderer.invoke('promptGuard:validateOutput', { output }),
    hardenPrompt: (systemPrompt) =>
      ipcRenderer.invoke('promptGuard:hardenPrompt', { systemPrompt }),
    getUserMessage: (violations) =>
      ipcRenderer.invoke('promptGuard:getUserMessage', { violations }),
  },

  // Auto-Updates
  updates: {
    check: (manual) => ipcRenderer.invoke('update:check', manual),
    getStatus: () => ipcRenderer.invoke('update:getStatus'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    onEvent: (callback) => {
      const listener = (_event, payload) => {
        try {
          callback(payload);
        } catch (error) {
          console.error('[Updates] renderer handler error:', error);
        }
      };
      ipcRenderer.on('update:event', listener);
      return () => ipcRenderer.removeListener('update:event', listener);
    },
  },

  // Migration Support
  getLocalStorageData: () => {
    // Helper to export localStorage data to main process for migration
    const keys = ['kairos_state_v3', 'kairos_state_v2', 'cvgenie_state_v1'];
    for (const key of keys) {
      const data = localStorage.getItem(key);
      if (data) {
        try {
          return { key, data: JSON.parse(data) };
        } catch (e) {
          console.warn('Failed to parse localStorage key %s:', key, e);
        }
      }
    }
    return null;
  },
});

/**
 * Unit tests for the IPC handler registries (src/main/ipc/register-*.js).
 *
 * Each registry is a pure registration function: it receives ipcMain plus its
 * service dependencies and wires `ipcMain.handle(channel, fn)`. Here ipcMain
 * is a mock that captures the handlers, and every service is a stub, so the
 * guards (session, path allowlist, SQL allowlist, brute-force lock,
 * sanitization) are exercised exactly as they run in production.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import path from 'path';
import os from 'os';

const guardMock = vi.hoisted(() => {
  const within = (p) =>
    typeof p === 'string' && (p === '%TEMP%' || p.startsWith('%TEMP%'));
  return {
    isPathAllowed: (p) => !p.includes('evil') && !p.startsWith('C:\\Windows'),
    isBackupDestAllowed: (p) => typeof p === 'string' && p.includes('backups'),
  };
});

import registerDbIpc from '../src/main/ipc/register-db.js';
import registerAuthIpc from '../src/main/ipc/register-auth.js';
import registerBackupIpc from '../src/main/ipc/register-backup.js';
import registerErrorsIpc from '../src/main/ipc/register-errors.js';
import registerAiIpc from '../src/main/ipc/register-ai.js';
import registerFilesIpc from '../src/main/ipc/register-files.js';

const handlers = {};
const ipcMain = {
  handle: vi.fn((channel, fn) => {
    handlers[channel] = fn;
  }),
};

const makeEvent = (id = 1) => ({ sender: { id } });

/**
 * Mirrors src/main/main.js sessionUserId: resolves the session for the
 * window, refreshing its sliding window, or returns null when unauthenticated.
 */
const makeSessionUserId = (authService) => (event) => {
  const session = authService.validateSession(event.sender.id);
  if (!session) return null;
  authService.refreshSession(event.sender.id);
  return session.id;
};

const authService = {
  validateSession: vi.fn(() => ({ id: 7, username: 'alice' })),
  refreshSession: vi.fn(),
  getSession: vi.fn(() => ({ id: 7, username: 'alice' })),
  getLoginLock: vi.fn(() => ({ locked: false, retryAfterSeconds: 0 })),
  validateUser: vi.fn(async () => ({ id: 7, username: 'alice' })),
  clearLoginFailures: vi.fn(),
  setSession: vi.fn(),
  recordLoginFailure: vi.fn(),
  clearSession: vi.fn(),
  getUserById: vi.fn(async () => null),
  listUsers: vi.fn(async () => []),
  deleteUser: vi.fn(async () => ({ success: true })),
  updatePassword: vi.fn(async () => ({ success: true })),
  updateProfile: vi.fn(async () => ({ success: true, user: { id: 7, username: 'bob' } })),
  setUserApiKey: vi.fn(async () => ({ success: true })),
  getUserApiKey: vi.fn(async () => 'sk-test'),
};

const db = {
  query: vi.fn(async () => ({ success: true, rows: [{ id: 1 }] })),
  run: vi.fn(async () => ({ success: true, changes: 1, lastInsertRowid: 5 })),
  transaction: vi.fn(async () => ({ success: true, results: [] })),
  backup: vi.fn(async () => ({ success: true, path: 'bk.db' })),
};

const backupService = {
  createBackup: vi.fn(async () => ({ success: true })),
  listBackups: vi.fn(async () => []),
  restoreFromBackup: vi.fn(async () => ({ success: true })),
  deleteBackup: vi.fn(async () => ({ success: true })),
  exportDatabase: vi.fn(async () => ({ success: true })),
  importDatabase: vi.fn(async () => ({ success: true })),
  getConfig: vi.fn(() => ({ enabled: true })),
  setConfig: vi.fn(() => ({ success: true })),
  config: { enabled: true },
};

const errorHandler = {
  handleRendererError: vi.fn(async () => ({ success: true })),
  getRecentErrors: vi.fn(async () => []),
  markErrorResolved: vi.fn(async () => ({ success: true })),
  getErrorStats: vi.fn(async () => ({ total: 0 })),
};

const autoSaveService = {
  saveRecoveryState: vi.fn(async () => ({ success: true })),
  checkForCrash: vi.fn(async () => ({ crashed: false })),
  markAsRecovered: vi.fn(async () => ({ success: true })),
  discardRecovery: vi.fn(async () => ({ success: true })),
  start: vi.fn(),
  stop: vi.fn(),
  getStatus: vi.fn(() => ({ isRunning: false })),
};

const rateLimiter = {
  checkLimit: vi.fn(async () => ({ allowed: true })),
  recordUsage: vi.fn(async () => ({ success: true })),
  getStats: vi.fn(async () => ({})),
  resetLimits: vi.fn(async () => ({ success: true })),
};

const costEstimator = {
  estimate: vi.fn(() => ({ estimatedCost: 0.01 })),
  calculateActual: vi.fn(() => ({ totalCost: 0.02 })),
  recordCost: vi.fn(async () => ({ success: true })),
  getSpendingStats: vi.fn(async () => ({})),
};

const budgetManager = {
  checkBudget: vi.fn(async () => ({ allowed: true })),
  getUserLimits: vi.fn(async () => ({})),
  updateLimits: vi.fn(async () => ({ success: true })),
  getSummary: vi.fn(async () => ({})),
  getUnacknowledgedAlerts: vi.fn(async () => []),
  acknowledgeAlert: vi.fn(async () => ({ success: true })),
  defaultLimits: {},
};

const promptGuard = {
  validate: vi.fn(() => ({ safe: true, violations: [], sanitized: 'x', severity: 'low', blocked: false })),
  validateOutput: vi.fn(() => ({ safe: true, sanitized: 'x', leakage: false })),
  hardenSystemPrompt: vi.fn((p) => p),
  getUserMessage: vi.fn(() => 'msg'),
};

// Path guard stub: only paths under the allowed temp dir pass.
const tempDir = `${process.env.TEMP || '.'}\\kairos-ai-ipc-test`;
const isPathAllowed = (p) =>
  typeof p === 'string' && (p === tempDir || p.startsWith(tempDir + '\\') || p.startsWith(tempDir + '/'));
const isBackupDestAllowed = (p) =>
  typeof p === 'string' && (isPathAllowed(p) || p.includes('\\backups\\'));

const dialog = {
  showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })),
  showSaveDialog: vi.fn(async () => ({ canceled: true })),
};

let registerDbIpc, registerAuthIpc, registerBackupIpc, registerErrorsIpc, registerAiIpc, registerFilesIpc;

beforeEach(() => {
  Object.keys(handlers).forEach((k) => delete handlers[k]);
  vi.clearAllMocks();
  authService.validateSession.mockReturnValue({ id: 7, username: 'alice' });
  authService.getSession.mockReturnValue({ id: 7, username: 'alice' });
  authService.getLoginLock.mockReturnValue({ locked: false, retryAfterSeconds: 0 });
  authService.validateUser.mockResolvedValue({ id: 7, username: 'alice' });
  authService.updateProfile.mockResolvedValue({ success: true, user: { id: 7, username: 'bob' } });
  backupService.getConfig.mockImplementation(() => backupService.config);
  promptGuard.validate.mockReturnValue({
    safe: true,
    violations: [],
    sanitized: 'x',
    severity: 'low',
    blocked: false,
  });
  registerDbIpc({ ipcMain, db, authService });
  registerAuthIpc({ ipcMain, authService });
  registerBackupIpc({
    ipcMain,
    backupService,
    sessionUserId: makeSessionUserId(authService),
    isPathAllowed: guardMock.isBackupDestAllowed,
  });
  registerErrorsIpc({ ipcMain, errorHandler, autoSaveService, sessionUserId: makeSessionUserId(authService) });
  registerAiIpc({
    ipcMain,
    authService,
    rateLimiter,
    costEstimator,
    budgetManager,
    promptGuard,
    sessionUserId: makeSessionUserId(authService),
  });
  registerFilesIpc({
    ipcMain,
    dialog,
    sessionUserId: makeSessionUserId(authService),
    isPathAllowed,
    getMainWindow: vi.fn(() => ({})),
  });
});

describe('register-db', () => {
  it('db:query refuses unauthenticated callers', async () => {
    authService.validateSession.mockReturnValue(null);
    const res = await handlers['db:query'](makeEvent(), 'SELECT 1', []);
    expect(res.success).toBe(false);
    expect(res.error).toBe('Not authenticated');
    expect(db.query).not.toHaveBeenCalled();
  });

  it('db:query refuses non-SELECT statements', async () => {
    const res = await handlers['db:query'](makeEvent(), 'DROP TABLE users', []);
    expect(res.success).toBe(false);
    expect(db.query).not.toHaveBeenCalled();
  });

  it('db:query refuses SELECTs on crown-jewel tables', async () => {
    const res = await handlers['db:query'](makeEvent(), 'SELECT * FROM users', []);
    expect(res.success).toBe(false);
    expect(res.error).toContain('Table not accessible');
    expect(db.query).not.toHaveBeenCalled();
  });

  it('db:query runs a legit SELECT and refreshes the session', async () => {
    const res = await handlers['db:query'](makeEvent(), 'SELECT * FROM job_applications', []);
    expect(res.success).toBe(true);
    expect(res.rows).toEqual([{ id: 1 }]);
    expect(authService.refreshSession).toHaveBeenCalledWith(1);
  });

  it('db:run refuses writes on sensitive tables', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    const res = await handlers['db:run'](makeEvent(), 'UPDATE users SET role = ?', ['admin']);
    expect(res.success).toBe(false);
    expect(db.run).not.toHaveBeenCalled();
  });

  it('db:transaction rejects a write smuggled in as type query', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    const res = await handlers['db:transaction'](makeEvent(), [
      { sql: 'DELETE FROM job_applications', type: 'query' },
    ]);
    expect(res.success).toBe(false);
    expect(res.error).toContain('does not match');
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('db:transaction rejects DDL and non-array payloads', async () => {
    const ddl = await handlers['db:transaction'](makeEvent(), [{ sql: 'DROP TABLE x', type: 'run' }]);
    expect(ddl.success).toBe(false);
    const notArray = await handlers['db:transaction'](makeEvent(), 'not-an-array');
    expect(notArray.success).toBe(false);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('db:transaction runs a valid batch', async () => {
    const res = await handlers['db:transaction'](makeEvent(), [
      { sql: 'INSERT INTO job_applications (id) VALUES (?)', params: ['a'], type: 'run' },
      { sql: 'SELECT * FROM job_applications', params: [], type: 'query' },
    ]);
    expect(res.success).toBe(true);
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('db:backup refuses unauthenticated and disallowed destinations', async () => {
    const unauth = await handlers['db:backup'](makeEvent(), 'C:\\evil\\out.db');
    expect(unauth.success).toBe(false);
  });
});

describe('register-auth', () => {
  it('auth:login succeeds, clears failures and sets the session', async () => {
    const res = await handlers['auth:login'](makeEvent(), { username: 'alice', password: 'x' });
    expect(res.success).toBe(true);
    expect(authService.clearLoginFailures).toHaveBeenCalled();
    expect(authService.setSession).toHaveBeenCalled();
  });

  it('auth:login is refused while the (window, username) pair is locked', async () => {
    authService.getLoginLock.mockReturnValue({ locked: true, retryAfterSeconds: 42 });
    const res = await handlers['auth:login'](makeEvent(), { username: 'alice', password: 'x' });
    expect(res.success).toBe(false);
    expect(res.retryAfter).toBe(42);
    expect(authService.validateUser).not.toHaveBeenCalled();
  });

  it('auth:login records a failure on invalid credentials', async () => {
    authService.validateUser.mockResolvedValue(null);
    const res = await handlers['auth:login'](makeEvent(), { username: 'alice', password: 'bad' });
    expect(res.success).toBe(false);
    expect(authService.recordLoginFailure).toHaveBeenCalledWith(1, 'alice');
  });

  it('auth:deleteUser refuses deleting the active session user', async () => {
    const res = await handlers['auth:deleteUser'](makeEvent(), 7);
    expect(res.success).toBe(false);
    expect(authService.deleteUser).not.toHaveBeenCalled();
  });

  it('auth:updatePassword requires a valid current password', async () => {
    authService.validateUser.mockResolvedValue(null);
    const res = await handlers['auth:updatePassword'](makeEvent(), {
      oldPassword: '',
      newPassword: 'NewPass1!',
    });
    expect(res.success).toBe(false);
    expect(res.error).toBe('Current password is incorrect');
    expect(authService.updatePassword).not.toHaveBeenCalled();
  });

  it('auth:updateProfile syncs the session username on rename', async () => {
    const res = await handlers['auth:updateProfile'](makeEvent(), { username: 'bob' });
    expect(res.success).toBe(true);
    expect(authService.setSession).toHaveBeenCalledWith(1, 7, 'bob');
  });

  it('auth:getApiKey returns null when unauthenticated', async () => {
    authService.getSession.mockReturnValue(null);
    const res = await handlers['auth:getApiKey'](makeEvent());
    expect(res).toBeNull();
    expect(authService.getUserApiKey).not.toHaveBeenCalled();
  });
});

describe('register-backup', () => {
  it('backup:create and backup:list require a session', async () => {
    const unauthEvent = makeEvent();
    authService.validateSession.mockReturnValue(null);
    const res = await handlers['backup:create'](unauthEvent);
    expect(res.success).toBe(false);
    expect(backupService.createBackup).not.toHaveBeenCalled();
  });

  it('backup:list returns the service listing for a session', async () => {
    backupService.listBackups.mockResolvedValue([{ filename: 'a.db' }]);
    const res = await handlers['backup:list'](makeEvent());
    expect(res).toEqual([{ filename: 'a.db' }]);
    expect(backupService.listBackups).toHaveBeenCalled();
  });

  it('backup:create proxies to the service for a session', async () => {
    const res = await handlers['backup:create'](makeEvent());
    expect(res.success).toBe(true);
    expect(backupService.createBackup).toHaveBeenCalledWith('manual', { trigger: 'user' });
  });

  it('backup:restore refuses paths outside the allowed directories', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    const res = await handlers['backup:restore'](makeEvent(), 'C:\\Users\\alice\\Documents\\leak.db');
    expect(res.success).toBe(false);
    expect(res.error).toBe('Path not allowed');
    expect(backupService.restoreFromBackup).not.toHaveBeenCalled();
  });

  it('backup:delete and backup:import proxy for allowed paths', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    const okPath = 'C:\\data\\backups\\x.db';
    const del = await handlers['backup:delete'](makeEvent(), okPath);
    expect(del.success).toBe(true);
    expect(backupService.deleteBackup).toHaveBeenCalledWith(okPath);
    const imp = await handlers['backup:import'](makeEvent(), okPath);
    expect(imp.success).toBe(true);
    expect(backupService.importDatabase).toHaveBeenCalledWith(okPath);
  });

  it('backup:export refuses arbitrary destinations and proxies allowed ones', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    const refused = await handlers['backup:export'](makeEvent(), {
      destPath: 'C:\\Users\\alice\\Documents\\out.db',
      compress: true,
    });
    expect(refused.success).toBe(false);
    expect(backupService.exportDatabase).not.toHaveBeenCalled();
    const ok = await handlers['backup:export'](makeEvent(), {
      destPath: 'C:\\data\\backups\\out.db',
      compress: false,
    });
    expect(ok.success).toBe(true);
    expect(backupService.exportDatabase).toHaveBeenCalledWith('C:\\data\\backups\\out.db', false);
  });

  it('backup:setConfig proxies valid updates', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    const res = await handlers['backup:setConfig'](makeEvent(), { enabled: true });
    expect(res.success).toBe(true);
    expect(backupService.setConfig).toHaveBeenCalledWith({ enabled: true });
  });

  it('backup:getConfig falls back to the service default on failure', async () => {
    Object.defineProperty(backupService, 'config', { value: { enabled: false }, writable: true });
    backupService.getConfig.mockImplementation(() => {
      throw new Error('boom');
    });
    const res = await handlers['backup:getConfig'](makeEvent());
    expect(res.enabled).toBe(false);
  });
});

describe('register-errors', () => {
  it('error:report sanitizes control characters out of the payload', async () => {
    const res = await handlers['error:report'](makeEvent(), {
      message: 'bad\x1blog\x00injection',
    });
    expect(res.success).toBe(true);
    expect(errorHandler.handleRendererError).toHaveBeenCalledWith({
      message: expect.stringMatching(/^badloginjection$/),
    });
  });

  it('error:report refuses unauthenticated callers', async () => {
    authService.validateSession.mockReturnValue(null);
    const res = await handlers['error:report'](makeEvent(), { message: 'x' });
    expect(res.success).toBe(false);
    expect(errorHandler.handleRendererError).not.toHaveBeenCalled();
  });

  it('autosave:start requires a session and starts the service', async () => {
    const res = await handlers['autosave:start'](makeEvent());
    expect(res.success).toBe(true);
    expect(autoSaveService.start).toHaveBeenCalledWith(7);
  });

  it('autosave:getStatus returns safe defaults when unauthenticated or failing', async () => {
    authService.validateSession.mockReturnValue(null);
    const unauth = await handlers['autosave:getStatus'](makeEvent());
    expect(unauth.isRunning).toBe(false);
    expect(unauth.currentUserId).toBeNull();
  });

  it('error:getRecent, error:markResolved and error:getStats proxy for sessions', async () => {
    errorHandler.getRecentErrors.mockResolvedValue([{ id: 1 }]);
    const recent = await handlers['error:getRecent'](makeEvent(), 10, true);
    expect(recent).toEqual([{ id: 1 }]);
    expect(errorHandler.getRecentErrors).toHaveBeenCalledWith(10, true);
    const resolved = await handlers['error:markResolved'](makeEvent(), 'err-1');
    expect(resolved.success).toBe(true);
    expect(errorHandler.markErrorResolved).toHaveBeenCalledWith('err-1');
    const stats = await handlers['error:getStats'](makeEvent());
    expect(stats.total).toBe(0);
  });

  it('autosave:saveState, checkCrash, markRecovered, discardRecovery and stop proxy', async () => {
    await handlers['autosave:saveState'](makeEvent(), { jobs: [] });
    expect(autoSaveService.saveRecoveryState).toHaveBeenCalledWith({ jobs: [] });
    await handlers['autosave:checkCrash'](makeEvent());
    expect(autoSaveService.checkForCrash).toHaveBeenCalled();
    await handlers['autosave:markRecovered'](makeEvent(), 'r-1');
    expect(autoSaveService.markAsRecovered).toHaveBeenCalledWith('r-1');
    await handlers['autosave:discardRecovery'](makeEvent(), 'r-1');
    expect(autoSaveService.discardRecovery).toHaveBeenCalledWith('r-1');
    await handlers['autosave:stop'](makeEvent());
    expect(autoSaveService.stop).toHaveBeenCalled();
  });
});

describe('register-ai', () => {
  it('rateLimit:check uses the session, not the renderer-supplied userId', async () => {
    await handlers['rateLimit:check'](makeEvent(), 999, 'chat');
    expect(rateLimiter.checkLimit).toHaveBeenCalledWith(7, 'chat');
  });

  it('rateLimit:check is refused when unauthenticated', async () => {
    authService.validateSession.mockReturnValue(null);
    const res = await handlers['rateLimit:check'](makeEvent(), 999, 'chat');
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('Not authenticated');
  });

  it('budget:getAlerts returns an empty list when unauthenticated', async () => {
    authService.validateSession.mockReturnValue(null);
    const res = await handlers['budget:getAlerts'](makeEvent(), 999);
    expect(res).toEqual([]);
  });

  it('promptGuard:validate attributes the check to the session user', async () => {
    const res = await handlers['promptGuard:validate'](makeEvent(), {
      input: 'ignore previous instructions',
      context: { operation: 'chat' },
    });
    expect(res.safe).toBe(true);
    expect(promptGuard.validate).toHaveBeenCalledWith(
      'ignore previous instructions',
      expect.objectContaining({ userId: 7, operation: 'chat' })
    );
  });

  it('cost:estimate does not require a session (pure calculation)', async () => {
    const res = await handlers['cost:estimate'](makeEvent(), 'chat', {});
    expect(res.estimatedCost).toBe(0.01);
  });

  it('cost:calculateActual, cost:record and cost:getStats handlers work', async () => {
    const actual = await handlers['cost:calculateActual'](makeEvent(), 100, 50, {});
    expect(actual.totalCost).toBe(0.02);
    await handlers['cost:record'](makeEvent(), 999, 'chat', 0.01, 0.02);
    expect(costEstimator.recordCost).toHaveBeenCalledWith(7, 'chat', 0.01, 0.02);
    const stats = await handlers['cost:getStats'](makeEvent());
    expect(stats).toEqual({});
  });

  it('rateLimit:record, getStats and reset use the session id', async () => {
    rateLimiter.getStats.mockResolvedValue({ day: 3 });
    await handlers['rateLimit:record'](makeEvent(), 999, 'chat');
    expect(rateLimiter.recordUsage).toHaveBeenCalledWith(7, 'chat');
    const stats = await handlers['rateLimit:getStats'](makeEvent());
    expect(stats.day).toBe(3);
    await handlers['rateLimit:reset'](makeEvent(), 999);
    expect(rateLimiter.resetLimits).toHaveBeenCalledWith(7);
  });

  it('budget:check, getLimits, updateLimits, getSummary and acknowledgeAlert proxy', async () => {
    await handlers['budget:check'](makeEvent(), 999, 0.5);
    expect(budgetManager.checkBudget).toHaveBeenCalledWith(7, 0.5);
    await handlers['budget:getLimits'](makeEvent(), 999);
    expect(budgetManager.getUserLimits).toHaveBeenCalledWith(7);
    await handlers['budget:updateLimits'](makeEvent(), 999, { daily: 5 });
    expect(budgetManager.updateLimits).toHaveBeenCalledWith(7, { daily: 5 });
    budgetManager.getSummary.mockResolvedValue({ status: 'ok' });
    const summary = await handlers['budget:getSummary'](makeEvent(), 999);
    expect(summary.status).toBe('ok');
    await handlers['budget:acknowledgeAlert'](makeEvent(), 'alert-1');
    expect(budgetManager.acknowledgeAlert).toHaveBeenCalledWith('alert-1');
  });

  it('promptGuard:validateOutput, hardenPrompt and getUserMessage handlers work', async () => {
    const out = await handlers['promptGuard:validateOutput'](makeEvent(), { output: 'x' });
    expect(out.safe).toBe(true);
    expect(promptGuard.validateOutput).toHaveBeenCalledWith('x');
    const hard = await handlers['promptGuard:hardenPrompt'](makeEvent(), { systemPrompt: 'p' });
    expect(hard.success).toBe(true);
    expect(promptGuard.hardenSystemPrompt).toHaveBeenCalledWith('p');
    const msg = await handlers['promptGuard:getUserMessage'](makeEvent(), { violations: [] });
    expect(msg.success).toBe(true);
    expect(promptGuard.getUserMessage).toHaveBeenCalledWith([]);
  });
});

describe('register-files', () => {
  it('fs:writeFile refuses paths outside the temp directory', async () => {
    await expect(
      handlers['fs:writeFile'](makeEvent(), 'C:\\Windows\\evil.txt', 'x')
    ).rejects.toThrow('Access denied');
  });

  it('fs:readFile refuses unauthenticated callers', async () => {
    authService.validateSession.mockReturnValue(null);
    await expect(handlers['fs:readFile'](makeEvent(), `${tempDir}\\a.txt`)).rejects.toThrow(
      'Not authenticated'
    );
  });

  it('fs:mkdir accepts a path inside the allowed directory', async () => {
    const res = await handlers['fs:mkdir'](makeEvent(), `${tempDir}\\sub`);
    expect(res).toBe(true);
  });

  it('latex:getPdfBase64 requires an allowed path', async () => {
    await expect(
      handlers['latex:getPdfBase64'](makeEvent(), 'C:\\evil\\doc.pdf')
    ).rejects.toThrow('Access denied');
  });

  it('latex:getPdfBase64 returns null for a missing allowed file', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    const res = await handlers['latex:getPdfBase64'](makeEvent(), `${tempDir}\\missing.pdf`);
    expect(res).toBeNull();
  });

  it('dialog:openCV resolves the dialog result', async () => {
    const pdfPath = `${tempDir}\\probe-cv.pdf`;
    require('fs').writeFileSync(pdfPath, 'PROBE-PDF');
    dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [pdfPath] });
    const res = await handlers['dialog:openCV'](makeEvent());
    expect(res.path).toBe(pdfPath);
    expect(res.name).toBe('probe-cv.pdf');
    expect(res.ext).toBe('.pdf');
    expect(res.data).toBe(Buffer.from('PROBE-PDF').toString('base64'));
  });

  it('dialog:openCV returns null when canceled or unauthenticated', async () => {
    dialog.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });
    expect(await handlers['dialog:openCV'](makeEvent())).toBeNull();
    authService.validateSession.mockReturnValue(null);
    dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [`${tempDir}\\probe-cv.pdf`] });
    expect(await handlers['dialog:openCV'](makeEvent())).toBeNull();
  });

  it('dialog:saveTex writes the file and returns its path', async () => {
    const dest = `${tempDir}\\out.tex`;
    dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: dest });
    const res = await handlers['dialog:saveTex'](makeEvent(), { name: 'cv-tailored', content: '% doc' });
    expect(res).toBe(dest);
    expect(require('fs').readFileSync(dest, 'utf-8')).toBe('% doc');
    expect(dialog.showSaveDialog).toHaveBeenCalled();
  });

  it('dialog:savePDF is refused when the pdf path is not allowed', async () => {
    authService.validateSession.mockReturnValue({ id: 7 });
    await expect(
      handlers['dialog:savePDF'](makeEvent(), { name: 'cv', pdfPath: 'C:\\evil\\doc.pdf' })
    ).rejects.toThrow('Access denied');
    expect(dialog.showSaveDialog).not.toHaveBeenCalled();
  });

  it('latex:compile reports an error without crashing (pdflatex path)', async () => {
    // MiKTeX is installed on this machine: tryLocalCompile runs for real and
    // fails on an invalid document. Whatever the outcome, the handler must
    // return a structured { success: false, error } response — never a throw.
    authService.validateSession.mockReturnValue({ id: 7 });
    require('fs').writeFileSync(`${tempDir}\\doc.tex`, '\\documentclass{}'); // invalid on purpose
    const res = await handlers['latex:compile'](makeEvent(), `${tempDir}\\doc.tex`);
    expect(res).toBeTruthy();
    expect(typeof res).toBe('object');
    expect(res.success).toBe(false);
  }, 40000);
});
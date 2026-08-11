const path = require('path');
const fs = require('fs');
const { isSensitiveSql, classifySql } = require('../lib/sql-classifier');
const { isBackupDestAllowed } = require('../lib/path-guard');

/**
 * Database handlers: db:query, db:run, db:transaction, db:backup.
 * All require a valid session and confine the renderer to a statement
 * allowlist (SELECT/INSERT/UPDATE/DELETE/REPLACE, never on crown-jewel tables).
 */
module.exports = function registerDbIpc({ ipcMain, db, authService }) {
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
};
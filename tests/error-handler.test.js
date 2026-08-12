/**
 * Unit Tests for Error Handler Service
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'path';
import fs from 'fs';
import os from 'os';

// Mock Electron modules
vi.mock('electron', () => ({
  app: {
    getPath: () => path.join(os.tmpdir(), 'kairos-test-' + process.pid),
    getVersion: () => '1.0.0',
  },
}));

// Import modules after mocks
const ErrorHandler = (await import('../src/main/error-handler.js')).default;
const KairosDatabase = (await import('../src/database/database.js')).default;

describe('ErrorHandler', () => {
  let errorHandler;
  let db;
  const testDbPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'test-error.db');
  const logDir = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'logs');

  beforeEach(async () => {
    // Clean up test database and logs
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    if (fs.existsSync(logDir)) {
      fs.rmSync(logDir, { recursive: true, force: true });
    }

    // Create fresh database
    db = new KairosDatabase(testDbPath);
    db.init();

    // Create mock app
    const mockApp = {
      getPath: () => path.join(os.tmpdir(), 'kairos-test-' + process.pid),
      getVersion: () => '1.0.0',
    };

    errorHandler = new ErrorHandler(mockApp, db);
  });

  afterEach(() => {
    // Clean up
    if (db && db.isInitialized) {
      try {
        db.close();
      } catch (e) {
        // Ignore close errors
      }
    }
    
    // Clean up files
    try {
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }
      if (fs.existsSync(logDir)) {
        fs.rmSync(logDir, { recursive: true, force: true });
      }
    } catch (e) {
      // Ignore cleanup errors
    }
  });

  describe('Error Handler Setup', () => {
    it('should initialize error handler', () => {
      expect(errorHandler).toBeDefined();
      expect(errorHandler.isSetup).toBe(false);
    });

    it('should setup main process handlers', () => {
      errorHandler.setupMainProcessHandlers();
      expect(errorHandler.isSetup).toBe(true);
    });

    it('should create log directory', () => {
      errorHandler.setupMainProcessHandlers();
      expect(fs.existsSync(logDir)).toBe(true);
    });
  });

  describe('Error Categorization', () => {
    it('should categorize database errors', () => {
      const error = new Error('SQLITE_BUSY: database is locked');
      const category = errorHandler.categorizeError(error);
      expect(category).toBe('database');
    });

    it('should categorize network errors', () => {
      const error = new Error('fetch failed');
      error.code = 'ENOTFOUND';
      const category = errorHandler.categorizeError(error);
      expect(category).toBe('network');
    });

    it('should categorize file system errors', () => {
      const error = new Error('File not found');
      error.code = 'ENOENT';
      const category = errorHandler.categorizeError(error);
      expect(category).toBe('file_system');
    });

    it('should categorize permission errors', () => {
      const error = new Error('Permission denied');
      error.code = 'EACCES';
      const category = errorHandler.categorizeError(error);
      expect(category).toBe('permission');
    });

    it('should categorize validation errors', () => {
      const error = new Error('validation failed');
      const category = errorHandler.categorizeError(error);
      expect(category).toBe('validation');
    });

    it('should categorize unknown errors', () => {
      const error = new Error('Something went wrong');
      const category = errorHandler.categorizeError(error);
      expect(category).toBe('unknown');
    });
  });

  describe('Error Logging to File', () => {
    it('should log error to file', async () => {
      errorHandler.setupMainProcessHandlers();
      
      const errorData = {
        error_type: 'test',
        error_category: 'unknown',
        error_message: 'Test error message',
        error_stack: 'Error stack trace',
        timestamp: Date.now(),
      };

      await errorHandler.logErrorToFile(errorData);

      // Check if log file was created
      const files = fs.readdirSync(logDir);
      const logFiles = files.filter(f => f.startsWith('error-'));
      expect(logFiles.length).toBeGreaterThan(0);
    });

    it('should create log file with date in filename', async () => {
      errorHandler.setupMainProcessHandlers();
      
      const errorData = {
        error_type: 'test',
        error_message: 'Test error',
        timestamp: Date.now(),
      };

      await errorHandler.logErrorToFile(errorData);

      const date = new Date().toISOString().split('T')[0];
      const expectedFile = `error-${date}.log`;
      const logPath = path.join(logDir, expectedFile);

      expect(fs.existsSync(logPath)).toBe(true);
    });
  });

  describe('Error Storage in Database', () => {
    it('should store error in database', async () => {
      const errorData = {
        error_type: 'uncaughtException',
        error_category: 'unknown',
        error_message: 'Test database error',
        error_stack: 'Error stack',
        error_code: null,
        context: JSON.stringify({ test: true }),
        process_type: 'main',
        app_version: '1.0.0',
        platform: 'win32',
        node_version: 'v18.0.0',
        timestamp: Date.now(),
      };

      await errorHandler.storeErrorInDatabase(errorData);

      // Verify error was stored
      const result = await db.query('SELECT * FROM error_logs WHERE error_message = ?', ['Test database error']);
      expect(result.success).toBe(true);
      expect(result.rows.length).toBe(1);
      expect(result.rows[0].error_type).toBe('uncaughtException');
    });
  });

  describe('Error Retrieval', () => {
    it('should get recent errors', async () => {
      // Store some test errors
      const errors = [
        { type: 'error1', message: 'First error', category: 'database' },
        { type: 'error2', message: 'Second error', category: 'network' },
        { type: 'error3', message: 'Third error', category: 'unknown' },
      ];

      for (const err of errors) {
        await errorHandler.storeErrorInDatabase({
          error_type: err.type,
          error_category: err.category,
          error_message: err.message,
          error_stack: null,
          error_code: null,
          context: '{}',
          process_type: 'main',
          app_version: '1.0.0',
          platform: 'win32',
          node_version: 'v18.0.0',
          timestamp: Date.now(),
        });
      }

      const recentErrors = await errorHandler.getRecentErrors(10);
      expect(recentErrors.length).toBe(3);
    });

    it('should get only unresolved errors', async () => {
      // Store one resolved and one unresolved error
      await db.run(`
        INSERT INTO error_logs (
          error_type, error_category, error_message, process_type,
          timestamp, resolved
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, ['test', 'unknown', 'Resolved error', 'main', Date.now(), 1]);

      await db.run(`
        INSERT INTO error_logs (
          error_type, error_category, error_message, process_type,
          timestamp, resolved
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, ['test', 'unknown', 'Unresolved error', 'main', Date.now(), 0]);

      const unresolvedErrors = await errorHandler.getRecentErrors(10, true);
      expect(unresolvedErrors.length).toBe(1);
      expect(unresolvedErrors[0].error_message).toBe('Unresolved error');
    });
  });

  describe('Error Resolution', () => {
    it('should mark error as resolved', async () => {
      // Store an error
      const result = await db.run(`
        INSERT INTO error_logs (
          error_type, error_category, error_message, process_type, timestamp
        ) VALUES (?, ?, ?, ?, ?)
      `, ['test', 'unknown', 'Test error', 'main', Date.now()]);

      const errorId = result.lastInsertRowid;

      // Mark as resolved
      await errorHandler.markErrorResolved(errorId);

      // Verify it was resolved
      const checkResult = await db.query('SELECT resolved, resolved_at FROM error_logs WHERE id = ?', [errorId]);
      expect(checkResult.rows[0].resolved).toBe(1);
      expect(checkResult.rows[0].resolved_at).toBeDefined();
    });
  });

  describe('Error Statistics', () => {
    it('should get error statistics', async () => {
      // Store some test errors with different categories
      const testErrors = [
        { category: 'database', message: 'DB error 1' },
        { category: 'database', message: 'DB error 2' },
        { category: 'network', message: 'Network error' },
        { category: 'unknown', message: 'Unknown error' },
      ];

      for (const err of testErrors) {
        await db.run(`
          INSERT INTO error_logs (
            error_type, error_category, error_message, process_type, timestamp
          ) VALUES (?, ?, ?, ?, ?)
        `, ['test', err.category, err.message, 'main', Date.now()]);
      }

      const stats = await errorHandler.getErrorStats();

      expect(stats.total).toBe(4);
      expect(stats.unresolved).toBe(4);
      expect(stats.byCategory.length).toBeGreaterThan(0);
      
      const dbCategory = stats.byCategory.find(c => c.error_category === 'database');
      expect(dbCategory).toBeDefined();
      expect(dbCategory.count).toBe(2);
    });
  });

  describe('Renderer Error Handling', () => {
    it('should handle renderer error', async () => {
      const rendererError = {
        error_type: 'windowError',
        error_message: 'Renderer error',
        error_stack: 'Error stack from renderer',
        context: JSON.stringify({ url: 'http://localhost' }),
        timestamp: Date.now(),
      };

      const result = await errorHandler.handleRendererError(rendererError);

      expect(result.success).toBe(true);

      // Verify it was stored
      const dbResult = await db.query('SELECT * FROM error_logs WHERE process_type = ?', ['renderer']);
      expect(dbResult.rows.length).toBe(1);
      expect(dbResult.rows[0].error_message).toBe('Renderer error');
    });
  });

  describe('Log Cleanup', () => {
    it('should cleanup old log files', async () => {
      errorHandler.setupMainProcessHandlers();

      // Create some old log files
      const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000); // 10 days ago
      const oldDateStr = oldDate.toISOString().split('T')[0];
      const oldLogPath = path.join(logDir, `error-${oldDateStr}.log`);

      fs.writeFileSync(oldLogPath, 'old log data');

      // Run cleanup
      await errorHandler.cleanupOldLogs();

      // Old file should be deleted
      expect(fs.existsSync(oldLogPath)).toBe(false);
    });
  });
});

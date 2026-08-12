/**
 * Kairos AI — Global Error Handler
 * Captures and logs uncaught exceptions and unhandled rejections
 */

const fs = require('fs');
const path = require('path');
const { sanitizeTrustedBasePath } = require('./trusted-path');

class ErrorHandler {
  constructor(app, database, sentry = null) {
    this.app = app;
    this.db = database;
    this.sentry = sentry;
    // app.getPath('userData') is a trusted Electron API returning the system
    // user data path. Validate it before building any filesystem paths.
    const userDataPath = sanitizeTrustedBasePath(app.getPath('userData'));
    this.logDir = path.join(userDataPath, 'logs');
    this.maxLogSize = 50 * 1024 * 1024; // 50MB total
    this.maxLogAge = 7 * 24 * 60 * 60 * 1000; // 7 days
    this.isSetup = false;
  }

  /**
   * Setup error handlers for main process
   */
  setupMainProcessHandlers() {
    if (this.isSetup) return;

    // Ensure log directory exists
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }

    // Uncaught exceptions
    process.on('uncaughtException', (error, origin) => {
      console.error('[ErrorHandler] Uncaught Exception:', error);
      this.handleMainProcessError('uncaughtException', error, { origin });
    });

    // Unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      console.error('[ErrorHandler] Unhandled Rejection:', reason);
      this.handleMainProcessError('unhandledRejection', reason, { promise: promise.toString() });
    });

    // Process warnings (non-fatal)
    process.on('warning', (warning) => {
      console.warn('[ErrorHandler] Process Warning:', warning);
      this.handleMainProcessError('warning', warning, { name: warning.name });
    });

    this.isSetup = true;
    console.log('[ErrorHandler] Main process handlers installed');
  }

  /**
   * Handle main process error
   * @param {string} type - Error type
   * @param {Error} error - Error object
   * @param {object} additionalContext - Additional context
   */
  async handleMainProcessError(type, error, additionalContext = {}) {
    try {
      const errorData = this.buildErrorData(type, error, 'main', additionalContext);

      // Log to file (async, non-blocking)
      this.logErrorToFile(errorData).catch((err) => {
        console.error('[ErrorHandler] Failed to log error to file:', err);
      });

      // Store in database (async, non-blocking)
      this.storeErrorInDatabase(errorData).catch((err) => {
        console.error('[ErrorHandler] Failed to store error in database:', err);
      });

      // Report to Sentry (async, non-blocking)
      if (this.sentry) {
        this.sentry.captureException(error, { error_type: type, ...additionalContext }).catch((err) => {
          console.error('[ErrorHandler] Failed to report to Sentry:', err);
        });
      }

      // For critical errors, attempt recovery
      if (type === 'uncaughtException') {
        // Give time for async operations to complete
        await new Promise((resolve) => setTimeout(resolve, 500));

        // Don't exit immediately - let the app try to recover
        console.error('[ErrorHandler] Critical error occurred. App may be unstable.');
      }
    } catch (handlerError) {
      // Fallback error logging to console if handler itself fails
      console.error('[ErrorHandler] Handler failed:', handlerError);
      console.error('[ErrorHandler] Original error:', error);
    }
  }

  /**
   * Handle renderer process error
   * @param {object} errorData - Error data from renderer
   */
  async handleRendererError(errorData) {
    try {
      // Build a minimal error object for categorization
      const errorObj = {
        message: errorData.error_message || errorData.message || '',
        code: errorData.error_code || errorData.code,
      };

      const enrichedData = {
        ...errorData,
        error_category: errorData.error_category || this.categorizeError(errorObj),
        process_type: 'renderer',
        app_version: this.app.getVersion(),
        platform: process.platform,
        node_version: process.version,
        timestamp: errorData.timestamp || Date.now(),
      };

      // Log to file
      await this.logErrorToFile(enrichedData);

      // Store in database
      await this.storeErrorInDatabase(enrichedData);

      // Report to Sentry (async, non-blocking, best-effort)
      if (this.sentry) {
        this.sentry.captureException(errorObj, { error_category: enrichedData.error_category }).catch(() => {});
      }

      return { success: true };
    } catch (error) {
      console.error('[ErrorHandler] Failed to handle renderer error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Build structured error data
   * @private
   */
  buildErrorData(type, error, processType, additionalContext = {}) {
    const isError = error instanceof Error;

    return {
      error_type: type,
      error_category: this.categorizeError(error),
      error_message: isError ? error.message : String(error),
      error_stack: isError ? error.stack : null,
      error_code: error.code || error.errno || null,
      context: JSON.stringify({
        ...additionalContext,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
      }),
      process_type: processType,
      app_version: this.app.getVersion(),
      platform: process.platform,
      node_version: process.version,
      timestamp: Date.now(),
    };
  }

  /**
   * Categorize error by type
   * @private
   */
  categorizeError(error) {
    if (!error) return 'unknown';

    const message = error.message || String(error);
    const code = error.code || '';

    // Database errors
    if (message.includes('SQLITE') || message.includes('database') || code.includes('SQLITE')) {
      return 'database';
    }

    // Network errors
    if (
      code === 'ENOTFOUND' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      message.includes('fetch') ||
      message.includes('network')
    ) {
      return 'network';
    }

    // Permission errors (check BEFORE file system)
    if (code === 'EACCES' || code === 'EPERM' || message.includes('permission denied')) {
      return 'permission';
    }

    // File system errors
    if (
      code === 'ENOENT' ||
      code === 'EISDIR' ||
      message.includes('file') ||
      message.includes('directory')
    ) {
      return 'file_system';
    }

    // Validation errors
    if (message.includes('validation') || message.includes('invalid')) {
      return 'validation';
    }

    return 'unknown';
  }

  /**
   * Log error to file
   * @private
   */
  async logErrorToFile(errorData) {
    try {
      const date = new Date().toISOString().split('T')[0];
      const logFile = path.join(this.logDir, `error-${date}.log`);

      const logEntry = {
        ...errorData,
        logged_at: new Date().toISOString(),
      };

      await fs.promises.appendFile(logFile, JSON.stringify(logEntry) + '\n', 'utf-8');

      // Cleanup old logs periodically
      if (Math.random() < 0.1) {
        // 10% chance on each log
        this.cleanupOldLogs().catch((err) => {
          console.error('[ErrorHandler] Cleanup failed:', err);
        });
      }
    } catch (error) {
      console.error('[ErrorHandler] Failed to write log file:', error);
    }
  }

  /**
   * Store error in database
   * @private
   */
  async storeErrorInDatabase(errorData) {
    try {
      if (!this.db || !this.db.isInitialized) {
        console.warn('[ErrorHandler] Database not available for error logging');
        return;
      }

      const sql = `
        INSERT INTO error_logs (
          error_type, error_category, error_message, error_stack, error_code,
          context, process_type, app_version, platform, node_version, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const params = [
        errorData.error_type,
        errorData.error_category,
        errorData.error_message,
        errorData.error_stack,
        errorData.error_code,
        errorData.context,
        errorData.process_type,
        errorData.app_version,
        errorData.platform,
        errorData.node_version,
        errorData.timestamp,
      ];

      await this.db.run(sql, params);
    } catch (error) {
      console.error('[ErrorHandler] Failed to store error in database:', error);
    }
  }

  /**
   * Cleanup old log files
   * @private
   */
  async cleanupOldLogs() {
    try {
      const files = await fs.promises.readdir(this.logDir);
      const now = Date.now();
      let totalSize = 0;

      // Calculate total size and age
      const fileStats = [];
      for (const file of files) {
        if (!file.startsWith('error-')) continue;

        const filePath = path.join(this.logDir, file);
        const stats = await fs.promises.stat(filePath);

        // Try to parse date from filename (e.g., error-2026-07-25.log)
        const dateMatch = file.match(/error-(\d{4}-\d{2}-\d{2})\.log/);
        let age;
        if (dateMatch) {
          const fileDate = new Date(dateMatch[1] + 'T00:00:00Z').getTime();
          age = now - fileDate;
        } else {
          // Fallback to file mtime if date can't be parsed
          age = now - stats.mtimeMs;
        }

        fileStats.push({
          path: filePath,
          size: stats.size,
          age: age,
          mtime: stats.mtimeMs,
        });

        totalSize += stats.size;
      }

      // Delete files that are too old
      for (const stat of fileStats) {
        if (stat.age > this.maxLogAge) {
          await fs.promises.unlink(stat.path);
          console.log(`[ErrorHandler] Deleted old log: ${path.basename(stat.path)}`);
          totalSize -= stat.size;
        }
      }

      // If still over size limit, delete oldest files first
      if (totalSize > this.maxLogSize) {
        const remaining = fileStats
          .filter((s) => s.age <= this.maxLogAge)
          .sort((a, b) => a.mtime - b.mtime); // Oldest first

        for (const stat of remaining) {
          if (totalSize <= this.maxLogSize) break;

          await fs.promises.unlink(stat.path);
          console.log(`[ErrorHandler] Deleted log to free space: ${path.basename(stat.path)}`);
          totalSize -= stat.size;
        }
      }
    } catch (error) {
      console.error('[ErrorHandler] Cleanup failed:', error);
    }
  }

  /**
   * Get recent errors from database
   * @param {number} limit - Maximum number of errors to retrieve
   * @param {boolean} unresolvedOnly - Only get unresolved errors
   */
  async getRecentErrors(limit = 50, unresolvedOnly = false) {
    try {
      let sql = `
        SELECT * FROM error_logs
        WHERE 1=1
      `;

      if (unresolvedOnly) {
        sql += ` AND resolved = 0`;
      }

      sql += ` ORDER BY timestamp DESC LIMIT ?`;

      const result = await this.db.query(sql, [limit]);
      return result.success ? result.rows : [];
    } catch (error) {
      console.error('[ErrorHandler] Failed to get recent errors:', error);
      return [];
    }
  }

  /**
   * Mark error as resolved
   * @param {number} errorId - Error ID
   */
  async markErrorResolved(errorId) {
    try {
      const sql = `
        UPDATE error_logs
        SET resolved = 1, resolved_at = ?
        WHERE id = ?
      `;

      await this.db.run(sql, [Date.now(), errorId]);
      return { success: true };
    } catch (error) {
      console.error('[ErrorHandler] Failed to mark error as resolved:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get error statistics
   */
  async getErrorStats() {
    try {
      const stats = {};

      // Total errors
      const totalResult = await this.db.query('SELECT COUNT(*) as count FROM error_logs');
      stats.total = totalResult.rows[0]?.count || 0;

      // Unresolved errors
      const unresolvedResult = await this.db.query(
        'SELECT COUNT(*) as count FROM error_logs WHERE resolved = 0'
      );
      stats.unresolved = unresolvedResult.rows[0]?.count || 0;

      // Errors by category
      const categoryResult = await this.db.query(`
        SELECT error_category, COUNT(*) as count
        FROM error_logs
        GROUP BY error_category
        ORDER BY count DESC
      `);
      stats.byCategory = categoryResult.rows || [];

      // Recent errors (last 24 hours)
      const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const recentResult = await this.db.query(
        'SELECT COUNT(*) as count FROM error_logs WHERE timestamp > ?',
        [dayAgo]
      );
      stats.last24Hours = recentResult.rows[0]?.count || 0;

      return stats;
    } catch (error) {
      console.error('[ErrorHandler] Failed to get error stats:', error);
      return { total: 0, unresolved: 0, byCategory: [], last24Hours: 0 };
    }
  }
}

module.exports = ErrorHandler;

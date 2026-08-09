/**
 * Kairos AI — Backup Service
 * Automatic and manual backup/restore functionality
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const os = require('os');
const schedule = require('node-schedule');
const { app } = require('electron');
const { sanitizeTrustedBasePath } = require('./trusted-path');

class BackupService {
  constructor(database, userDataPath) {
    this.db = database;
    // userDataPath comes from Electron's app.getPath('userData'), a trusted
    // absolute path. Validate it before building any filesystem paths.
    const normalizedBase = sanitizeTrustedBasePath(userDataPath);
    this.userDataPath = normalizedBase;
    this.backupDir = path.join(normalizedBase, 'backups');
    this.scheduledJob = null;

    this.config = {
      enabled: true,
      frequency: 'daily', // 'daily', 'weekly'
      time: '02:00', // HH:mm 24-hour format
      keepCount: 30,
      backupOnQuit: false,
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // BACKUP CREATION
  // ═══════════════════════════════════════════════════════════════

  /**
   * Create a backup of the database
   * @param {string} type - 'manual', 'automatic', 'pre-operation', 'on-quit'
   * @param {object} metadata - Additional metadata to include
   * @returns {Promise<{success: boolean, path: string, metadata: object}>}
   */
  async createBackup(type = 'manual', metadata = {}) {
    try {
      const timestamp = Date.now();
      const date = new Date(timestamp);
      const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');
      const timeStr = date.toTimeString().split(' ')[0].replace(/:/g, '');
      const filename = `backup_${dateStr}_${timeStr}.db`;
      const compressedFilename = `${filename}.gz`;
      const backupPath = path.join(this.backupDir, filename);
      const compressedPath = path.join(this.backupDir, compressedFilename);

      // Ensure backup directory exists
      await fs.promises.mkdir(this.backupDir, { recursive: true });

      console.log(`[Backup] Creating ${type} backup...`);

      // Create backup using database.backup()
      const backupResult = await this.db.backup(backupPath);
      if (!backupResult.success) {
        throw new Error(backupResult.error || 'Backup failed');
      }

      // Verify backup file exists before proceeding
      let retries = 0;
      while (retries < 5) {
        try {
          await fs.promises.access(backupPath);
          break; // File exists
        } catch {
          retries++;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }

      // Get uncompressed size
      const uncompressedStats = await fs.promises.stat(backupPath);
      const databaseSize = uncompressedStats.size;

      // Compress backup
      await this._compressFile(backupPath, compressedPath);

      // Delete uncompressed backup
      await fs.promises.unlink(backupPath);

      // Get compressed size
      const compressedStats = await fs.promises.stat(compressedPath);

      // Collect metadata
      const recordCounts = await this._getRecordCounts();

      const meta = {
        timestamp,
        date: date.toISOString(),
        type,
        trigger: metadata.trigger || 'user',
        database_size: databaseSize,
        compressed_size: compressedStats.size,
        compression_ratio: ((1 - compressedStats.size / databaseSize) * 100).toFixed(1) + '%',
        user_count: recordCounts.users || 0,
        record_counts: recordCounts,
        schema_version: await this._getSchemaVersion(),
        app_version: app && app.getVersion ? app.getVersion() : '1.0.0',
        ...metadata,
      };

      // Save metadata
      const metaPath = path.join(this.backupDir, `backup_${dateStr}_${timeStr}.meta.json`);
      await fs.promises.writeFile(metaPath, JSON.stringify(meta, null, 2));

      console.log(`[Backup] Created successfully: ${compressedFilename}`);
      console.log(
        `[Backup] Size: ${this._formatBytes(databaseSize)} → ${this._formatBytes(compressedStats.size)} (${meta.compression_ratio} saved)`
      );

      // Cleanup old backups
      await this._cleanupOldBackups();

      return { success: true, path: compressedPath, metadata: meta };
    } catch (error) {
      console.error('[Backup] Creation failed:', error);
      return { success: false, error: error.message };
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // BACKUP MANAGEMENT
  // ═══════════════════════════════════════════════════════════════

  /**
   * List all available backups
   * @returns {Promise<Array<{filename: string, path: string, metadata: object}>>}
   */
  async listBackups() {
    try {
      // Ensure backup directory exists
      await fs.promises.mkdir(this.backupDir, { recursive: true });

      const files = await fs.promises.readdir(this.backupDir);
      const backups = [];

      for (const file of files) {
        if (file.endsWith('.meta.json')) {
          const metaPath = path.join(this.backupDir, file);
          try {
            const meta = JSON.parse(await fs.promises.readFile(metaPath, 'utf-8'));
            const backupFile = file.replace('.meta.json', '.db.gz');
            const backupPath = path.join(this.backupDir, backupFile);

            // Check if backup file exists
            const exists = await fs.promises
              .access(backupPath)
              .then(() => true)
              .catch(() => false);

            if (exists) {
              backups.push({
                filename: backupFile,
                path: backupPath,
                metadata: meta,
              });
            }
          } catch (error) {
            console.warn('[Backup] Failed to read metadata: %s', file, error);
          }
        }
      }

      // Sort by timestamp descending (newest first)
      backups.sort((a, b) => b.metadata.timestamp - a.metadata.timestamp);

      return backups;
    } catch (error) {
      console.error('[Backup] List failed:', error);
      return [];
    }
  }

  /**
   * Delete a specific backup
   * @param {string} backupPath - Path to backup file
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async deleteBackup(backupPath) {
    try {
      // Delete backup file
      await fs.promises.unlink(backupPath);

      // Delete metadata file
      const metaPath = backupPath.replace('.db.gz', '.meta.json');
      await fs.promises.unlink(metaPath);

      console.log(`[Backup] Deleted: ${path.basename(backupPath)}`);
      return { success: true };
    } catch (error) {
      console.error('[Backup] Delete failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Delete old backups (keep only last N)
   * @private
   */
  async _cleanupOldBackups() {
    try {
      const backups = await this.listBackups();

      if (backups.length > this.config.keepCount) {
        const toDelete = backups.slice(this.config.keepCount);

        console.log(`[Backup] Cleaning up ${toDelete.length} old backups...`);

        for (const backup of toDelete) {
          await this.deleteBackup(backup.path);
        }

        console.log('[Backup] Cleanup completed');
      }
    } catch (error) {
      console.error('[Backup] Cleanup failed:', error);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // RESTORE
  // ═══════════════════════════════════════════════════════════════

  /**
   * Restore from a backup
   * @param {string} backupPath - Path to backup file (.db.gz)
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async restoreFromBackup(backupPath) {
    try {
      console.log(`[Backup] Restoring from: ${path.basename(backupPath)}`);

      // Decompress backup to temp location
      const tempPath = path.join(os.tmpdir(), `kairos-restore-${Date.now()}.db`);
      await this._decompressFile(backupPath, tempPath);

      // Close current database
      this.db.close();

      // Create backup of current database before replacing (just in case)
      const currentDbPath = this.db.path;
      const safetyBackupPath = `${currentDbPath}.pre-restore-${Date.now()}.bak`;
      await fs.promises.copyFile(currentDbPath, safetyBackupPath);

      // Replace current database with restored backup
      await fs.promises.copyFile(tempPath, currentDbPath);

      // Clean up temp file
      await fs.promises.unlink(tempPath);

      // Reinitialize database
      this.db.init();

      console.log('[Backup] Restore completed successfully');
      console.log(`[Backup] Safety backup created: ${path.basename(safetyBackupPath)}`);

      return { success: true };
    } catch (error) {
      console.error('[Backup] Restore failed:', error);
      return { success: false, error: error.message };
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // EXPORT / IMPORT
  // ═══════════════════════════════════════════════════════════════

  /**
   * Export database to user-chosen location
   * @param {string} destPath - Destination path
   * @param {boolean} compress - Whether to compress the export
   * @returns {Promise<{success: boolean, path: string, error?: string}>}
   */
  async exportDatabase(destPath, compress = true) {
    try {
      console.log(`[Backup] Exporting database to: ${destPath}`);

      if (compress && !destPath.endsWith('.gz')) {
        destPath += '.gz';
      }

      if (compress) {
        // Create temp uncompressed backup
        const tempPath = path.join(os.tmpdir(), `kairos-export-${Date.now()}.db`);
        const backupResult = await this.db.backup(tempPath);

        if (!backupResult.success) {
          throw new Error(backupResult.error || 'Backup failed');
        }

        // Verify temp file exists
        let retries = 0;
        while (retries < 5) {
          try {
            await fs.promises.access(tempPath);
            break; // File exists
          } catch (accessError) {
            retries++;
            if (retries >= 5) {
              const error = new Error(`Temp backup file not found: ${tempPath}`);
              error.cause = accessError;
              throw error;
            }
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
        }

        // Compress to destination
        await this._compressFile(tempPath, destPath);

        // Clean up temp
        await fs.promises.unlink(tempPath);
      } else {
        // Direct backup to destination
        const backupResult = await this.db.backup(destPath);
        if (!backupResult.success) {
          throw new Error(backupResult.error || 'Backup failed');
        }
      }

      console.log('[Backup] Export completed');
      return { success: true, path: destPath };
    } catch (error) {
      console.error('[Backup] Export failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Import database from external file
   * @param {string} sourcePath - Source file path
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async importDatabase(sourcePath) {
    try {
      console.log(`[Backup] Importing database from: ${sourcePath}`);

      // Check if file is compressed
      const isCompressed = sourcePath.endsWith('.gz');

      if (isCompressed) {
        // Treat as backup restore
        return await this.restoreFromBackup(sourcePath);
      } else {
        // Direct database file
        // Close current database
        this.db.close();

        // Backup current database
        const currentDbPath = this.db.path;
        const safetyBackupPath = `${currentDbPath}.pre-import-${Date.now()}.bak`;
        await fs.promises.copyFile(currentDbPath, safetyBackupPath);

        // Replace with imported file
        await fs.promises.copyFile(sourcePath, currentDbPath);

        // Reinitialize database
        this.db.init();

        console.log('[Backup] Import completed');
        return { success: true };
      }
    } catch (error) {
      console.error('[Backup] Import failed:', error);
      return { success: false, error: error.message };
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // SCHEDULING
  // ═══════════════════════════════════════════════════════════════

  /**
   * Schedule automatic backups
   */
  scheduleBackups() {
    if (!this.config.enabled) {
      console.log('[Backup] Automatic backups disabled');
      return;
    }

    // Parse time (HH:mm)
    const [hour, minute] = this.config.time.split(':').map(Number);

    if (isNaN(hour) || isNaN(minute)) {
      console.error('[Backup] Invalid time format:', this.config.time);
      return;
    }

    // Create schedule rule
    const rule = new schedule.RecurrenceRule();
    rule.hour = hour;
    rule.minute = minute;

    // For weekly, add day of week (Sunday = 0)
    if (this.config.frequency === 'weekly') {
      rule.dayOfWeek = 0; // Sunday
    }

    // Schedule job
    this.scheduledJob = schedule.scheduleJob(rule, async () => {
      console.log('[Backup] Running scheduled backup...');
      try {
        const result = await this.createBackup('automatic', { trigger: 'scheduled' });
        if (result.success) {
          console.log('[Backup] Scheduled backup completed successfully');
        } else {
          console.error('[Backup] Scheduled backup failed:', result.error);
        }
      } catch (error) {
        console.error('[Backup] Scheduled backup error:', error);
      }
    });

    console.log(`[Backup] Scheduled ${this.config.frequency} backups at ${this.config.time}`);
  }

  /**
   * Cancel scheduled backups
   */
  cancelScheduledBackups() {
    if (this.scheduledJob) {
      this.scheduledJob.cancel();
      this.scheduledJob = null;
      console.log('[Backup] Scheduled backups cancelled');
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // UTILITY METHODS
  // ═══════════════════════════════════════════════════════════════

  /**
   * Compress file with gzip
   * @private
   */
  async _compressFile(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
      const gzip = zlib.createGzip({ level: 9 }); // Maximum compression
      const input = fs.createReadStream(inputPath);
      const output = fs.createWriteStream(outputPath);

      input.pipe(gzip).pipe(output).on('finish', resolve).on('error', reject);
    });
  }

  /**
   * Decompress gzip file
   * @private
   */
  async _decompressFile(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
      const gunzip = zlib.createGunzip();
      const input = fs.createReadStream(inputPath);
      const output = fs.createWriteStream(outputPath);

      input.pipe(gunzip).pipe(output).on('finish', resolve).on('error', reject);
    });
  }

  /**
   * Get record counts for all tables
   * @private
   */
  async _getRecordCounts() {
    const tables = [
      'users',
      'job_applications',
      'chat_conversations',
      'chat_messages',
      'documents',
      'prompts',
      'agents',
      'tasks',
      'notifications',
      'projects',
      'career_contacts',
      'career_interviews',
    ];

    const counts = {};

    for (const table of tables) {
      try {
        const result = await this.db.query(`SELECT COUNT(*) as count FROM ${table}`);
        counts[table] = result.rows[0].count;
      } catch (error) {
        console.warn('[Backup] Failed to count %s:', table, error.message);
        counts[table] = 0;
      }
    }

    return counts;
  }

  /**
   * Get current schema version
   * @private
   */
  async _getSchemaVersion() {
    try {
      const result = await this.db.query(
        'SELECT version FROM schema_version ORDER BY version DESC LIMIT 1'
      );
      return result.rows[0]?.version || 1;
    } catch (error) {
      console.warn('[Backup] Failed to get schema version:', error.message);
      return 1;
    }
  }

  /**
   * Format bytes to human-readable string
   * @private
   */
  _formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * Get configuration
   */
  getConfig() {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  setConfig(newConfig) {
    Object.assign(this.config, newConfig);

    // Reschedule if settings changed
    this.cancelScheduledBackups();
    if (this.config.enabled) {
      this.scheduleBackups();
    }

    console.log('[Backup] Configuration updated:', this.config);
    return { success: true };
  }
}

module.exports = BackupService;

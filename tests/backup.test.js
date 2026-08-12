/**
 * Unit Tests for Backup Service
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

// Mock node-schedule
vi.mock('node-schedule', () => {
  const mockJob = {
    cancel: vi.fn(),
  };
  return {
    scheduleJob: vi.fn((rule, callback) => mockJob),
    RecurrenceRule: class RecurrenceRule {
      constructor() {
        this.hour = null;
        this.minute = null;
        this.dayOfWeek = null;
      }
    },
  };
});

const schedule = await import('node-schedule');

// Import modules after mocks
const BackupService = (await import('../src/main/backup-service.js')).default;
const KairosDatabase = (await import('../src/database/database.js')).default;

describe('BackupService', () => {
  let backupService;
  let db;
  const testDbPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'test-backup.db');
  const backupDir = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'backups');

  beforeEach(async () => {
    // Clean up test database and backups
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    if (fs.existsSync(backupDir)) {
      fs.rmSync(backupDir, { recursive: true, force: true });
    }

    // Create fresh database and backup service
    db = new KairosDatabase(testDbPath);
    db.init();
    
    // Add some test data (with unique IDs to avoid conflicts)
    const userId = Date.now(); // Use timestamp as unique ID
    await db.run(`INSERT INTO users (id, username) VALUES (?, 'testuser')`, [userId]);
    await db.run(`INSERT INTO user_settings (user_id, model) VALUES (?, 'test-model')`, [userId]);
    
    backupService = new BackupService(db, path.join(os.tmpdir(), 'kairos-test-' + process.pid));
  });

  afterEach(() => {
    // Close database connection
    if (db && db.isInitialized) {
      try {
        db.close();
      } catch (e) {
        // Ignore close errors
      }
    }
    
    // Clean up test files
    try {
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }
      if (fs.existsSync(backupDir)) {
        fs.rmSync(backupDir, { recursive: true, force: true });
      }
    } catch (e) {
      // Ignore cleanup errors
    }
  });

  describe('Backup Creation', () => {
    it('should create a manual backup', async () => {
      const result = await backupService.createBackup('manual', { trigger: 'user' });

      expect(result.success).toBe(true);
      expect(result.path).toBeDefined();
      expect(result.metadata).toBeDefined();
      expect(result.metadata.type).toBe('manual');
      expect(result.metadata.trigger).toBe('user');
    });

    it('should create compressed backup file', async () => {
      const result = await backupService.createBackup('manual');

      expect(result.success).toBe(true);
      expect(result.path.endsWith('.db.gz')).toBe(true);
      expect(fs.existsSync(result.path)).toBe(true);
    });

    it('should create metadata file', async () => {
      const result = await backupService.createBackup('manual');

      const metaPath = result.path.replace('.db.gz', '.meta.json');
      expect(fs.existsSync(metaPath)).toBe(true);

      const metadata = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      expect(metadata.timestamp).toBeDefined();
      expect(metadata.database_size).toBeGreaterThan(0);
      expect(metadata.compressed_size).toBeGreaterThan(0);
      expect(metadata.compression_ratio).toBeDefined();
    });

    it('should compress database effectively', async () => {
      const result = await backupService.createBackup('manual');

      expect(result.success).toBe(true);
      expect(result.metadata.compressed_size).toBeLessThan(result.metadata.database_size);
    });

    it('should handle different backup types', async () => {
      const types = ['manual', 'automatic', 'pre-operation', 'on-quit'];

      for (const type of types) {
        const result = await backupService.createBackup(type);
        expect(result.success).toBe(true);
        expect(result.metadata.type).toBe(type);
      }
    });
  });

  describe('Backup Listing', () => {
    it('should list all backups', async () => {
      // Set keepCount high to prevent cleanup
      backupService.config.keepCount = 100;
      
      await backupService.createBackup('manual');
      await new Promise(resolve => setTimeout(resolve, 1100)); // Wait to get different timestamp
      await backupService.createBackup('automatic');

      const backups = await backupService.listBackups();

      expect(backups.length).toBeGreaterThanOrEqual(2);
      expect(backups[0]).toHaveProperty('filename');
      expect(backups[0]).toHaveProperty('path');
      expect(backups[0]).toHaveProperty('metadata');
    });

    it('should sort backups by timestamp descending', async () => {
      // Set keepCount high to prevent cleanup
      backupService.config.keepCount = 100;
      
      await backupService.createBackup('manual');
      await new Promise(resolve => setTimeout(resolve, 1100)); // Wait 1 second
      await backupService.createBackup('automatic');

      const backups = await backupService.listBackups();

      expect(backups.length).toBeGreaterThanOrEqual(2);
      expect(backups[0].metadata.timestamp).toBeGreaterThan(backups[1].metadata.timestamp);
    });

    it('should return empty array when no backups exist', async () => {
      const backups = await backupService.listBackups();
      expect(backups).toEqual([]);
    });
  });

  describe('Backup Cleanup', () => {
    it('should keep only last N backups', async () => {
      backupService.config.keepCount = 3;

      // Create 5 backups with delays to ensure unique timestamps
      for (let i = 0; i < 5; i++) {
        await backupService.createBackup('manual');
        if (i < 4) { // Don't wait after the last one
          await new Promise(resolve => setTimeout(resolve, 1100)); // 1.1 second delay for unique timestamps
        }
      }

      const backups = await backupService.listBackups();
      expect(backups.length).toBe(3);
    }, 10000); // Increase timeout for this test
  });

  describe('Backup Deletion', () => {
    it('should delete a specific backup', async () => {
      const result = await backupService.createBackup('manual');
      const backupPath = result.path;

      const deleteResult = await backupService.deleteBackup(backupPath);
      expect(deleteResult.success).toBe(true);

      expect(fs.existsSync(backupPath)).toBe(false);
    });

    it('should delete metadata file when deleting backup', async () => {
      const result = await backupService.createBackup('manual');
      const backupPath = result.path;
      const metaPath = backupPath.replace('.db.gz', '.meta.json');

      await backupService.deleteBackup(backupPath);

      expect(fs.existsSync(metaPath)).toBe(false);
    });
  });

  describe('Backup Restore', () => {
    it('should restore from backup', async () => {
      // Get initial user count
      const initialUsers = await db.query('SELECT * FROM users');
      const initialCount = initialUsers.rows.length;
      
      // Create backup
      const createResult = await backupService.createBackup('manual');
      expect(createResult.success).toBe(true);

      // Modify database
      const userId = Date.now();
      await db.run(`INSERT INTO users (id, username) VALUES (?, 'newuser')`, [userId]);
      await db.run(`INSERT INTO user_settings (user_id, model) VALUES (?, 'new-model')`, [userId]);

      // Verify modification
      const modifiedUsers = await db.query('SELECT * FROM users');
      expect(modifiedUsers.rows.length).toBe(initialCount + 1);

      // Restore from backup
      const restoreResult = await backupService.restoreFromBackup(createResult.path);
      expect(restoreResult.success).toBe(true);

      // Verify restoration (should match initial state)
      const restoredUsers = await db.query('SELECT * FROM users');
      expect(restoredUsers.rows.length).toBe(initialCount);
    });

    it('should create safety backup before restore', async () => {
      const createResult = await backupService.createBackup('manual');
      
      await backupService.restoreFromBackup(createResult.path);

      // Check for .bak file
      const bakFiles = fs.readdirSync(path.dirname(testDbPath)).filter(f => f.endsWith('.bak'));
      expect(bakFiles.length).toBeGreaterThan(0);
    });
  });

  describe('Export/Import', () => {
    it('should export database compressed', async () => {
      const exportPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'export-test.db.gz');
      
      const result = await backupService.exportDatabase(exportPath, true);
      
      expect(result.success).toBe(true);
      
      // Wait a bit for file system to catch up
      await new Promise(resolve => setTimeout(resolve, 500));
      
      expect(fs.existsSync(result.path)).toBe(true);
      expect(result.path.endsWith('.gz')).toBe(true);

      // Cleanup
      try {
        if (fs.existsSync(exportPath)) fs.unlinkSync(exportPath);
      } catch (e) {
        // Ignore cleanup errors
      }
    }, 15000); // Increase timeout to 15 seconds

    it('should export database uncompressed', async () => {
      const exportPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'export-test.db');
      
      const result = await backupService.exportDatabase(exportPath, false);
      
      expect(result.success).toBe(true);
      
      // Wait a bit for file system to catch up
      await new Promise(resolve => setTimeout(resolve, 200));
      
      expect(fs.existsSync(result.path)).toBe(true);

      // Cleanup
      try {
        if (fs.existsSync(exportPath)) fs.unlinkSync(exportPath);
      } catch (e) {
        // Ignore cleanup errors
      }
    });

    it('should import database', async () => {
      // Get initial state
      const initialUsers = await db.query('SELECT * FROM users');
      const initialCount = initialUsers.rows.length;
      
      // Export first
      const exportPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'import-test.db.gz');
      await backupService.exportDatabase(exportPath, true);
      
      // Wait for export to complete
      await new Promise(resolve => setTimeout(resolve, 500));

      // Modify database
      const userId = Date.now();
      await db.run(`INSERT INTO users (id, username) VALUES (?, 'importuser')`, [userId]);
      await db.run(`INSERT INTO user_settings (user_id, model) VALUES (?, 'import-model')`, [userId]);

      // Verify modification
      const modifiedUsers = await db.query('SELECT * FROM users');
      expect(modifiedUsers.rows.length).toBe(initialCount + 1);

      // Import
      const importResult = await backupService.importDatabase(exportPath);
      expect(importResult.success).toBe(true);

      // Verify (should match initial state)
      const restoredUsers = await db.query('SELECT * FROM users');
      expect(restoredUsers.rows.length).toBe(initialCount);

      // Cleanup
      try {
        if (fs.existsSync(exportPath)) fs.unlinkSync(exportPath);
      } catch (e) {
        // Ignore cleanup errors
      }
    }, 15000); // Increase timeout to 15 seconds
  });

  describe('Configuration', () => {
    it('should get configuration', () => {
      const config = backupService.getConfig();

      expect(config).toHaveProperty('enabled');
      expect(config).toHaveProperty('frequency');
      expect(config).toHaveProperty('time');
      expect(config).toHaveProperty('keepCount');
      expect(config).toHaveProperty('backupOnQuit');
    });

    it('should set configuration', () => {
      const newConfig = {
        enabled: false,
        frequency: 'weekly',
        time: '03:00',
        keepCount: 15,
        backupOnQuit: true,
      };

      const result = backupService.setConfig(newConfig);
      expect(result.success).toBe(true);

      const config = backupService.getConfig();
      expect(config.enabled).toBe(false);
      expect(config.frequency).toBe('weekly');
      expect(config.time).toBe('03:00');
      expect(config.keepCount).toBe(15);
      expect(config.backupOnQuit).toBe(true);
    });
  });

  describe('Scheduling', () => {
    it('should schedule backups when enabled', () => {
      backupService.config.enabled = true;
      
      // Save initial job state
      const initialJob = backupService.scheduledJob;
      
      backupService.scheduleBackups();

      // Check that a job was created
      expect(backupService.scheduledJob).toBeDefined();
      expect(backupService.scheduledJob).not.toBeNull();
    });

    it('should not schedule backups when disabled', () => {
      backupService.config.enabled = false;
      backupService.scheduledJob = null; // Reset
      
      backupService.scheduleBackups();

      // Should not create a job when disabled
      expect(backupService.scheduledJob).toBeNull();
    });

    it('should cancel scheduled backups', () => {
      const cancelMock = vi.fn();
      backupService.scheduledJob = { cancel: cancelMock };

      backupService.cancelScheduledBackups();

      expect(cancelMock).toHaveBeenCalled();
      expect(backupService.scheduledJob).toBeNull();
    });
  });
});

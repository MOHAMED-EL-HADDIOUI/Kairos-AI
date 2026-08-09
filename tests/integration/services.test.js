/**
 * Integration tests for service layer
 * Tests authentication, backup, and autosave services working together
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const KairosDatabase = await import(
  path.join(__dirname, '..', '..', 'src', 'database', 'database.js')
).then(m => m.default);

describe('Services Integration', () => {
  let db;
  let testDbPath;
  let testBackupDir;

  beforeEach(() => {
    testDbPath = path.join(os.tmpdir(), `kairos-test-${Date.now()}.db`);
    testBackupDir = path.join(os.tmpdir(), `kairos-backups-${Date.now()}`);

    if (!fs.existsSync(testBackupDir)) {
      fs.mkdirSync(testBackupDir, { recursive: true });
    }

    db = new KairosDatabase(testDbPath);
    db.init();
  });

  afterEach(() => {
    if (db) {
      db.close();
    }
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    if (fs.existsSync(testBackupDir)) {
      fs.rmSync(testBackupDir, { recursive: true, force: true });
    }
  });

  describe('Authentication Service Integration', () => {
    let authService;

    beforeEach(() => {
      authService = {
        db,
        register: async function(userData) {
          const bcrypt = await import('bcryptjs');
          const hashedPassword = await bcrypt.hash(userData.password, 10);

          const id = `user-${Date.now()}`;
          const stmt = this.db.db.prepare(`
            INSERT INTO users (username, password_hash)
            VALUES (?, ?)
          `);

          const result = stmt.run(userData.username, hashedPassword);
          const userId = result.lastInsertRowid;

          return { id: userId, username: userData.username };
        },
        login: async function(credentials) {
          const bcrypt = await import('bcryptjs');
          const user = this.db.db.prepare('SELECT * FROM users WHERE username = ?')
            .get(credentials.username);

          if (!user) {
            throw new Error('User not found');
          }

          const isValid = await bcrypt.compare(credentials.password, user.password_hash);
          if (!isValid) {
            throw new Error('Invalid password');
          }

          return {
            id: user.id,
            username: user.username,
          };
        },
        changePassword: async function(userId, oldPassword, newPassword) {
          const bcrypt = await import('bcryptjs');
          const user = this.db.db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

          if (!user) {
            throw new Error('User not found');
          }

          const isValid = await bcrypt.compare(oldPassword, user.password_hash);
          if (!isValid) {
            throw new Error('Invalid old password');
          }

          const hashedPassword = await bcrypt.hash(newPassword, 10);
          this.db.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
            .run(hashedPassword, userId);

          return true;
        },
      };
    });

    it('should register a new user and login', async () => {
      const userData = {
        username: 'testuser',
        password: 'SecurePass123!',
      };

      const registered = await authService.register(userData);
      expect(registered.username).toBe('testuser');

      const loggedIn = await authService.login({
        username: 'testuser',
        password: 'SecurePass123!',
      });

      expect(loggedIn.id).toBe(registered.id);
      expect(loggedIn.username).toBe('testuser');
    });

    it('should reject duplicate username registration', async () => {
      const userData = {
        username: 'testuser',
        password: 'SecurePass123!',
      };

      await authService.register(userData);

      await expect(authService.register({
        username: 'testuser',
        password: 'AnotherPass123!',
      })).rejects.toThrow();
    });

    it('should reject login with wrong password', async () => {
      const userData = {
        username: 'testuser',
        password: 'SecurePass123!',
      };

      await authService.register(userData);

      await expect(authService.login({
        username: 'testuser',
        password: 'WrongPassword!',
      })).rejects.toThrow('Invalid password');
    });

    it('should change user password', async () => {
      const userData = {
        username: 'testuser',
        password: 'OldPass123!',
      };

      const registered = await authService.register(userData);

      await authService.changePassword(
        registered.id,
        'OldPass123!',
        'NewPass123!'
      );

      const loggedIn = await authService.login({
        username: 'testuser',
        password: 'NewPass123!',
      });

      expect(loggedIn.id).toBe(registered.id);

      await expect(authService.login({
        username: 'testuser',
        password: 'OldPass123!',
      })).rejects.toThrow('Invalid password');
    });
  });

  describe('Backup Service Integration', () => {
    let backupService;

    beforeEach(() => {
      backupService = {
        db,
        backupDir: testBackupDir,
        backups: [],

        createBackup: function() {
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const backupPath = path.join(this.backupDir, `backup-${timestamp}.db`);

          // The database runs in WAL mode, so a plain copy of the .db file can
          // miss every committed row still living in the -wal file. Checkpoint
          // first, exactly as the real service's online-backup call does.
          this.db.db.pragma('wal_checkpoint(TRUNCATE)');
          fs.copyFileSync(testDbPath, backupPath);

          this.backups.push({
            id: `backup-${Date.now()}`,
            backup_path: backupPath,
            size_bytes: fs.statSync(backupPath).size,
            status: 'completed',
            created_at: new Date().toISOString(),
          });

          return backupPath;
        },

        listBackups: function() {
          return this.backups.filter(b => !b.deleted_at);
        },

        restoreBackup: function(backupPath) {
          if (!fs.existsSync(backupPath)) {
            throw new Error('Backup file not found');
          }

          fs.copyFileSync(backupPath, testDbPath);
          return true;
        },

        cleanOldBackups: function(retentionDays = 7) {
          const cutoffDate = new Date();
          cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

          const oldBackups = this.backups.filter(backup =>
            new Date(backup.created_at) < cutoffDate && !backup.deleted_at
          );

          oldBackups.forEach(backup => {
            if (fs.existsSync(backup.backup_path)) {
              fs.unlinkSync(backup.backup_path);
            }
            backup.deleted_at = new Date().toISOString();
          });

          return oldBackups.length;
        },
      };
    });

    it('should create a database backup', () => {
      db.db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)')
        .run(2, 'testuser', 'hash123');

      const backupPath = backupService.createBackup();

      expect(fs.existsSync(backupPath)).toBe(true);

      const backups = backupService.listBackups();
      expect(backups.length).toBeGreaterThan(0);
      expect(backups[0].backup_path).toBe(backupPath);
      expect(backups[0].status).toBe('completed');
    });

    it('should restore from backup', () => {
      db.db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)')
        .run(2, 'original', 'hash123');

      const backupPath = backupService.createBackup();

      db.db.prepare('UPDATE users SET username = ? WHERE id = ?')
        .run('modified', 2);

      const modifiedUser = db.db.prepare('SELECT * FROM users WHERE id = ?').get(2);
      expect(modifiedUser.username).toBe('modified');

      // Close database before restore
      db.close();

      // Restore the backup
      backupService.restoreBackup(backupPath);

      // Reconnect to the restored database
      db = new KairosDatabase(testDbPath);
      db.db = require('better-sqlite3')(testDbPath);
      backupService.db = db;

      const restoredUser = db.db.prepare('SELECT * FROM users WHERE id = ?').get(2);
      expect(restoredUser).toBeDefined();
      expect(restoredUser.username).toBe('original');
    });

    it('should clean old backups', () => {
      for (let i = 0; i < 5; i++) {
        backupService.createBackup();
      }

      const backups = backupService.listBackups();
      expect(backups.length).toBe(5);

      // Manually set 3 backups to old dates
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 10);

      backupService.backups[0].created_at = cutoffDate.toISOString();
      backupService.backups[1].created_at = cutoffDate.toISOString();
      backupService.backups[2].created_at = cutoffDate.toISOString();

      const cleaned = backupService.cleanOldBackups(7);
      expect(cleaned).toBe(3);

      const remainingBackups = backupService.listBackups();
      expect(remainingBackups.length).toBe(2);
    });
  });

  describe('Autosave Service Integration', () => {
    let autosaveService;

    beforeEach(() => {
      autosaveService = {
        db,
        pendingChanges: new Map(),
        debounceTimers: new Map(),

        scheduleAutosave: function(entityType, entityId, data, delay = 1000) {
          const key = `${entityType}:${entityId}`;

          if (this.debounceTimers.has(key)) {
            clearTimeout(this.debounceTimers.get(key));
          }

          this.pendingChanges.set(key, { entityType, entityId, data });

          const timer = setTimeout(() => {
            this.executeAutosave(key);
          }, delay);

          this.debounceTimers.set(key, timer);
        },

        executeAutosave: function(key) {
          const change = this.pendingChanges.get(key);
          if (!change) return;

          const { entityType, entityId, data } = change;

          if (entityType === 'chat') {
            this.db.db.prepare('UPDATE chat_conversations SET title = ?, updated_at = ? WHERE id = ?')
              .run(data.title, new Date().toISOString(), entityId);
          } else if (entityType === 'job') {
            this.db.db.prepare('UPDATE job_applications SET notes = ?, updated_at = ? WHERE id = ?')
              .run(data.notes, new Date().toISOString(), entityId);
          }

          this.pendingChanges.delete(key);
          this.debounceTimers.delete(key);
        },

        flushAll: function() {
          this.debounceTimers.forEach((timer) => clearTimeout(timer));
          this.pendingChanges.forEach((_, key) => this.executeAutosave(key));
        },
      };
    });

    it('should debounce multiple autosave requests', async () => {
      db.db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)')
        .run(2, 'testuser', 'hash');

      const chatId = 'chat-1';
      db.db.prepare('INSERT INTO chat_conversations (id, user_id, title) VALUES (?, ?, ?)')
        .run(chatId, 2, 'Original');

      autosaveService.scheduleAutosave('chat', chatId, { title: 'Version 1' }, 100);
      autosaveService.scheduleAutosave('chat', chatId, { title: 'Version 2' }, 100);
      autosaveService.scheduleAutosave('chat', chatId, { title: 'Final Version' }, 100);

      await new Promise(resolve => setTimeout(resolve, 200));

      const chat = db.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(chatId);
      expect(chat.title).toBe('Final Version');
    });

    it('should handle multiple entities simultaneously', async () => {
      db.db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)')
        .run(2, 'testuser', 'hash');

      const chat1 = 'chat-1';
      const chat2 = 'chat-2';

      db.db.prepare('INSERT INTO chat_conversations (id, user_id, title) VALUES (?, ?, ?)')
        .run(chat1, 2, 'Chat 1');
      db.db.prepare('INSERT INTO chat_conversations (id, user_id, title) VALUES (?, ?, ?)')
        .run(chat2, 2, 'Chat 2');

      autosaveService.scheduleAutosave('chat', chat1, { title: 'Updated Chat 1' }, 100);
      autosaveService.scheduleAutosave('chat', chat2, { title: 'Updated Chat 2' }, 100);

      await new Promise(resolve => setTimeout(resolve, 200));

      const updatedChat1 = db.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(chat1);
      const updatedChat2 = db.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(chat2);

      expect(updatedChat1.title).toBe('Updated Chat 1');
      expect(updatedChat2.title).toBe('Updated Chat 2');
    });

    it('should flush all pending changes', () => {
      db.db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)')
        .run(2, 'testuser', 'hash');

      const chat1 = 'chat-1';
      const chat2 = 'chat-2';

      db.db.prepare('INSERT INTO chat_conversations (id, user_id, title) VALUES (?, ?, ?)')
        .run(chat1, 2, 'Chat 1');
      db.db.prepare('INSERT INTO chat_conversations (id, user_id, title) VALUES (?, ?, ?)')
        .run(chat2, 2, 'Chat 2');

      autosaveService.scheduleAutosave('chat', chat1, { title: 'Flushed Chat 1' }, 5000);
      autosaveService.scheduleAutosave('chat', chat2, { title: 'Flushed Chat 2' }, 5000);

      autosaveService.flushAll();

      const updatedChat1 = db.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(chat1);
      const updatedChat2 = db.db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(chat2);

      expect(updatedChat1.title).toBe('Flushed Chat 1');
      expect(updatedChat2.title).toBe('Flushed Chat 2');
      expect(autosaveService.pendingChanges.size).toBe(0);
    });
  });
});

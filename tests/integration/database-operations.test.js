/**
 * Integration tests for database operations
 * Tests the full stack: Repository → Database → SQLite
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { TestChatRepository, TestJobRepository, TestSettingsRepository } from './test-repositories.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const KairosDatabase = await import(
  path.join(__dirname, '..', '..', 'src', 'database', 'database.js')
).then(m => m.default);

describe('Database Operations Integration', () => {
  let db;
  let chatRepo;
  let jobRepo;
  let settingsRepo;
  let testDbPath;

  beforeEach(() => {
    testDbPath = path.join(os.tmpdir(), `kairos-test-${Date.now()}.db`);
    db = new KairosDatabase(testDbPath);
    db.init();

    chatRepo = new TestChatRepository(db);
    jobRepo = new TestJobRepository(db);
    settingsRepo = new TestSettingsRepository(db);

    const testUserId = 2; // Use ID 2 to avoid conflict with default user (ID 1)
    db.db.prepare(`
      INSERT OR IGNORE INTO users (id, username, password_hash)
      VALUES (?, ?, ?)
    `).run(testUserId, 'testuser', 'hashed_password');
  });

  afterEach(() => {
    if (db) {
      db.close();
    }
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('Chat Repository Integration', () => {
    it('should create and retrieve a chat conversation', () => {
      const chatData = {
        user_id: 2,
        title: 'Integration Test Chat',
        system_prompt: 'You are a helpful assistant',
      };

      const created = chatRepo.create(chatData);

      expect(created).toBeDefined();
      expect(created.id).toBeDefined();
      expect(created.title).toBe('Integration Test Chat');

      const retrieved = chatRepo.findById(created.id);
      expect(retrieved).toBeDefined();
      expect(retrieved.id).toBe(created.id);
      expect(retrieved.title).toBe(chatData.title);
    });

    it('should update chat conversation', () => {
      const chatData = {
        user_id: 2,
        title: 'Original Title',
      };

      const created = chatRepo.create(chatData);

      const updated = chatRepo.update(created.id, {
        title: 'Updated Title',
      });

      expect(updated.title).toBe('Updated Title');

      const retrieved = chatRepo.findById(created.id);
      expect(retrieved.title).toBe('Updated Title');
    });

    it('should soft delete chat conversation', () => {
      const chatData = {
        user_id: 2,
        title: 'To Be Deleted',
      };

      const created = chatRepo.create(chatData);
      const result = chatRepo.softDelete(created.id);

      expect(result).toBe(true);

      const retrieved = chatRepo.findById(created.id);
      expect(retrieved).toBeNull();
    });

    it('should find all chats for a user', () => {
      const userId = 2;

      chatRepo.create({ user_id: userId, title: 'Chat 1' });
      chatRepo.create({ user_id: userId, title: 'Chat 2' });
      chatRepo.create({ user_id: userId, title: 'Chat 3' });

      const chats = chatRepo.findAll({ user_id: userId });

      expect(chats).toHaveLength(3);
      expect(chats[0].title).toBe('Chat 1');
      expect(chats[1].title).toBe('Chat 2');
      expect(chats[2].title).toBe('Chat 3');
    });

    it('should handle foreign key constraints', () => {
      const invalidChatData = {
        user_id: 999, // Non-existent user
        title: 'Invalid Chat',
      };

      expect(() => {
        chatRepo.create(invalidChatData);
      }).toThrow();
    });
  });

  describe('Job Repository Integration', () => {
    it('should create and retrieve a job application', () => {
      const jobData = {
        user_id: 2,
        company: 'Tech Corp',
        position: 'Software Engineer',
        status: 'applied',
        location: 'Remote',
        salary_range: '$100k-$150k',
        job_description: 'Great opportunity',
        application_date: new Date().toISOString(),
      };

      const created = jobRepo.create(jobData);

      expect(created).toBeDefined();
      expect(created.id).toBeDefined();
      expect(created.company).toBe('Tech Corp');

      const retrieved = jobRepo.findById(created.id);
      expect(retrieved).toBeDefined();
      expect(retrieved.role).toBe('Software Engineer');
    });

    it('should filter jobs by status', () => {
      const userId = 2;

      jobRepo.create({ user_id: userId, company: 'A', position: 'Dev 1', status: 'applied' });
      jobRepo.create({ user_id: userId, company: 'B', position: 'Dev 2', status: 'interviewing' });
      jobRepo.create({ user_id: userId, company: 'C', position: 'Dev 3', status: 'applied' });

      const appliedJobs = jobRepo.findAll({ user_id: userId, status: 'applied' });

      expect(appliedJobs).toHaveLength(2);
      expect(appliedJobs.every(job => job.stage === 'applied')).toBe(true);
    });

    it('should update job status', () => {
      const jobData = {
        user_id: 2,
        company: 'Tech Corp',
        position: 'Engineer',
        status: 'applied',
      };

      const created = jobRepo.create(jobData);

      const updated = jobRepo.update(created.id, {
        status: 'interviewing',
        notes: 'Phone screen scheduled',
      });

      expect(updated.stage).toBe('interviewing');
      expect(updated.notes).toBe('Phone screen scheduled');
    });
  });

  describe('Settings Repository Integration', () => {
    it('should create user settings', () => {
      const userId = 2;
      const settingsData = {
        user_id: userId,
        theme: 'kairos-dark',
        language: 'en',
        notifications_enabled: 1,
      };

      const created = settingsRepo.createOrUpdate(settingsData);

      expect(created).toBeDefined();
      expect(created.theme).toBe('kairos-dark');
      expect(created.language).toBe('en');
    });

    it('should update existing settings', () => {
      const userId = 2;

      settingsRepo.createOrUpdate({
        user_id: userId,
        theme: 'kairos-dark',
        language: 'en',
      });

      const updated = settingsRepo.createOrUpdate({
        user_id: userId,
        theme: 'kairos-light',
        language: 'fr',
      });

      expect(updated.theme).toBe('kairos-light');
      expect(updated.language).toBe('fr');

      const retrieved = settingsRepo.getByUserId(userId);
      expect(retrieved.theme).toBe('kairos-light');
      expect(retrieved.language).toBe('fr');
    });
  });

  describe('Transaction Support', () => {
    it('should rollback on error', () => {
      const transaction = db.db.transaction((data) => {
        chatRepo.create({
          user_id: 2,
          title: 'First Chat',
        });

        chatRepo.create({
          user_id: 999, // Invalid user - will cause foreign key error
          title: 'Invalid Chat',
        });
      });

      expect(() => transaction()).toThrow();

      const chats = chatRepo.findAll({ user_id: 2 });
      expect(chats).toHaveLength(0);
    });

    it('should commit successful transaction', () => {
      const transaction = db.db.transaction((userId) => {
        chatRepo.create({
          user_id: userId,
          title: 'Chat 1',
        });

        jobRepo.create({
          user_id: userId,
          company: 'Test Corp',
          position: 'Engineer',
          status: 'applied',
        });
      });

      transaction(2);

      const chats = chatRepo.findAll({ user_id: 2 });
      const jobs = jobRepo.findAll({ user_id: 2 });

      expect(chats).toHaveLength(1);
      expect(jobs).toHaveLength(1);
    });
  });

  describe('Performance and Concurrency', () => {
    it('should handle bulk inserts efficiently', () => {
      const userId = 2;
      const startTime = Date.now();

      const insertMany = db.db.transaction((count) => {
        for (let i = 0; i < count; i++) {
          chatRepo.create({
            user_id: userId,
            title: `Chat ${i}`,
          });
        }
      });

      insertMany(100);

      const endTime = Date.now();
      const duration = endTime - startTime;

      const chats = chatRepo.findAll({ user_id: userId });
      expect(chats).toHaveLength(100);
      expect(duration).toBeLessThan(1000);
    });

    it('should handle concurrent reads', () => {
      const userId = 2;

      for (let i = 0; i < 10; i++) {
        chatRepo.create({
          user_id: userId,
          title: `Chat ${i}`,
        });
      }

      const reads = Array.from({ length: 100 }, () => {
        return chatRepo.findAll({ user_id: userId });
      });

      reads.forEach(result => {
        expect(result).toHaveLength(10);
      });
    });
  });

  describe('Data Integrity', () => {
    it('should enforce NOT NULL constraints', () => {
      expect(() => {
        chatRepo.create({
          user_id: 2,
          // Missing required 'title' field
        });
      }).toThrow();
    });

    it('should maintain referential integrity on cascade', () => {
      const userId = 2;

      const chat = chatRepo.create({
        user_id: userId,
        title: 'Test Chat',
      });

      db.db.prepare('INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)')
        .run(chat.id, 'user', 'Hello');

      chatRepo.softDelete(chat.id);

      const messages = db.db.prepare('SELECT * FROM chat_messages WHERE conversation_id = ? AND deleted_at IS NULL')
        .all(chat.id);

      expect(messages).toHaveLength(0);
    });
  });
});

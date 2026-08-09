/**
 * End-to-end workflow tests
 * Tests complete user journeys through the application
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { TestChatRepository, TestJobRepository, TestSettingsRepository } from '../integration/test-repositories.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const KairosDatabase = await import(
  path.join(__dirname, '..', '..', 'src', 'database', 'database.js')
).then(m => m.default);

describe('End-to-End Workflows', () => {
  let db;
  let chatRepo;
  let jobRepo;
  let settingsRepo;
  let testDbPath;
  let authService;

  beforeEach(async () => {
    testDbPath = path.join(os.tmpdir(), `kairos-e2e-${Date.now()}.db`);
    db = new KairosDatabase(testDbPath);
    db.init();

    chatRepo = new TestChatRepository(db);
    jobRepo = new TestJobRepository(db);
    settingsRepo = new TestSettingsRepository(db);

    authService = {
      db,
      register: async function(userData) {
        const bcrypt = await import('bcryptjs');
        const hashedPassword = await bcrypt.hash(userData.password, 10);

        const result = db.db.prepare(`
          INSERT INTO users (username, password_hash)
          VALUES (?, ?)
        `).run(userData.username, hashedPassword);

        return { id: result.lastInsertRowid, username: userData.username };
      },
      login: async function(credentials) {
        const bcrypt = await import('bcryptjs');
        const user = db.db.prepare('SELECT * FROM users WHERE username = ?').get(credentials.username);

        if (!user) throw new Error('User not found');

        const isValid = await bcrypt.compare(credentials.password, user.password_hash);
        if (!isValid) throw new Error('Invalid password');

        return { id: user.id, username: user.username };
      },
    };
  });

  afterEach(() => {
    if (db) db.close();
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  });

  describe('Complete Authentication Flow', () => {
    it('should complete full user registration and login journey', async () => {
      const userData = {
        username: 'newuser',
        password: 'SecurePass123!',
      };

      const registeredUser = await authService.register(userData);
      expect(registeredUser.id).toBeDefined();
      expect(registeredUser.username).toBe(userData.username);

      const settings = settingsRepo.createOrUpdate({
        user_id: registeredUser.id,
        theme: 'kairos-dark',
        language: 'en',
        notifications_enabled: 1,
      });
      expect(settings.theme).toBe('kairos-dark');

      const loggedInUser = await authService.login({
        username: userData.username,
        password: userData.password,
      });
      expect(loggedInUser.id).toBe(registeredUser.id);

      const userSettings = settingsRepo.getByUserId(loggedInUser.id);
      expect(userSettings.theme).toBe('kairos-dark');
      expect(userSettings.language).toBe('en');
    });

    it('should handle user preferences across sessions', async () => {
      const user = await authService.register({
        username: 'prefsuser',
        password: 'Pass123!',
      });

      settingsRepo.createOrUpdate({
        user_id: user.id,
        theme: 'kairos-light',
        language: 'fr',
      });

      const loggedIn = await authService.login({
        username: 'prefsuser',
        password: 'Pass123!',
      });

      const settings = settingsRepo.getByUserId(loggedIn.id);
      expect(settings.theme).toBe('kairos-light');
      expect(settings.language).toBe('fr');

      settingsRepo.createOrUpdate({
        user_id: loggedIn.id,
        theme: 'kairos-dark',
        language: 'en',
      });

      const updatedSettings = settingsRepo.getByUserId(loggedIn.id);
      expect(updatedSettings.theme).toBe('kairos-dark');
      expect(updatedSettings.language).toBe('en');
    });
  });

  describe('Chat Conversation Workflow', () => {
    let userId;

    beforeEach(async () => {
      const user = await authService.register({
        username: 'chatuser',
        password: 'Pass123!',
      });
      userId = user.id;
    });

    it('should complete full chat conversation lifecycle', () => {
      const chat = chatRepo.create({
        user_id: userId,
        title: 'Help with JavaScript',
      });

      expect(chat.id).toBeDefined();
      expect(chat.title).toBe('Help with JavaScript');

      const message1 = db.db.prepare(`
        INSERT INTO chat_messages (conversation_id, role, content)
        VALUES (?, ?, ?)
      `).run(
        chat.id,
        'user',
        'How do I use async/await?'
      );

      const message2 = db.db.prepare(`
        INSERT INTO chat_messages (conversation_id, role, content)
        VALUES (?, ?, ?)
      `).run(
        chat.id,
        'assistant',
        'Async/await is a way to handle promises...'
      );

      const messages = db.db.prepare(`
        SELECT * FROM chat_messages
        WHERE conversation_id = ? AND deleted_at IS NULL
        ORDER BY created_at ASC
      `).all(chat.id);

      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('user');
      expect(messages[1].role).toBe('assistant');

      chatRepo.update(chat.id, {
        title: 'JavaScript Async/Await Guide',
      });

      const updatedChat = chatRepo.findById(chat.id);
      expect(updatedChat.title).toBe('JavaScript Async/Await Guide');

      const allChats = chatRepo.findAll({ user_id: userId });
      expect(allChats).toHaveLength(1);
      expect(allChats[0].id).toBe(chat.id);
    });

    it('should handle multiple concurrent chats', () => {
      const chat1 = chatRepo.create({
        user_id: userId,
        title: 'Python Help',
      });

      const chat2 = chatRepo.create({
        user_id: userId,
        title: 'React Questions',
      });

      const chat3 = chatRepo.create({
        user_id: userId,
        title: 'Database Design',
      });

      for (let i = 0; i < 5; i++) {
        db.db.prepare('INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)')
          .run(chat1.id, 'user', `Question ${i}`);
        db.db.prepare('INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)')
          .run(chat2.id, 'user', `Question ${i}`);
        db.db.prepare('INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)')
          .run(chat3.id, 'user', `Question ${i}`);
      }

      const allChats = chatRepo.findAll({ user_id: userId });
      expect(allChats).toHaveLength(3);

      const chat1Messages = db.db.prepare('SELECT * FROM chat_messages WHERE conversation_id = ? AND deleted_at IS NULL')
        .all(chat1.id);
      expect(chat1Messages).toHaveLength(5);
    });

    it('should delete chat with all messages', () => {
      const chat = chatRepo.create({
        user_id: userId,
        title: 'Test Chat',
      });

      for (let i = 0; i < 10; i++) {
        db.db.prepare('INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)')
          .run(chat.id, 'user', `Message ${i}`);
      }

      const messagesBefore = db.db.prepare('SELECT * FROM chat_messages WHERE conversation_id = ? AND deleted_at IS NULL')
        .all(chat.id);
      expect(messagesBefore).toHaveLength(10);

      chatRepo.softDelete(chat.id);

      const deletedChat = chatRepo.findById(chat.id);
      expect(deletedChat).toBeNull();

      const messagesAfter = db.db.prepare('SELECT * FROM chat_messages WHERE conversation_id = ? AND deleted_at IS NULL')
        .all(chat.id);
      expect(messagesAfter).toHaveLength(0);
    });
  });

  describe('Job Tracking Workflow', () => {
    let userId;

    beforeEach(async () => {
      const user = await authService.register({
        username: 'jobseeker',
        password: 'Pass123!',
      });
      userId = user.id;
    });

    it('should complete full job application tracking lifecycle', () => {
      const job = jobRepo.create({
        user_id: userId,
        company: 'Tech Innovations Inc',
        position: 'Senior Software Engineer',
        status: 'applied',
        location: 'Remote',
        salary_range: '$120k-$180k',
        job_description: 'We are looking for an experienced engineer...',
        application_date: new Date().toISOString(),
        notes: 'Applied via LinkedIn',
      });

      expect(job.id).toBeDefined();
      expect(job.stage).toBe('applied');

      jobRepo.update(job.id, {
        status: 'interviewing',
        notes: 'Phone screen scheduled for next Tuesday',
      });

      let updatedJob = jobRepo.findById(job.id);
      expect(updatedJob.stage).toBe('interviewing');
      expect(updatedJob.notes).toBe('Phone screen scheduled for next Tuesday');

      jobRepo.update(job.id, {
        status: 'interviewing',
        notes: 'Technical interview - 3 rounds planned',
      });

      updatedJob = jobRepo.findById(job.id);
      expect(updatedJob.stage).toBe('interviewing');

      jobRepo.update(job.id, {
        status: 'offer',
        notes: 'Received offer! Salary: $150k',
      });

      updatedJob = jobRepo.findById(job.id);
      expect(updatedJob.stage).toBe('offer');
    });

    it('should track multiple job applications simultaneously', () => {
      const jobs = [
        {
          company: 'Company A',
          position: 'Frontend Developer',
          status: 'applied',
        },
        {
          company: 'Company B',
          position: 'Backend Developer',
          status: 'interviewing',
        },
        {
          company: 'Company C',
          position: 'Full Stack Developer',
          status: 'offer',
        },
        {
          company: 'Company D',
          position: 'DevOps Engineer',
          status: 'rejected',
        },
      ];

      jobs.forEach(jobData => {
        jobRepo.create({
          user_id: userId,
          ...jobData,
        });
      });

      const allJobs = jobRepo.findAll({ user_id: userId });
      expect(allJobs).toHaveLength(4);

      const activeJobs = jobRepo.findAll({
        user_id: userId,
        status: ['applied', 'interviewing', 'offer'],
      });
      expect(activeJobs.length).toBeGreaterThanOrEqual(3);

      const interviewingJobs = jobRepo.findAll({
        user_id: userId,
        status: 'interviewing',
      });
      expect(interviewingJobs).toHaveLength(1);
      expect(interviewingJobs[0].company).toBe('Company B');
    });

    it('should maintain job history over time', () => {
      const job = jobRepo.create({
        user_id: userId,
        company: 'Startup XYZ',
        position: 'Lead Engineer',
        status: 'applied',
        application_date: new Date().toISOString(),
      });

      const timeline = [
        { status: 'interviewing', notes: 'Initial call went well' },
        { status: 'interviewing', notes: 'Technical round 1' },
        { status: 'interviewing', notes: 'Technical round 2' },
        { status: 'interviewing', notes: 'Team fit interview' },
        { status: 'offer', notes: 'Offer received!' },
      ];

      timeline.forEach(update => {
        jobRepo.update(job.id, update);
      });

      const finalJob = jobRepo.findById(job.id);
      expect(finalJob.stage).toBe('offer');
      expect(finalJob.notes).toBe('Offer received!');
    });
  });

  describe('Cross-Feature Workflow', () => {
    let userId;

    beforeEach(async () => {
      const user = await authService.register({
        username: 'poweruser',
        password: 'Pass123!',
      });
      userId = user.id;
    });

    it('should support complete user workflow across all features', () => {
      settingsRepo.createOrUpdate({
        user_id: userId,
        theme: 'kairos-dark',
        language: 'en',
        notifications_enabled: 1,
      });

      const chat1 = chatRepo.create({
        user_id: userId,
        title: 'Interview Prep Chat',
      });

      db.db.prepare('INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)')
        .run(chat1.id, 'user', 'Help me prepare for a technical interview');

      const job1 = jobRepo.create({
        user_id: userId,
        company: 'Dream Company',
        position: 'Senior Engineer',
        status: 'interviewing',
        notes: 'Using AI chat for prep',
      });

      const chat2 = chatRepo.create({
        user_id: userId,
        title: 'Resume Writing Help',
      });

      const job2 = jobRepo.create({
        user_id: userId,
        company: 'Another Company',
        position: 'Tech Lead',
        status: 'applied',
      });

      const userChats = chatRepo.findAll({ user_id: userId });
      expect(userChats).toHaveLength(2);

      const userJobs = jobRepo.findAll({ user_id: userId });
      expect(userJobs).toHaveLength(2);

      const userSettings = settingsRepo.getByUserId(userId);
      expect(userSettings.theme).toBe('kairos-dark');

      const totalActivity = userChats.length + userJobs.length;
      expect(totalActivity).toBe(4);
    });

    it('should handle data isolation between users', async () => {
      const user2 = await authService.register({
        username: 'user2',
        password: 'Pass123!',
      });

      chatRepo.create({
        user_id: userId,
        title: 'User 1 Chat',
      });

      chatRepo.create({
        user_id: user2.id,
        title: 'User 2 Chat',
      });

      jobRepo.create({
        user_id: userId,
        company: 'Company A',
        position: 'Engineer',
        status: 'applied',
      });

      jobRepo.create({
        user_id: user2.id,
        company: 'Company B',
        position: 'Developer',
        status: 'applied',
      });

      const user1Chats = chatRepo.findAll({ user_id: userId });
      const user2Chats = chatRepo.findAll({ user_id: user2.id });

      expect(user1Chats).toHaveLength(1);
      expect(user2Chats).toHaveLength(1);
      expect(user1Chats[0].title).toBe('User 1 Chat');
      expect(user2Chats[0].title).toBe('User 2 Chat');

      const user1Jobs = jobRepo.findAll({ user_id: userId });
      const user2Jobs = jobRepo.findAll({ user_id: user2.id });

      expect(user1Jobs).toHaveLength(1);
      expect(user2Jobs).toHaveLength(1);
      expect(user1Jobs[0].company).toBe('Company A');
      expect(user2Jobs[0].company).toBe('Company B');
    });
  });

  describe('Error Recovery and Edge Cases', () => {
    let userId;

    beforeEach(async () => {
      const user = await authService.register({
        username: 'edgecase',
        password: 'Pass123!',
      });
      userId = user.id;
    });

    it('should handle operations on non-existent entities gracefully', async () => {
      expect(await chatRepo.findById('non-existent-id')).toBeNull();
      expect(await jobRepo.findById('non-existent-id')).toBeNull();

      // `update` is async and a SQL UPDATE matching no rows is a no-op, so this
      // does not throw. The contract is that it resolves to null — the caller's
      // signal that nothing was written — rather than inventing a row.
      const updated = await chatRepo.update('non-existent-id', { title: 'New Title' });
      expect(updated).toBeNull();

      // And it must not have created anything.
      expect(await chatRepo.findById('non-existent-id')).toBeNull();
    });

    // Column-name injection is guarded in the real repository layer and covered
    // by tests/base-repository.test.js. These workflows run against the
    // lighter-weight doubles in tests/integration/test-repositories.js.

    it('should prevent orphaned data', () => {
      expect(() => {
        chatRepo.create({
          user_id: 'non-existent-user',
          title: 'Orphaned Chat',
          model_id: 'model-1',
        });
      }).toThrow();

      expect(() => {
        jobRepo.create({
          user_id: 'non-existent-user',
          company: 'Test',
          position: 'Engineer',
          status: 'applied',
        });
      }).toThrow();
    });

    it('should handle concurrent updates correctly', () => {
      const chat = chatRepo.create({
        user_id: userId,
        title: 'Original',
        model_id: 'model-1',
      });

      chatRepo.update(chat.id, { title: 'Update 1' });
      chatRepo.update(chat.id, { title: 'Update 2' });
      chatRepo.update(chat.id, { title: 'Update 3' });

      const finalChat = chatRepo.findById(chat.id);
      expect(finalChat.title).toBe('Update 3');
    });
  });
});

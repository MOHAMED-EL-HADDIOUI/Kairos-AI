/**
 * Unit Tests for Authentication Service
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'path';
import fs from 'fs';
import os from 'os';

// Mock Electron modules
vi.mock('electron', () => ({
  app: {
    getPath: () => path.join(os.tmpdir(), 'kairos-test'),
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (str) => Buffer.from(str, 'utf-8'),
    decryptString: (buf) => buf.toString('utf-8'),
  },
}));

// Mock bcryptjs
vi.mock('bcryptjs', () => ({
  hash: vi.fn((password) => Promise.resolve(`hashed_${password}`)),
  compare: vi.fn((password, hash) => Promise.resolve(hash === `hashed_${password}`)),
}));

const bcrypt = await import('bcryptjs');

// Import modules after mocks
const AuthService = (await import('../src/main/auth.js')).default;
const KairosDatabase = (await import('../src/database/database.js')).default;

describe('AuthService', () => {
  let authService;
  let db;
  const testDbPath = path.join(os.tmpdir(), 'kairos-test', 'test-auth.db');

  beforeEach(async () => {
    // Clean up test database
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }

    // Create fresh database and auth service
    db = new KairosDatabase(testDbPath);
    db.init();
    authService = new AuthService(db);
  });

  afterEach(() => {
    // Clean up
    if (db) {
      db.close();
    }
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('User Creation', () => {
    it('should create a user without password', async () => {
      const result = await authService.createUser('testuser', null);

      expect(result.success).toBe(true);
      expect(result.userId).toBeDefined();
      expect(typeof result.userId).toBe('number');
    });

    it('should create a user with password', async () => {
      const result = await authService.createUser('testuser', 'password123');

      expect(result.success).toBe(true);
      expect(result.userId).toBeDefined();
      expect(bcrypt.hash).toHaveBeenCalledWith('password123', 10);
    });

    it('should reject username shorter than 3 characters', async () => {
      const result = await authService.createUser('ab', null);

      expect(result.success).toBe(false);
      expect(result.error).toContain('3-20 characters');
    });

    it('should reject username longer than 20 characters', async () => {
      const result = await authService.createUser('a'.repeat(21), null);

      expect(result.success).toBe(false);
      expect(result.error).toContain('3-20 characters');
    });

    it('should reject username with invalid characters', async () => {
      const result = await authService.createUser('test@user', null);

      expect(result.success).toBe(false);
      expect(result.error).toContain('letters, numbers, and underscores');
    });

    it('should reject password shorter than 8 characters', async () => {
      const result = await authService.createUser('testuser', 'short');

      expect(result.success).toBe(false);
      expect(result.error).toContain('at least 8 characters');
    });

    it('should reject duplicate username', async () => {
      await authService.createUser('testuser', null);
      const result = await authService.createUser('testuser', null);

      expect(result.success).toBe(false);
      expect(result.error).toContain('already exists');
    });

    it('should create user settings on user creation', async () => {
      const result = await authService.createUser('testuser', null);

      const settings = await db.query(
        'SELECT * FROM user_settings WHERE user_id = ?',
        [result.userId]
      );

      expect(settings.rows.length).toBe(1);
      expect(settings.rows[0].model).toBe('meta/llama-3.1-70b-instruct');
      expect(settings.rows[0].theme).toBe('kairos-dark');
    });
  });

  describe('User Validation', () => {
    it('should validate user without password', async () => {
      await authService.createUser('testuser', null);
      const user = await authService.validateUser('testuser', null);

      expect(user).toBeDefined();
      expect(user.username).toBe('testuser');
    });

    it('should validate user with correct password', async () => {
      await authService.createUser('testuser', 'password123');
      const user = await authService.validateUser('testuser', 'password123');

      expect(user).toBeDefined();
      expect(user.username).toBe('testuser');
      expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hashed_password123');
    });

    it('should reject user with incorrect password', async () => {
      await authService.createUser('testuser', 'password123');
      const user = await authService.validateUser('testuser', 'wrongpassword');

      expect(user).toBeNull();
    });

    it('should reject non-existent user', async () => {
      const user = await authService.validateUser('nonexistent', null);

      expect(user).toBeNull();
    });

    it('should update last_login on successful validation', async () => {
      const createResult = await authService.createUser('testuser', null);
      
      // Wait a moment to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 1100));
      
      await authService.validateUser('testuser', null);

      const userResult = await db.query(
        'SELECT last_login FROM users WHERE id = ?',
        [createResult.userId]
      );

      expect(userResult.rows[0].last_login).toBeDefined();
      expect(userResult.rows[0].last_login).toBeGreaterThan(0);
    });
  });

  describe('Session Management', () => {
    it('should set session for a window', () => {
      authService.setSession(1, 100, 'testuser');
      const session = authService.getSession(1);

      expect(session).toBeDefined();
      expect(session.id).toBe(100);
      expect(session.username).toBe('testuser');
      expect(session.created_at).toBeDefined();
    });

    it('should get session for a window', () => {
      authService.setSession(1, 100, 'testuser');
      const session = authService.getSession(1);

      expect(session.id).toBe(100);
    });

    it('should return null for non-existent session', () => {
      const session = authService.getSession(999);

      expect(session).toBeNull();
    });

    it('should clear session for a window', () => {
      authService.setSession(1, 100, 'testuser');
      authService.clearSession(1);
      const session = authService.getSession(1);

      expect(session).toBeNull();
    });

    it('should clear all sessions', () => {
      authService.setSession(1, 100, 'user1');
      authService.setSession(2, 101, 'user2');
      authService.clearAllSessions();

      expect(authService.getSession(1)).toBeNull();
      expect(authService.getSession(2)).toBeNull();
    });
  });

  describe('User Listing', () => {
    it('should list all active users', async () => {
      await authService.createUser('user1', null);
      await authService.createUser('user2', 'password');
      
      const users = await authService.listUsers();

      expect(users.length).toBeGreaterThanOrEqual(2);
      expect(users.find(u => u.username === 'user1')).toBeDefined();
      expect(users.find(u => u.username === 'user2')).toBeDefined();
    });

    it('should indicate if user has password', async () => {
      await authService.createUser('user1', null);
      await authService.createUser('user2', 'password');
      
      const users = await authService.listUsers();

      const user1 = users.find(u => u.username === 'user1');
      const user2 = users.find(u => u.username === 'user2');

      expect(user1.has_password).toBe(false);
      expect(user2.has_password).toBe(true);
    });

    it('should not expose password hashes', async () => {
      await authService.createUser('testuser', 'password');
      const users = await authService.listUsers();

      expect(users[0]).not.toHaveProperty('password_hash');
    });
  });

  describe('User Deletion', () => {
    it('should delete a user', async () => {
      const result1 = await authService.createUser('user1', null);
      await authService.createUser('user2', null);
      
      const deleteResult = await authService.deleteUser(result1.userId);

      expect(deleteResult.success).toBe(true);

      const users = await authService.listUsers();
      expect(users.find(u => u.id === result1.userId)).toBeUndefined();
    });

    it('should not delete the last user', async () => {
      const result = await authService.createUser('lastuser', null);
      const deleteResult = await authService.deleteUser(result.userId);

      expect(deleteResult.success).toBe(false);
      expect(deleteResult.error).toContain('last user');
    });

    it('should clear sessions when deleting user', async () => {
      const result = await authService.createUser('user1', null);
      await authService.createUser('user2', null);
      
      authService.setSession(1, result.userId, 'user1');
      await authService.deleteUser(result.userId);

      expect(authService.getSession(1)).toBeNull();
    });
  });

  describe('Password Update', () => {
    it('should update user password', async () => {
      const result = await authService.createUser('testuser', 'oldpassword');
      
      const updateResult = await authService.updatePassword(result.userId, 'newpassword');

      expect(updateResult.success).toBe(true);
      expect(bcrypt.hash).toHaveBeenCalledWith('newpassword', 10);
    });

    it('should remove password when set to null', async () => {
      const result = await authService.createUser('testuser', 'password');
      
      await authService.updatePassword(result.userId, null);

      const userResult = await db.query(
        'SELECT password_hash FROM users WHERE id = ?',
        [result.userId]
      );

      expect(userResult.rows[0].password_hash).toBeNull();
    });

    it('should reject password shorter than 8 characters', async () => {
      const result = await authService.createUser('testuser', null);
      
      const updateResult = await authService.updatePassword(result.userId, 'short');

      expect(updateResult.success).toBe(false);
      expect(updateResult.error).toContain('at least 8 characters');
    });
  });

  describe('API Key Management', () => {
    it('should set encrypted API key', async () => {
      const result = await authService.createUser('testuser', null);
      
      const setResult = await authService.setUserApiKey(result.userId, 'nvapi-test-key-123');

      expect(setResult.success).toBe(true);
    });

    it('should get decrypted API key', async () => {
      const result = await authService.createUser('testuser', null);
      await authService.setUserApiKey(result.userId, 'nvapi-test-key-123');
      
      const apiKey = await authService.getUserApiKey(result.userId);

      expect(apiKey).toBe('nvapi-test-key-123');
    });

    it('should return null for non-existent API key', async () => {
      const result = await authService.createUser('testuser', null);
      
      const apiKey = await authService.getUserApiKey(result.userId);

      expect(apiKey).toBeNull();
    });

    it('should store API key encrypted', async () => {
      const result = await authService.createUser('testuser', null);
      await authService.setUserApiKey(result.userId, 'nvapi-test-key-123');

      const settingsResult = await db.query(
        'SELECT api_key_encrypted FROM user_settings WHERE user_id = ?',
        [result.userId]
      );

      expect(settingsResult.rows[0].api_key_encrypted).toBeDefined();
      expect(settingsResult.rows[0].api_key_encrypted).not.toBe('nvapi-test-key-123');
    });
  });
});

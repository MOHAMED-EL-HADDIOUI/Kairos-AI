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
    getPath: () => path.join(os.tmpdir(), 'kairos-test-' + process.pid),
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (str) => Buffer.from(str, 'utf-8'),
    decryptString: (buf) => buf.toString('utf-8'),
  },
}));

// bcryptjs is deliberately NOT mocked. `src/main/auth.js` is CommonJS and pulls
// it in with `require('bcryptjs')`, which Vitest's ESM `vi.mock` factory never
// intercepted â€” the assertions were passing a mock that the service never
// touched, so they proved nothing and eventually failed outright. Running the
// real implementation verifies what actually matters: that stored hashes are
// genuine bcrypt hashes and that verification accepts only the right password.

// Import modules after mocks
const AuthService = (await import('../src/main/auth.js')).default;
const KairosDatabase = (await import('../src/database/database.js')).default;

describe('AuthService', () => {
  let authService;
  let db;
  const testDbPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'test-auth.db');

  beforeEach(async () => {
    // Clean up test database
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }

    // Create fresh database and auth service
    db = new KairosDatabase(testDbPath);
    db.init();

    // Inject mock safeStorage
    const mockSafeStorage = {
      isEncryptionAvailable: () => true,
      encryptString: (str) => Buffer.from(str, 'utf-8'),
      decryptString: (buf) => buf.toString('utf-8'),
    };

    authService = new AuthService(db, mockSafeStorage);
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
      const result = await authService.createUser('testuser', 'Password123!');

      expect(result.success).toBe(true);
      expect(result.userId).toBeDefined();

      // The password must be stored as a real bcrypt hash, never in the clear.
      const stored = await db.query('SELECT password_hash FROM users WHERE id = ?', [
        result.userId,
      ]);
      const hash = stored.rows[0].password_hash;
      expect(hash).toMatch(/^\$2[aby]\$\d{2}\$/);
      expect(hash).not.toContain('Password123!');
    });

    it('should reject a password with no uppercase letter', async () => {
      const result = await authService.createUser('testuser', 'password123');

      expect(result.success).toBe(false);
      expect(result.error).toContain('uppercase');
    });

    it('should reject a password with no number or symbol', async () => {
      const result = await authService.createUser('testuser', 'Passwordonly');

      expect(result.success).toBe(false);
      expect(result.error).toContain('number or symbol');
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
      await authService.createUser('testuser', 'Password123!');
      const user = await authService.validateUser('testuser', 'Password123!');

      expect(user).toBeDefined();
      expect(user.username).toBe('testuser');
    });

    it('should reject a password that only differs in case', async () => {
      await authService.createUser('testuser', 'Password123!');

      expect(await authService.validateUser('testuser', 'password123!')).toBeNull();
      expect(await authService.validateUser('testuser', 'PASSWORD123!')).toBeNull();
    });

    it('should reject a null password for a password-protected user', async () => {
      await authService.createUser('testuser', 'Password123!');

      expect(await authService.validateUser('testuser', null)).toBeNull();
    });

    it('should reject an empty-string password for a password-protected user', async () => {
      await authService.createUser('testuser', 'Password123!');

      expect(await authService.validateUser('testuser', '')).toBeNull();
      expect(await authService.validateUser('testuser', '   ')).toBeNull();
    });

    it('should reject user with incorrect password', async () => {
      await authService.createUser('testuser', 'Password123!');
      const user = await authService.validateUser('testuser', 'Wrongpassword1!');

      expect(user).toBeNull();
    });

    it('should reject non-existent user', async () => {
      const user = await authService.validateUser('nonexistent', null);

      expect(user).toBeNull();
    });

    it('should update last_login on successful validation', async () => {
      const createResult = await authService.createUser('testuser', null);

      const before = await db.query('SELECT last_login FROM users WHERE id = ?', [
        createResult.userId,
      ]);
      expect(before.rows[0].last_login).toBeNull();

      await authService.validateUser('testuser', null);

      const userResult = await db.query('SELECT last_login FROM users WHERE id = ?', [
        createResult.userId,
      ]);

      expect(userResult.rows[0].last_login).toBeGreaterThan(0);
    });

    it('should update last_login for a password login too', async () => {
      const createResult = await authService.createUser('testuser', 'Password123!');
      await authService.validateUser('testuser', 'Password123!');

      const userResult = await db.query('SELECT last_login FROM users WHERE id = ?', [
        createResult.userId,
      ]);

      expect(userResult.rows[0].last_login).toBeGreaterThan(0);
    });

    it('should not update last_login on a failed validation', async () => {
      const createResult = await authService.createUser('testuser', 'Password123!');
      await authService.validateUser('testuser', 'Wrongpassword1!');

      const userResult = await db.query('SELECT last_login FROM users WHERE id = ?', [
        createResult.userId,
      ]);

      expect(userResult.rows[0].last_login).toBeNull();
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
      await authService.createUser('user2', 'Password1!');

      const users = await authService.listUsers();

      expect(users.length).toBeGreaterThanOrEqual(2);
      expect(users.find(u => u.username === 'user1')).toBeDefined();
      expect(users.find(u => u.username === 'user2')).toBeDefined();
    });

    it('should indicate if user has password', async () => {
      await authService.createUser('user1', null);
      await authService.createUser('user2', 'Password1!');

      const users = await authService.listUsers();

      const user1 = users.find(u => u.username === 'user1');
      const user2 = users.find(u => u.username === 'user2');

      expect(user1.has_password).toBe(false);
      expect(user2.has_password).toBe(true);
    });

    it('should not expose password hashes', async () => {
      await authService.createUser('testuser', 'Password1!');
      const users = await authService.listUsers();

      expect(users.length).toBeGreaterThan(0);
      for (const user of users) {
        expect(user).not.toHaveProperty('password_hash');
      }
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
      // schema.sql seeds a `default` user (id=1), so the account just created is
      // not on its own. Delete down to a single account first, then assert the
      // guard actually refuses to remove it.
      const result = await authService.createUser('lastuser', null);
      expect((await authService.deleteUser(result.userId)).success).toBe(true);

      const remaining = await authService.listUsers();
      expect(remaining).toHaveLength(1);

      const deleteResult = await authService.deleteUser(remaining[0].id);

      expect(deleteResult.success).toBe(false);
      expect(deleteResult.error).toContain('last user');
      expect(await authService.listUsers()).toHaveLength(1);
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
      const result = await authService.createUser('testuser', 'Oldpassword1!');

      const updateResult = await authService.updatePassword(result.userId, 'Newpassword1!');

      expect(updateResult.success).toBe(true);

      // The new password works and the old one no longer does.
      expect(await authService.validateUser('testuser', 'Newpassword1!')).toBeTruthy();
      expect(await authService.validateUser('testuser', 'Oldpassword1!')).toBeNull();
    });

    it('should reject a replacement password that fails the complexity rules', async () => {
      const result = await authService.createUser('testuser', 'Oldpassword1!');

      expect((await authService.updatePassword(result.userId, 'newpassword1')).error).toContain(
        'uppercase'
      );
      expect((await authService.updatePassword(result.userId, 'Newpassword')).error).toContain(
        'number or symbol'
      );

      // The original password must survive a rejected update.
      expect(await authService.validateUser('testuser', 'Oldpassword1!')).toBeTruthy();
    });

    it('should remove password when set to null', async () => {
      const result = await authService.createUser('testuser', 'Password1!');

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

  describe('Profile Update', () => {
    it('should update display name and email', async () => {
      const result = await authService.createUser('profile_user');

      const updateResult = await authService.updateProfile(result.userId, {
        fullName: 'Jane Doe',
        email: 'jane@example.com',
      });

      expect(updateResult.success).toBe(true);
      expect(updateResult.user.full_name).toBe('Jane Doe');
      expect(updateResult.user.email).toBe('jane@example.com');
      expect(updateResult.user.username).toBe('profile_user');
    });

    it('should rename a user to a unique username', async () => {
      const result = await authService.createUser('rename_user');

      const updateResult = await authService.updateProfile(result.userId, {
        username: 'renamed_user',
      });

      expect(updateResult.success).toBe(true);
      expect(updateResult.user.username).toBe('renamed_user');
      expect(await authService.validateUser('renamed_user')).toBeTruthy();
    });

    it('should reject a username that already belongs to another user', async () => {
      await authService.createUser('taken_user');
      const result = await authService.createUser('other_user');

      const updateResult = await authService.updateProfile(result.userId, {
        username: 'taken_user',
      });

      expect(updateResult.success).toBe(false);
      expect(updateResult.error).toContain('already exists');
    });

    it('should reject an invalid email', async () => {
      const result = await authService.createUser('email_user');

      const updateResult = await authService.updateProfile(result.userId, {
        email: 'not-an-email',
      });

      expect(updateResult.success).toBe(false);
      expect(updateResult.error).toContain('valid email');
    });

    it('should reject an invalid username and preserve the original', async () => {
      const result = await authService.createUser('valid_user');

      expect((await authService.updateProfile(result.userId, { username: 'x' })).error).toContain(
        '3-20'
      );
      expect((await authService.updateProfile(result.userId, { username: 'bad name' })).error).toContain(
        'letters, numbers'
      );

      const user = await authService.getUserById(result.userId);
      expect(user.username).toBe('valid_user');
    });

    it('should return an error when no fields are provided', async () => {
      const result = await authService.createUser('noop_user');

      const updateResult = await authService.updateProfile(result.userId, {});

      expect(updateResult.success).toBe(false);
      expect(updateResult.error).toContain('No profile fields');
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

  describe('Login brute-force protection', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should not lock before the failure threshold', () => {
      for (let i = 0; i < authService.LOGIN_MAX_FAILURES - 1; i++) {
        authService.recordLoginFailure(1, 'alice');
      }

      expect(authService.getLoginLock(1, 'alice')).toEqual({ locked: false, retryAfterSeconds: 0 });
    });

    it('should lock after LOGIN_MAX_FAILURES failures and report retry time', () => {
      for (let i = 0; i < authService.LOGIN_MAX_FAILURES; i++) {
        authService.recordLoginFailure(1, 'alice');
      }

      const lock = authService.getLoginLock(1, 'alice');
      expect(lock.locked).toBe(true);
      expect(lock.retryAfterSeconds).toBeGreaterThan(0);
      expect(lock.retryAfterSeconds).toBeLessThanOrEqual(Math.ceil(authService.LOGIN_LOCK_MS / 1000));
    });

    it('should auto-unlock after the lock duration expires', () => {
      for (let i = 0; i < authService.LOGIN_MAX_FAILURES; i++) {
        authService.recordLoginFailure(1, 'alice');
      }
      expect(authService.getLoginLock(1, 'alice').locked).toBe(true);

      vi.setSystemTime(new Date('2026-01-01T00:01:01Z')); // 61s later
      expect(authService.getLoginLock(1, 'alice')).toEqual({ locked: false, retryAfterSeconds: 0 });
    });

    it('should reset the failure counter after a successful login', () => {
      for (let i = 0; i < authService.LOGIN_MAX_FAILURES; i++) {
        authService.recordLoginFailure(1, 'alice');
      }
      expect(authService.getLoginLock(1, 'alice').locked).toBe(true);

      authService.clearLoginFailures(1, 'alice');
      expect(authService.getLoginLock(1, 'alice')).toEqual({ locked: false, retryAfterSeconds: 0 });
    });

    it('should restart counting when the sliding window ages out', () => {
      for (let i = 0; i < authService.LOGIN_MAX_FAILURES; i++) {
        authService.recordLoginFailure(1, 'alice');
      }
      expect(authService.getLoginLock(1, 'alice').locked).toBe(true);

      // Window (60s) aged out, lock expired â€” next failure restarts counting
      vi.setSystemTime(new Date('2026-01-01T00:02:01Z'));
      authService.recordLoginFailure(1, 'alice');
      expect(authService.getLoginLock(1, 'alice')).toEqual({ locked: false, retryAfterSeconds: 0 });
    });

    it('should isolate lockouts per (window, username) pair', () => {
      for (let i = 0; i < authService.LOGIN_MAX_FAILURES; i++) {
        authService.recordLoginFailure(1, 'alice');
      }
      expect(authService.getLoginLock(1, 'alice').locked).toBe(true);

      // Same user, different window â€” not locked
      expect(authService.getLoginLock(2, 'alice').locked).toBe(false);
      // Same window, different user â€” not locked
      expect(authService.getLoginLock(1, 'bob').locked).toBe(false);

      // Username matching is case-insensitive
      expect(authService.getLoginLock(1, 'ALICE').locked).toBe(true);
      expect(authService.getLoginLock(1, 'ALICE').retryAfterSeconds).toBeGreaterThan(0);
    });
  });
});

/**
 * Tests for RateLimiter Service
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'path';
import { fileURLToPath } from 'url';
import os from 'os';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RateLimiter = require(path.join(__dirname, '..', 'src', 'main', 'rate-limiter.js'));
const KairosDatabase = require(path.join(__dirname, '..', 'src', 'database', 'database.js'));

describe('RateLimiter', () => {
  let db;
  let rateLimiter;
  const testDbPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'test-rate-limiter.db');

  beforeEach(async () => {
    // Ensure test directory exists
    const testDir = path.dirname(testDbPath);
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }

    // Initialize database
    db = new KairosDatabase(testDbPath);
    await db.init();

    // Initialize rate limiter
    rateLimiter = new RateLimiter(db);
  });

  afterEach(async () => {
    if (db) {
      await db.close();
    }

    // Clean up test database
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('Rate Limit Checking', () => {
    it('should allow request under limit', async () => {
      const result = await rateLimiter.checkLimit(1, 'chat');
      
      expect(result.allowed).toBe(true);
    });

    it('should enforce per-minute limit', async () => {
      const userId = 1;
      const limit = rateLimiter.limits.perMinute;

      // Record usage up to limit
      for (let i = 0; i < limit; i++) {
        await rateLimiter.recordUsage(userId, 'chat');
      }

      // Next request should be denied
      const result = await rateLimiter.checkLimit(userId, 'chat');
      
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('per minute');
      expect(result.window).toBe('minute');
      expect(result.current).toBe(limit);
    });

    it('should enforce per-hour limit', async () => {
      const userId = 1;
      
      // Set a very low minute limit to bypass it
      rateLimiter.updateLimits({ perMinute: 1000 });
      
      // Record usage up to hour limit
      const hourLimit = rateLimiter.limits.perHour;
      for (let i = 0; i < hourLimit; i++) {
        await rateLimiter.recordUsage(userId, 'chat');
      }

      // Next request should be denied
      const result = await rateLimiter.checkLimit(userId, 'chat');
      
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('per hour');
      expect(result.window).toBe('hour');
    });

    it('should calculate retry-after correctly', async () => {
      const userId = 1;
      const limit = rateLimiter.limits.perMinute;

      // Record usage up to limit
      for (let i = 0; i < limit; i++) {
        await rateLimiter.recordUsage(userId, 'chat');
      }

      // Check retry-after
      const result = await rateLimiter.checkLimit(userId, 'chat');
      
      expect(result.allowed).toBe(false);
      expect(result.retryAfter).toBeGreaterThan(0);
      expect(result.retryAfter).toBeLessThanOrEqual(60); // Max 60 seconds for minute window
    });

    it('should allow request after window expires', async () => {
      const userId = 1;
      
      // Override window to 100ms for testing
      rateLimiter.windows.minute = 100;
      const limit = rateLimiter.limits.perMinute;

      // Fill up the limit
      for (let i = 0; i < limit; i++) {
        await rateLimiter.recordUsage(userId, 'chat');
      }

      // Should be denied
      let result = await rateLimiter.checkLimit(userId, 'chat');
      expect(result.allowed).toBe(false);

      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 150));

      // Should be allowed now
      result = await rateLimiter.checkLimit(userId, 'chat');
      expect(result.allowed).toBe(true);
    });

    it('should track different users separately', async () => {
      const user1 = 1;
      const user2 = 2;
      const limit = rateLimiter.limits.perMinute;

      // Fill up limit for user 1
      for (let i = 0; i < limit; i++) {
        await rateLimiter.recordUsage(user1, 'chat');
      }

      // User 1 should be denied
      const result1 = await rateLimiter.checkLimit(user1, 'chat');
      expect(result1.allowed).toBe(false);

      // User 2 should still be allowed
      const result2 = await rateLimiter.checkLimit(user2, 'chat');
      expect(result2.allowed).toBe(true);
    });
  });

  describe('Usage Recording', () => {
    it('should record usage successfully', async () => {
      const result = await rateLimiter.recordUsage(1, 'chat');
      
      expect(result.success).toBe(true);
    });

    it('should increment usage count', async () => {
      const userId = 1;

      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');

      const count = await rateLimiter.getUsageCount(userId, rateLimiter.windows.minute);
      expect(count).toBe(3);
    });

    it('should store operation name', async () => {
      const userId = 1;

      await rateLimiter.recordUsage(userId, 'cvGeneration');
      await rateLimiter.recordUsage(userId, 'chat');

      const stats = await rateLimiter.getStats(userId);
      expect(stats.byOperation).toHaveLength(2);
      expect(stats.byOperation.some(op => op.operation === 'cvGeneration')).toBe(true);
      expect(stats.byOperation.some(op => op.operation === 'chat')).toBe(true);
    });
  });

  describe('Statistics', () => {
    it('should get usage statistics', async () => {
      const userId = 1;

      // Record some usage
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'cvGeneration');

      const stats = await rateLimiter.getStats(userId);

      expect(stats.minute).toBe(3);
      expect(stats.hour).toBe(3);
      expect(stats.day).toBe(3);
      expect(stats.byOperation).toHaveLength(2);
    });

    it('should calculate remaining requests', async () => {
      const userId = 1;
      const limit = rateLimiter.limits.perMinute;

      // Use 3 requests
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');

      const stats = await rateLimiter.getStats(userId);

      expect(stats.remaining.minute).toBe(limit - 3);
    });

    it('should calculate percent used', async () => {
      const userId = 1;
      const limit = rateLimiter.limits.perMinute;

      // Use half the limit
      const halfLimit = Math.floor(limit / 2);
      for (let i = 0; i < halfLimit; i++) {
        await rateLimiter.recordUsage(userId, 'chat');
      }

      const stats = await rateLimiter.getStats(userId);

      expect(stats.percentUsed.minute).toBeGreaterThanOrEqual(40);
      expect(stats.percentUsed.minute).toBeLessThanOrEqual(60);
    });

    it('should group usage by operation', async () => {
      const userId = 1;

      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'cvGeneration');

      const stats = await rateLimiter.getStats(userId);

      const chatOp = stats.byOperation.find(op => op.operation === 'chat');
      const cvOp = stats.byOperation.find(op => op.operation === 'cvGeneration');

      expect(chatOp.count).toBe(2);
      expect(cvOp.count).toBe(1);
    });
  });

  describe('Cleanup', () => {
    it('should cleanup old records', async () => {
      const userId = 1;

      // Record some usage
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');

      // Manually insert old record (31 days ago)
      const oldTimestamp = Date.now() - (31 * 24 * 60 * 60 * 1000);
      await db.run(`
        INSERT INTO rate_limit_usage (user_id, operation, timestamp)
        VALUES (?, ?, ?)
      `, [userId, 'chat', oldTimestamp]);

      // Run cleanup
      await rateLimiter.cleanupOldRecords();

      // Old record should be deleted
      const result = await db.query(`
        SELECT COUNT(*) as count FROM rate_limit_usage WHERE timestamp < ?
      `, [Date.now() - (30 * 24 * 60 * 60 * 1000)]);

      expect(result.rows[0].count).toBe(0);
    });
  });

  describe('Limit Configuration', () => {
    it('should update limits', () => {
      const newLimits = {
        perMinute: 20,
        perHour: 200,
        perDay: 1000
      };

      rateLimiter.updateLimits(newLimits);

      const limits = rateLimiter.getLimits();
      expect(limits.perMinute).toBe(20);
      expect(limits.perHour).toBe(200);
      expect(limits.perDay).toBe(1000);
    });

    it('should get current limits', () => {
      const limits = rateLimiter.getLimits();

      expect(limits).toHaveProperty('perMinute');
      expect(limits).toHaveProperty('perHour');
      expect(limits).toHaveProperty('perDay');
      expect(limits).toHaveProperty('perMonth');
    });

    it('should partially update limits', () => {
      rateLimiter.updateLimits({ perMinute: 25 });

      const limits = rateLimiter.getLimits();
      expect(limits.perMinute).toBe(25);
      expect(limits.perHour).toBe(100); // Should remain unchanged
    });
  });

  describe('Reset Limits', () => {
    it('should reset user limits', async () => {
      const userId = 1;

      // Record some usage
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');
      await rateLimiter.recordUsage(userId, 'chat');

      // Verify usage recorded
      let stats = await rateLimiter.getStats(userId);
      expect(stats.minute).toBe(3);

      // Reset limits
      await rateLimiter.resetLimits(userId);

      // Usage should be zero
      stats = await rateLimiter.getStats(userId);
      expect(stats.minute).toBe(0);
    });
  });

  describe('Error Handling', () => {
    it('should fail-safe deny on error', async () => {
      // Mock database query to throw error
      vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('Database error'));

      const result = await rateLimiter.checkLimit(1, 'chat');

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('failed');

      vi.restoreAllMocks();
    });

    it('should handle recording errors gracefully', async () => {
      // Mock database run to throw error
      vi.spyOn(db, 'run').mockRejectedValueOnce(new Error('Database error'));

      const result = await rateLimiter.recordUsage(1, 'chat');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();

      vi.restoreAllMocks();
    });
  });
});

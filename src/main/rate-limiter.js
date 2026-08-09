/**
 * Kairos AI — Rate Limiter Service
 * Token bucket algorithm with sliding window for API rate limiting
 */

class RateLimiter {
  constructor(database) {
    this.db = database;

    // Default rate limits (requests per time window)
    this.limits = {
      perMinute: 10,
      perHour: 100,
      perDay: 500,
      perMonth: 10000,
    };

    // Time windows in milliseconds
    this.windows = {
      minute: 60 * 1000,
      hour: 60 * 60 * 1000,
      day: 24 * 60 * 60 * 1000,
      month: 30 * 24 * 60 * 60 * 1000,
    };
  }

  /**
   * Check if request is allowed under rate limits
   * @param {number} userId - User ID
   * @param {string} _operation - Operation name (chat, cvGeneration, etc.)
   * @returns {Promise<Object>} { allowed, reason?, retryAfter? }
   */
  async checkLimit(userId, _operation = 'general') {
    try {
      const now = Date.now();

      // Check each time window
      const checks = [
        {
          key: 'minute',
          limit: this.limits.perMinute,
          window: this.windows.minute,
        },
        {
          key: 'hour',
          limit: this.limits.perHour,
          window: this.windows.hour,
        },
        {
          key: 'day',
          limit: this.limits.perDay,
          window: this.windows.day,
        },
      ];

      for (const check of checks) {
        const count = await this.getUsageCount(userId, check.window, now);

        if (count >= check.limit) {
          const retryAfter = await this.calculateRetryAfter(userId, check.window, check.limit, now);

          return {
            allowed: false,
            reason: `Rate limit exceeded: ${count}/${check.limit} requests per ${check.key}`,
            window: check.key,
            current: count,
            limit: check.limit,
            retryAfter: retryAfter,
          };
        }
      }

      return { allowed: true };
    } catch (error) {
      console.error('[RateLimiter] Error checking limit:', error);
      // Fail-safe: deny on error
      return {
        allowed: false,
        reason: 'Rate limit check failed',
        error: error.message,
      };
    }
  }

  /**
   * Get usage count within a time window
   * @private
   */
  async getUsageCount(userId, windowMs, currentTime = Date.now()) {
    const cutoff = currentTime - windowMs;

    const result = await this.db.query(
      `
      SELECT COUNT(*) as count
      FROM rate_limit_usage
      WHERE user_id = ? AND timestamp > ?
    `,
      [userId, cutoff]
    );

    return result.rows[0]?.count || 0;
  }

  /**
   * Calculate when user can retry
   * @private
   */
  async calculateRetryAfter(userId, windowMs, limit, currentTime = Date.now()) {
    try {
      const cutoff = currentTime - windowMs;

      // Get the oldest request in the current window
      const result = await this.db.query(
        `
        SELECT timestamp 
        FROM rate_limit_usage 
        WHERE user_id = ? AND timestamp > ?
        ORDER BY timestamp ASC 
        LIMIT 1
      `,
        [userId, cutoff]
      );

      if (result.rows.length === 0) {
        return 0;
      }

      // Time until oldest request expires
      const oldestTimestamp = result.rows[0].timestamp;
      const expiresAt = oldestTimestamp + windowMs;
      const retryAfter = Math.max(0, expiresAt - currentTime);

      return Math.ceil(retryAfter / 1000); // Return seconds
    } catch (error) {
      console.error('[RateLimiter] Error calculating retry-after:', error);
      return 60; // Default: retry after 1 minute
    }
  }

  /**
   * Record API usage
   * @param {number} userId - User ID
   * @param {string} operation - Operation name
   * @returns {Promise<Object>} { success }
   */
  async recordUsage(userId, operation = 'general') {
    try {
      const timestamp = Date.now();

      await this.db.run(
        `
        INSERT INTO rate_limit_usage (user_id, operation, timestamp)
        VALUES (?, ?, ?)
      `,
        [userId, operation, timestamp]
      );

      // Cleanup old records periodically (10% chance)
      if (Math.random() < 0.1) {
        this.cleanupOldRecords().catch((err) => {
          console.error('[RateLimiter] Cleanup failed:', err);
        });
      }

      return { success: true };
    } catch (error) {
      console.error('[RateLimiter] Error recording usage:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get usage statistics for a user
   * @param {number} userId - User ID
   * @returns {Promise<Object>} Usage statistics
   */
  async getStats(userId) {
    try {
      const now = Date.now();

      const stats = {
        minute: await this.getUsageCount(userId, this.windows.minute, now),
        hour: await this.getUsageCount(userId, this.windows.hour, now),
        day: await this.getUsageCount(userId, this.windows.day, now),
        month: await this.getUsageCount(userId, this.windows.month, now),
      };

      // Get usage by operation (last 24 hours)
      const dayAgo = now - this.windows.day;
      const byOperation = await this.db.query(
        `
        SELECT operation, COUNT(*) as count
        FROM rate_limit_usage
        WHERE user_id = ? AND timestamp > ?
        GROUP BY operation
        ORDER BY count DESC
      `,
        [userId, dayAgo]
      );

      stats.byOperation = byOperation.rows || [];

      // Calculate remaining requests
      stats.remaining = {
        minute: Math.max(0, this.limits.perMinute - stats.minute),
        hour: Math.max(0, this.limits.perHour - stats.hour),
        day: Math.max(0, this.limits.perDay - stats.day),
      };

      // Calculate percentages
      stats.percentUsed = {
        minute: Math.round((stats.minute / this.limits.perMinute) * 100),
        hour: Math.round((stats.hour / this.limits.perHour) * 100),
        day: Math.round((stats.day / this.limits.perDay) * 100),
      };

      return stats;
    } catch (error) {
      console.error('[RateLimiter] Error getting stats:', error);
      return {
        minute: 0,
        hour: 0,
        day: 0,
        month: 0,
        byOperation: [],
        remaining: {
          minute: this.limits.perMinute,
          hour: this.limits.perHour,
          day: this.limits.perDay,
        },
        percentUsed: { minute: 0, hour: 0, day: 0 },
      };
    }
  }

  /**
   * Cleanup old usage records (older than 30 days)
   * @private
   */
  async cleanupOldRecords() {
    try {
      const cutoff = Date.now() - this.windows.month;

      const result = await this.db.run(
        `
        DELETE FROM rate_limit_usage 
        WHERE timestamp < ?
      `,
        [cutoff]
      );

      if (result.changes > 0) {
        console.log(`[RateLimiter] Cleaned up ${result.changes} old usage records`);
      }
    } catch (error) {
      console.error('[RateLimiter] Cleanup error:', error);
    }
  }

  /**
   * Reset rate limits for a user (admin function)
   * @param {number} userId - User ID
   */
  async resetLimits(userId) {
    try {
      await this.db.run(
        `
        DELETE FROM rate_limit_usage 
        WHERE user_id = ?
      `,
        [userId]
      );

      console.log(`[RateLimiter] Reset limits for user ${userId}`);
      return { success: true };
    } catch (error) {
      console.error('[RateLimiter] Error resetting limits:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Update rate limit configuration
   * @param {Object} newLimits - New limits object
   */
  updateLimits(newLimits) {
    if (newLimits.perMinute) this.limits.perMinute = newLimits.perMinute;
    if (newLimits.perHour) this.limits.perHour = newLimits.perHour;
    if (newLimits.perDay) this.limits.perDay = newLimits.perDay;
    if (newLimits.perMonth) this.limits.perMonth = newLimits.perMonth;

    console.log('[RateLimiter] Updated limits:', this.limits);
  }

  /**
   * Get current limit configuration
   * @returns {Object} Current limits
   */
  getLimits() {
    return { ...this.limits };
  }
}

module.exports = RateLimiter;

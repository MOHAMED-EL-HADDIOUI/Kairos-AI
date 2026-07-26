/**
 * Kairos AI — Auto-Save & Crash Recovery Service
 * Periodically saves application state and detects crashes
 */

class AutoSaveService {
  constructor(database) {
    this.db = database;
    this.interval = 30000; // 30 seconds
    this.timer = null;
    this.isRunning = false;
  }

  /**
   * Start auto-save timer
   * @param {number} userId - Current user ID
   */
  start(userId) {
    if (this.isRunning) {
      console.warn('[AutoSave] Already running');
      return;
    }

    this.currentUserId = userId;
    this.isRunning = true;

    console.log(`[AutoSave] Started for user ${userId} (interval: ${this.interval}ms)`);

    // Save immediately on start
    this.saveRecoveryState().catch(err => {
      console.error('[AutoSave] Initial save failed:', err);
    });

    // Then save periodically
    this.timer = setInterval(() => {
      this.saveRecoveryState().catch(err => {
        console.error('[AutoSave] Periodic save failed:', err);
      });
    }, this.interval);
  }

  /**
   * Stop auto-save timer
   */
  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    this.currentUserId = null;
    console.log('[AutoSave] Stopped');
  }

  /**
   * Save recovery state to database
   * @param {object} state - Application state to save (optional, will fetch if not provided)
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async saveRecoveryState(state = null) {
    try {
      if (!this.currentUserId) {
        throw new Error('No user ID set');
      }

      // If state not provided, we'll create a minimal recovery checkpoint
      const recoveryData = state || {
        timestamp: Date.now(),
        checkpoint: true,
        message: 'Periodic auto-save checkpoint',
      };

      const sql = `
        INSERT INTO crash_recovery (user_id, recovery_data, created_at)
        VALUES (?, ?, ?)
      `;

      const params = [
        this.currentUserId,
        JSON.stringify(recoveryData),
        Date.now(),
      ];

      const result = await this.db.run(sql, params);

      if (result.success) {
        // Clean up old recovery states (keep last 10)
        await this.cleanupOldRecoveryStates();
        return { success: true };
      } else {
        throw new Error(result.error || 'Failed to save recovery state');
      }
    } catch (error) {
      console.error('[AutoSave] Save failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Clean up old recovery states (keep last N)
   * @private
   */
  async cleanupOldRecoveryStates() {
    try {
      if (!this.currentUserId) return;

      // Keep last 10 recovery states per user
      const sql = `
        DELETE FROM crash_recovery
        WHERE user_id = ?
        AND id NOT IN (
          SELECT id FROM crash_recovery
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 10
        )
      `;

      await this.db.run(sql, [this.currentUserId, this.currentUserId]);
    } catch (error) {
      console.error('[AutoSave] Cleanup failed:', error);
    }
  }

  /**
   * Check if there was a crash and get recovery data
   * @param {number} userId - User ID to check
   * @returns {Promise<{crashed: boolean, recoveryData?: object}>}
   */
  async checkForCrash(userId) {
    try {
      // Get the most recent unrecovered state
      const sql = `
        SELECT * FROM crash_recovery
        WHERE user_id = ? AND recovered = 0
        ORDER BY created_at DESC
        LIMIT 1
      `;

      const result = await this.db.query(sql, [userId]);

      if (result.success && result.rows.length > 0) {
        const recovery = result.rows[0];
        const recoveryData = JSON.parse(recovery.recovery_data);

        // Check if it's recent enough to be considered a crash (within last hour)
        const age = Date.now() - recovery.created_at;
        const oneHour = 60 * 60 * 1000;

        if (age < oneHour) {
          return {
            crashed: true,
            recoveryId: recovery.id,
            recoveryData,
            timestamp: recovery.created_at,
          };
        }
      }

      return { crashed: false };
    } catch (error) {
      console.error('[AutoSave] Crash check failed:', error);
      return { crashed: false };
    }
  }

  /**
   * Mark recovery state as recovered
   * @param {number} recoveryId - Recovery record ID
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async markAsRecovered(recoveryId) {
    try {
      const sql = `
        UPDATE crash_recovery
        SET recovered = 1, recovered_at = ?
        WHERE id = ?
      `;

      const result = await this.db.run(sql, [Date.now(), recoveryId]);

      if (result.success) {
        console.log(`[AutoSave] Recovery ${recoveryId} marked as recovered`);
        return { success: true };
      } else {
        throw new Error(result.error || 'Failed to mark as recovered');
      }
    } catch (error) {
      console.error('[AutoSave] Mark recovered failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Discard recovery state (user chose to start fresh)
   * @param {number} recoveryId - Recovery record ID
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async discardRecovery(recoveryId) {
    try {
      const sql = `DELETE FROM crash_recovery WHERE id = ?`;
      const result = await this.db.run(sql, [recoveryId]);

      if (result.success) {
        console.log(`[AutoSave] Recovery ${recoveryId} discarded`);
        return { success: true };
      } else {
        throw new Error(result.error || 'Failed to discard recovery');
      }
    } catch (error) {
      console.error('[AutoSave] Discard failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get all recovery states for a user
   * @param {number} userId - User ID
   * @param {boolean} unrec overedOnly - Only get unrecovered states
   * @returns {Promise<Array>}
   */
  async getRecoveryStates(userId, unrecoveredOnly = false) {
    try {
      let sql = `
        SELECT * FROM crash_recovery
        WHERE user_id = ?
      `;

      if (unrecoveredOnly) {
        sql += ` AND recovered = 0`;
      }

      sql += ` ORDER BY created_at DESC`;

      const result = await this.db.query(sql, [userId]);

      if (result.success) {
        return result.rows.map(row => ({
          ...row,
          recovery_data: JSON.parse(row.recovery_data),
        }));
      }

      return [];
    } catch (error) {
      console.error('[AutoSave] Get recovery states failed:', error);
      return [];
    }
  }

  /**
   * Change auto-save interval
   * @param {number} intervalMs - New interval in milliseconds
   */
  setInterval(intervalMs) {
    if (intervalMs < 5000) {
      console.warn('[AutoSave] Interval too short, minimum is 5000ms');
      intervalMs = 5000;
    }

    this.interval = intervalMs;

    // Restart with new interval if running
    if (this.isRunning) {
      const userId = this.currentUserId;
      this.stop();
      this.start(userId);
    }

    console.log(`[AutoSave] Interval changed to ${intervalMs}ms`);
  }

  /**
   * Get auto-save status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      interval: this.interval,
      currentUserId: this.currentUserId,
    };
  }
}

module.exports = AutoSaveService;

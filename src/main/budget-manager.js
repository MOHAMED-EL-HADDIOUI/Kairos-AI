/**
 * Kairos AI — Budget Manager Service
 * Manages spending limits and budget alerts for API costs
 */

class BudgetManager {
  constructor(database, costEstimator) {
    this.db = database;
    this.costEstimator = costEstimator;

    // Default limits
    this.defaultLimits = {
      daily: 5.0, // $5 per day
      monthly: 100.0, // $100 per month
      alertThreshold: 0.8, // Alert at 80%
      confirmationThreshold: 0.1, // Confirm if cost > $0.10
      enabled: true,
    };
  }

  /**
   * Check if request is allowed under budget limits
   * @param {number} userId - User ID
   * @param {number} estimatedCost - Estimated cost of operation
   * @returns {Promise<Object>} { allowed, reason?, alerts?, spending? }
   */
  async checkBudget(userId, estimatedCost) {
    try {
      // Get user's budget limits
      const limits = await this.getUserLimits(userId);

      if (!limits.enabled) {
        return { allowed: true, budgetDisabled: true };
      }

      // Get current spending
      const spending = await this.getCurrentSpending(userId);

      const result = {
        allowed: true,
        alerts: [],
        spending: spending,
        limits: limits,
      };

      // Check daily budget
      const newDailyTotal = spending.daily + estimatedCost;
      if (newDailyTotal > limits.daily) {
        return {
          allowed: false,
          reason: 'Daily budget would be exceeded',
          period: 'daily',
          current: this.round(spending.daily),
          limit: limits.daily,
          remaining: this.round(Math.max(0, limits.daily - spending.daily)),
          wouldBe: this.round(newDailyTotal),
        };
      }

      // Check monthly budget
      const newMonthlyTotal = spending.monthly + estimatedCost;
      if (newMonthlyTotal > limits.monthly) {
        return {
          allowed: false,
          reason: 'Monthly budget would be exceeded',
          period: 'monthly',
          current: this.round(spending.monthly),
          limit: limits.monthly,
          remaining: this.round(Math.max(0, limits.monthly - spending.monthly)),
          wouldBe: this.round(newMonthlyTotal),
        };
      }

      // Check for alert thresholds (only trigger if not already triggered)
      const dailyPercent = newDailyTotal / limits.daily;
      const monthlyPercent = newMonthlyTotal / limits.monthly;

      // Check if alerts were already triggered in this period
      const existingAlerts = await this.getRecentAlerts(userId);
      const hasMonthly80 = existingAlerts.some(
        (a) => a.alert_type === '80_percent' && a.period === 'monthly'
      );
      const hasDaily80 = existingAlerts.some(
        (a) => a.alert_type === '80_percent' && a.period === 'daily'
      );
      const hasMonthly50 = existingAlerts.some(
        (a) => a.alert_type === '50_percent' && a.period === 'monthly'
      );

      // 80% threshold alerts
      if (monthlyPercent >= 0.8 && !hasMonthly80) {
        result.alerts.push({
          level: 'warning',
          message: '80% of monthly budget reached',
          type: '80_percent',
          period: 'monthly',
          percent: Math.round(monthlyPercent * 100),
        });

        // Record alert
        await this.recordAlert(userId, '80_percent', 'monthly', newMonthlyTotal, limits.monthly);
      }

      if (dailyPercent >= 0.8 && !hasDaily80) {
        result.alerts.push({
          level: 'warning',
          message: '80% of daily budget reached',
          type: '80_percent',
          period: 'daily',
          percent: Math.round(dailyPercent * 100),
        });

        await this.recordAlert(userId, '80_percent', 'daily', newDailyTotal, limits.daily);
      }

      // 50% threshold info alerts
      if (monthlyPercent >= 0.5 && !hasMonthly50) {
        result.alerts.push({
          level: 'info',
          message: '50% of monthly budget used',
          type: '50_percent',
          period: 'monthly',
          percent: 50,
        });

        await this.recordAlert(userId, '50_percent', 'monthly', newMonthlyTotal, limits.monthly);
      }

      // Add confirmation requirement if cost is high
      if (estimatedCost >= limits.confirmationThreshold) {
        result.requiresConfirmation = true;
        result.confirmationReason = `Operation costs $${this.round(estimatedCost)}`;
      }

      return result;
    } catch (error) {
      console.error('[BudgetManager] Error checking budget:', error);
      // Fail-safe: deny on error
      return {
        allowed: false,
        reason: 'Budget check failed',
        error: error.message,
      };
    }
  }

  /**
   * Get user's budget limits
   * @private
   */
  async getUserLimits(userId) {
    try {
      const result = await this.db.query(
        `
        SELECT * FROM budget_limits WHERE user_id = ?
      `,
        [userId]
      );

      if (result.rows.length === 0) {
        // Create default limits for user
        await this.db.run(
          `
          INSERT INTO budget_limits (
            user_id, daily_limit, monthly_limit, 
            alert_threshold, confirmation_threshold,
            enabled, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
          [
            userId,
            this.defaultLimits.daily,
            this.defaultLimits.monthly,
            this.defaultLimits.alertThreshold,
            this.defaultLimits.confirmationThreshold,
            1,
            Date.now(),
          ]
        );

        return {
          daily: this.defaultLimits.daily,
          monthly: this.defaultLimits.monthly,
          alertThreshold: this.defaultLimits.alertThreshold,
          confirmationThreshold: this.defaultLimits.confirmationThreshold,
          enabled: true,
        };
      }

      const row = result.rows[0];
      return {
        daily: row.daily_limit,
        monthly: row.monthly_limit,
        alertThreshold: row.alert_threshold,
        confirmationThreshold: row.confirmation_threshold,
        enabled: Boolean(row.enabled),
      };
    } catch (error) {
      console.error('[BudgetManager] Error getting user limits:', error);
      return this.defaultLimits;
    }
  }

  /**
   * Get current spending for user
   * @private
   */
  async getCurrentSpending(userId) {
    try {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const monthMs = 30 * dayMs;

      // Get daily spending
      const dailyResult = await this.db.query(
        `
        SELECT SUM(actual_cost) as total
        FROM cost_tracking
        WHERE user_id = ? AND timestamp > ?
      `,
        [userId, now - dayMs]
      );

      const daily = dailyResult.rows[0]?.total || 0;

      // Get monthly spending
      const monthlyResult = await this.db.query(
        `
        SELECT SUM(actual_cost) as total
        FROM cost_tracking
        WHERE user_id = ? AND timestamp > ?
      `,
        [userId, now - monthMs]
      );

      const monthly = monthlyResult.rows[0]?.total || 0;

      return {
        daily: this.round(daily),
        monthly: this.round(monthly),
      };
    } catch (error) {
      console.error('[BudgetManager] Error getting spending:', error);
      return { daily: 0, monthly: 0 };
    }
  }

  /**
   * Update user's budget limits
   * @param {number} userId - User ID
   * @param {Object} limits - New limits
   * @returns {Promise<Object>}
   */
  async updateLimits(userId, limits) {
    try {
      const updates = [];
      const params = [];

      if (limits.daily !== undefined) {
        updates.push('daily_limit = ?');
        params.push(limits.daily);
      }

      if (limits.monthly !== undefined) {
        updates.push('monthly_limit = ?');
        params.push(limits.monthly);
      }

      if (limits.alertThreshold !== undefined) {
        updates.push('alert_threshold = ?');
        params.push(limits.alertThreshold);
      }

      if (limits.confirmationThreshold !== undefined) {
        updates.push('confirmation_threshold = ?');
        params.push(limits.confirmationThreshold);
      }

      if (limits.enabled !== undefined) {
        updates.push('enabled = ?');
        params.push(limits.enabled ? 1 : 0);
      }

      updates.push('updated_at = ?');
      params.push(Date.now());

      params.push(userId);

      await this.db.run(
        `
        UPDATE budget_limits 
        SET ${updates.join(', ')}
        WHERE user_id = ?
      `,
        params
      );

      console.log('[BudgetManager] Updated limits for user %s:', userId, limits);
      return { success: true };
    } catch (error) {
      console.error('[BudgetManager] Error updating limits:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get recent alerts for user (within current period)
   * @private
   */
  async getRecentAlerts(userId) {
    try {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const monthMs = 30 * dayMs;

      const result = await this.db.query(
        `
        SELECT * FROM budget_alerts
        WHERE user_id = ? AND timestamp > ?
        ORDER BY timestamp DESC
      `,
        [userId, now - monthMs]
      );

      return result.rows || [];
    } catch (error) {
      console.error('[BudgetManager] Error getting recent alerts:', error);
      return [];
    }
  }

  /**
   * Record budget alert
   * @private
   */
  async recordAlert(userId, alertType, period, currentSpending, limitValue) {
    try {
      await this.db.run(
        `
        INSERT INTO budget_alerts (
          user_id, alert_type, period, 
          current_spending, limit_value, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?)
      `,
        [userId, alertType, period, currentSpending, limitValue, Date.now()]
      );
    } catch (error) {
      console.error('[BudgetManager] Error recording alert:', error);
    }
  }

  /**
   * Get unacknowledged alerts for user
   * @param {number} userId - User ID
   * @returns {Promise<Array>} List of alerts
   */
  async getUnacknowledgedAlerts(userId) {
    try {
      const result = await this.db.query(
        `
        SELECT * FROM budget_alerts
        WHERE user_id = ? AND acknowledged = 0
        ORDER BY timestamp DESC
        LIMIT 10
      `,
        [userId]
      );

      return result.rows || [];
    } catch (error) {
      console.error('[BudgetManager] Error getting alerts:', error);
      return [];
    }
  }

  /**
   * Acknowledge an alert
   * @param {number} alertId - Alert ID
   * @returns {Promise<Object>}
   */
  async acknowledgeAlert(alertId) {
    try {
      await this.db.run(
        `
        UPDATE budget_alerts 
        SET acknowledged = 1 
        WHERE id = ?
      `,
        [alertId]
      );

      return { success: true };
    } catch (error) {
      console.error('[BudgetManager] Error acknowledging alert:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get budget summary for user
   * @param {number} userId - User ID
   * @returns {Promise<Object>} Budget summary
   */
  async getSummary(userId) {
    try {
      const limits = await this.getUserLimits(userId);
      const spending = await this.getCurrentSpending(userId);
      const alerts = await this.getUnacknowledgedAlerts(userId);

      const dailyRemaining = Math.max(0, limits.daily - spending.daily);
      const monthlyRemaining = Math.max(0, limits.monthly - spending.monthly);

      const dailyPercent = Math.min(100, Math.round((spending.daily / limits.daily) * 100));
      const monthlyPercent = Math.min(100, Math.round((spending.monthly / limits.monthly) * 100));

      return {
        limits,
        spending,
        remaining: {
          daily: this.round(dailyRemaining),
          monthly: this.round(monthlyRemaining),
        },
        percentUsed: {
          daily: dailyPercent,
          monthly: monthlyPercent,
        },
        alerts,
        status: this.getBudgetStatus(dailyPercent, monthlyPercent),
      };
    } catch (error) {
      console.error('[BudgetManager] Error getting summary:', error);
      return {
        limits: this.defaultLimits,
        spending: { daily: 0, monthly: 0 },
        remaining: { daily: this.defaultLimits.daily, monthly: this.defaultLimits.monthly },
        percentUsed: { daily: 0, monthly: 0 },
        alerts: [],
        status: 'healthy',
      };
    }
  }

  /**
   * Get budget status based on usage
   * @private
   */
  getBudgetStatus(dailyPercent, monthlyPercent) {
    const maxPercent = Math.max(dailyPercent, monthlyPercent);

    if (maxPercent >= 100) return 'exceeded';
    if (maxPercent >= 80) return 'warning';
    if (maxPercent >= 50) return 'caution';
    return 'healthy';
  }

  /**
   * Round value to 4 decimal places
   * @private
   */
  round(value) {
    return Math.round(value * 10000) / 10000;
  }

  /**
   * Reset spending history (admin function, use with caution)
   * @param {number} userId - User ID
   */
  async resetSpending(userId) {
    try {
      await this.db.run(
        `
        DELETE FROM cost_tracking WHERE user_id = ?
      `,
        [userId]
      );

      console.log(`[BudgetManager] Reset spending for user ${userId}`);
      return { success: true };
    } catch (error) {
      console.error('[BudgetManager] Error resetting spending:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = BudgetManager;

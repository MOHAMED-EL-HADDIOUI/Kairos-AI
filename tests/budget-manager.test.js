/**
 * Tests for BudgetManager Service
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'path';
import { fileURLToPath } from 'url';
import os from 'os';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BudgetManager = require(path.join(__dirname, '..', 'src', 'main', 'budget-manager.js'));
const CostEstimator = require(path.join(__dirname, '..', 'src', 'main', 'cost-estimator.js'));
const KairosDatabase = require(path.join(__dirname, '..', 'src', 'database', 'database.js'));

describe('BudgetManager', () => {
  let db;
  let costEstimator;
  let budgetManager;
  const testDbPath = path.join(os.tmpdir(), 'kairos-test', 'test-budget-manager.db');

  beforeEach(async () => {
    // Ensure test directory exists
    const testDir = path.dirname(testDbPath);
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }

    // Initialize database
    db = new KairosDatabase(testDbPath);
    await db.init();

    // Initialize cost estimator and budget manager
    costEstimator = new CostEstimator(db);
    budgetManager = new BudgetManager(db, costEstimator);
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

  describe('Budget Checking', () => {
    it('should allow request under budget', async () => {
      const userId = 1;
      const estimatedCost = 0.01; // $0.01

      const result = await budgetManager.checkBudget(userId, estimatedCost);

      expect(result.allowed).toBe(true);
    });

    it('should deny request exceeding daily budget', async () => {
      const userId = 1;

      // Set low daily budget
      await budgetManager.updateLimits(userId, { daily: 0.10 });

      // Record spending up to budget
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.08 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      // Try to spend more than remaining budget
      const result = await budgetManager.checkBudget(userId, 0.05);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Daily budget');
      expect(result.period).toBe('daily');
    });

    it('should deny request exceeding monthly budget', async () => {
      const userId = 1;

      // Set low monthly budget
      await budgetManager.updateLimits(userId, { monthly: 1.00 });

      // Record spending up to budget
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.95 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      // Try to spend more than remaining budget
      const result = await budgetManager.checkBudget(userId, 0.10);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Monthly budget');
      expect(result.period).toBe('monthly');
    });

    it('should provide remaining budget', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { daily: 1.00 });

      // Spend $0.30
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.30 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const result = await budgetManager.checkBudget(userId, 0.10);

      expect(result.allowed).toBe(true);
      expect(result.spending.daily).toBe(0.30);
      expect(result.limits.daily).toBe(1.00);
    });

    it('should allow requests when budget disabled', async () => {
      const userId = 1;

      // Disable budget
      await budgetManager.updateLimits(userId, { enabled: false });

      // Request should be allowed regardless of cost
      const result = await budgetManager.checkBudget(userId, 100.00);

      expect(result.allowed).toBe(true);
      expect(result.budgetDisabled).toBe(true);
    });
  });

  describe('Budget Alerts', () => {
    it('should trigger 80% monthly alert', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 1.00 });

      // Spend 70% (below threshold)
      const estimate1 = costEstimator.estimate('chat');
      const actual1 = { ...estimate1, totalCost: 0.70 };
      await costEstimator.recordCost(userId, 'chat', estimate1, actual1);

      // Spend another 15% (crosses 80% threshold)
      const result = await budgetManager.checkBudget(userId, 0.15);

      expect(result.allowed).toBe(true);
      expect(result.alerts).toBeDefined();
      expect(result.alerts.some(a => a.type === '80_percent')).toBe(true);
    });

    it('should trigger 50% monthly alert', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 1.00 });

      // Spend 40% (below threshold)
      const estimate1 = costEstimator.estimate('chat');
      const actual1 = { ...estimate1, totalCost: 0.40 };
      await costEstimator.recordCost(userId, 'chat', estimate1, actual1);

      // Spend another 15% (crosses 50% threshold)
      const result = await budgetManager.checkBudget(userId, 0.15);

      expect(result.allowed).toBe(true);
      expect(result.alerts).toBeDefined();
      expect(result.alerts.some(a => a.type === '50_percent')).toBe(true);
    });

    it('should only trigger alert once', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 1.00 });

      // First request that crosses 80%
      const estimate1 = costEstimator.estimate('chat');
      const actual1 = { ...estimate1, totalCost: 0.85 };
      await costEstimator.recordCost(userId, 'chat', estimate1, actual1);

      const result1 = await budgetManager.checkBudget(userId, 0.01);
      expect(result1.alerts.some(a => a.type === '80_percent')).toBe(true);

      // Second request still above 80% should not trigger alert again
      const result2 = await budgetManager.checkBudget(userId, 0.01);
      expect(result2.alerts.length).toBe(0);
    });

    it('should get unacknowledged alerts', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 1.00 });

      // Trigger alert
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.85 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);
      await budgetManager.checkBudget(userId, 0.01);

      // Get alerts
      const alerts = await budgetManager.getUnacknowledgedAlerts(userId);

      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].acknowledged).toBe(0);
    });

    it('should acknowledge alert', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 1.00 });

      // Trigger alert
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.85 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);
      await budgetManager.checkBudget(userId, 0.01);

      // Get alert ID
      const alerts = await budgetManager.getUnacknowledgedAlerts(userId);
      const alertId = alerts[0].id;

      // Acknowledge it
      await budgetManager.acknowledgeAlert(alertId);

      // Should not appear in unacknowledged list
      const remainingAlerts = await budgetManager.getUnacknowledgedAlerts(userId);
      expect(remainingAlerts.length).toBe(0);
    });
  });

  describe('Confirmation Threshold', () => {
    it('should require confirmation for high-cost operations', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { confirmationThreshold: 0.10 });

      // Check operation costing more than threshold
      const result = await budgetManager.checkBudget(userId, 0.15);

      expect(result.allowed).toBe(true);
      expect(result.requiresConfirmation).toBe(true);
      expect(result.confirmationReason).toContain('$0.15');
    });

    it('should not require confirmation for low-cost operations', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { confirmationThreshold: 0.10 });

      // Check operation costing less than threshold
      const result = await budgetManager.checkBudget(userId, 0.05);

      expect(result.allowed).toBe(true);
      expect(result.requiresConfirmation).toBeUndefined();
    });
  });

  describe('Limit Management', () => {
    it('should get user limits', async () => {
      const userId = 1;

      const limits = await budgetManager.getUserLimits(userId);

      expect(limits).toHaveProperty('daily');
      expect(limits).toHaveProperty('monthly');
      expect(limits).toHaveProperty('alertThreshold');
      expect(limits).toHaveProperty('confirmationThreshold');
      expect(limits).toHaveProperty('enabled');
    });

    it('should create default limits for new user', async () => {
      const userId = 99;

      const limits = await budgetManager.getUserLimits(userId);

      expect(limits.daily).toBe(budgetManager.defaultLimits.daily);
      expect(limits.monthly).toBe(budgetManager.defaultLimits.monthly);
      expect(limits.enabled).toBe(true);
    });

    it('should update user limits', async () => {
      const userId = 1;

      await budgetManager.updateLimits(userId, {
        daily: 10.00,
        monthly: 200.00
      });

      const limits = await budgetManager.getUserLimits(userId);

      expect(limits.daily).toBe(10.00);
      expect(limits.monthly).toBe(200.00);
    });

    it('should partially update limits', async () => {
      const userId = 1;

      // Set initial limits
      await budgetManager.updateLimits(userId, {
        daily: 5.00,
        monthly: 100.00
      });

      // Update only daily
      await budgetManager.updateLimits(userId, { daily: 10.00 });

      const limits = await budgetManager.getUserLimits(userId);

      expect(limits.daily).toBe(10.00);
      expect(limits.monthly).toBe(100.00); // Should remain unchanged
    });

    it('should enable/disable budget enforcement', async () => {
      const userId = 1;

      await budgetManager.updateLimits(userId, { enabled: false });
      let limits = await budgetManager.getUserLimits(userId);
      expect(limits.enabled).toBe(false);

      await budgetManager.updateLimits(userId, { enabled: true });
      limits = await budgetManager.getUserLimits(userId);
      expect(limits.enabled).toBe(true);
    });
  });

  describe('Budget Summary', () => {
    it('should get budget summary', async () => {
      const userId = 1;

      // Record some spending
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.50 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const summary = await budgetManager.getSummary(userId);

      expect(summary).toHaveProperty('limits');
      expect(summary).toHaveProperty('spending');
      expect(summary).toHaveProperty('remaining');
      expect(summary).toHaveProperty('percentUsed');
      expect(summary).toHaveProperty('alerts');
      expect(summary).toHaveProperty('status');
    });

    it('should calculate remaining budget', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { daily: 1.00, monthly: 10.00 });

      // Spend $0.30
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.30 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const summary = await budgetManager.getSummary(userId);

      expect(summary.remaining.daily).toBe(0.70);
      expect(summary.remaining.monthly).toBe(9.70);
    });

    it('should calculate percent used', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { daily: 1.00, monthly: 10.00 });

      // Spend 50% of daily budget
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.50 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const summary = await budgetManager.getSummary(userId);

      expect(summary.percentUsed.daily).toBe(50);
      expect(summary.percentUsed.monthly).toBe(5);
    });

    it('should determine budget status - healthy', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 10.00 });

      // Spend 30%
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 3.00 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const summary = await budgetManager.getSummary(userId);

      expect(summary.status).toBe('healthy');
    });

    it('should determine budget status - caution', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 10.00 });

      // Spend 60%
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 6.00 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const summary = await budgetManager.getSummary(userId);

      expect(summary.status).toBe('caution');
    });

    it('should determine budget status - warning', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 10.00 });

      // Spend 85%
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 8.50 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const summary = await budgetManager.getSummary(userId);

      expect(summary.status).toBe('warning');
    });

    it('should determine budget status - exceeded', async () => {
      const userId = 1;
      await budgetManager.updateLimits(userId, { monthly: 10.00 });

      // Spend 101% (manually insert to bypass check)
      await db.run(`
        INSERT INTO cost_tracking (
          user_id, operation, estimated_cost, actual_cost,
          input_tokens, output_tokens, total_tokens,
          provider, model, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [userId, 'chat', 10.10, 10.10, 5000, 5000, 10000, 'nvidia-nim', 'test-model', Date.now()]);

      const summary = await budgetManager.getSummary(userId);

      expect(summary.status).toBe('exceeded');
    });
  });

  describe('Current Spending', () => {
    it('should get daily spending', async () => {
      const userId = 1;

      // Spend some money
      const estimate = costEstimator.estimate('chat');
      const actual = { ...estimate, totalCost: 0.50 };
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const spending = await budgetManager.getCurrentSpending(userId);

      expect(spending.daily).toBe(0.50);
    });

    it('should get monthly spending', async () => {
      const userId = 1;

      // Spend some money
      const estimate = costEstimator.estimate('chat');
      const actual1 = { ...estimate, totalCost: 1.00 };
      const actual2 = { ...estimate, totalCost: 2.00 };
      
      await costEstimator.recordCost(userId, 'chat', estimate, actual1);
      await costEstimator.recordCost(userId, 'cvGeneration', estimate, actual2);

      const spending = await budgetManager.getCurrentSpending(userId);

      expect(spending.monthly).toBe(3.00);
    });

    it('should not include old spending in daily', async () => {
      const userId = 1;

      // Manually insert old spending (2 days ago)
      const oldTimestamp = Date.now() - (2 * 24 * 60 * 60 * 1000);
      await db.run(`
        INSERT INTO cost_tracking (
          user_id, operation, estimated_cost, actual_cost,
          input_tokens, output_tokens, total_tokens,
          provider, model, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [userId, 'chat', 5.00, 5.00, 1000, 1000, 2000, 'nvidia-nim', 'test-model', oldTimestamp]);

      const spending = await budgetManager.getCurrentSpending(userId);

      expect(spending.daily).toBe(0);
      expect(spending.monthly).toBe(5.00); // Should still be in monthly
    });
  });

  describe('Error Handling', () => {
    it('should fail-safe deny on error', async () => {
      // Mock database query to throw error
      vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('Database error'));

      const result = await budgetManager.checkBudget(1, 0.01);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('failed');

      vi.restoreAllMocks();
    });

    it('should handle limit update errors gracefully', async () => {
      // Mock database run to throw error
      vi.spyOn(db, 'run').mockRejectedValueOnce(new Error('Database error'));

      const result = await budgetManager.updateLimits(1, { daily: 10.00 });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();

      vi.restoreAllMocks();
    });

    it('should return default limits on error', async () => {
      // Mock database query to throw error
      vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('Database error'));

      const limits = await budgetManager.getUserLimits(1);

      // Should return defaults (which include 'enabled: true')
      expect(limits).toEqual({
        ...budgetManager.defaultLimits,
        enabled: true
      });

      vi.restoreAllMocks();
    });
  });
});

/**
 * Tests for CostEstimator Service
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'path';
import { fileURLToPath } from 'url';
import os from 'os';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CostEstimator = require(path.join(__dirname, '..', 'src', 'main', 'cost-estimator.js'));
const KairosDatabase = require(path.join(__dirname, '..', 'src', 'database', 'database.js'));

describe('CostEstimator', () => {
  let db;
  let costEstimator;
  const testDbPath = path.join(os.tmpdir(), 'kairos-test-' + process.pid, 'test-cost-estimator.db');

  beforeEach(async () => {
    // Ensure test directory exists
    const testDir = path.dirname(testDbPath);
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }

    // Initialize database
    db = new KairosDatabase(testDbPath);
    await db.init();

    // Initialize cost estimator
    costEstimator = new CostEstimator(db);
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

  describe('Cost Estimation', () => {
    it('should estimate chat cost', () => {
      const estimate = costEstimator.estimate('chat');

      expect(estimate.operation).toBe('chat');
      expect(estimate.estimatedCost).toBeGreaterThan(0);
      expect(estimate.estimatedInputTokens).toBeGreaterThan(0);
      expect(estimate.estimatedOutputTokens).toBeGreaterThan(0);
      expect(estimate.currency).toBe('USD');
    });

    it('should estimate CV generation cost', () => {
      const estimate = costEstimator.estimate('cvGeneration');

      expect(estimate.operation).toBe('cvGeneration');
      expect(estimate.estimatedCost).toBeGreaterThan(0);
      // CV generation should be more expensive than chat
      const chatEstimate = costEstimator.estimate('chat');
      expect(estimate.estimatedCost).toBeGreaterThan(chatEstimate.estimatedCost);
    });

    it('should estimate cover letter cost', () => {
      const estimate = costEstimator.estimate('coverLetter');

      expect(estimate.operation).toBe('coverLetter');
      expect(estimate.estimatedCost).toBeGreaterThan(0);
    });

    it('should use custom input size', () => {
      const smallEstimate = costEstimator.estimate('chat', { inputSize: 100 });
      const largeEstimate = costEstimator.estimate('chat', { inputSize: 10000 });

      expect(largeEstimate.estimatedCost).toBeGreaterThan(smallEstimate.estimatedCost);
      expect(largeEstimate.estimatedInputTokens).toBeGreaterThan(smallEstimate.estimatedInputTokens);
    });

    it('should estimate for different providers', () => {
      const nimEstimate = costEstimator.estimate('chat', { provider: 'nvidia-nim' });
      const ollamaEstimate = costEstimator.estimate('chat', { provider: 'ollama' });

      expect(nimEstimate.estimatedCost).toBeGreaterThan(0);
      expect(ollamaEstimate.estimatedCost).toBe(0); // Ollama is free
    });

    it('should estimate for different models', () => {
      const largeModel = costEstimator.estimate('chat', { 
        model: 'meta/llama-3.1-70b-instruct' 
      });
      const smallModel = costEstimator.estimate('chat', { 
        model: 'meta/llama-3.1-8b-instruct' 
      });

      // Larger model should be more expensive
      expect(largeModel.estimatedCost).toBeGreaterThan(smallModel.estimatedCost);
    });

    it('should default to chat for unknown operations', () => {
      const estimate = costEstimator.estimate('unknownOperation');

      expect(estimate.estimatedInputTokens).toBe(costEstimator.operationEstimates.chat.input);
      expect(estimate.estimatedOutputTokens).toBe(costEstimator.operationEstimates.chat.output);
    });

    it('should include cost breakdown', () => {
      const estimate = costEstimator.estimate('chat');

      expect(estimate).toHaveProperty('estimatedInputCost');
      expect(estimate).toHaveProperty('estimatedOutputCost');
      expect(estimate).toHaveProperty('estimatedCost');
      
      // Total should equal input + output
      const total = estimate.estimatedInputCost + estimate.estimatedOutputCost;
      expect(Math.abs(total - estimate.estimatedCost)).toBeLessThan(0.0001);
    });
  });

  describe('Actual Cost Calculation', () => {
    it('should calculate actual cost from tokens', () => {
      const actual = costEstimator.calculateActual(1000, 2000);

      expect(actual.inputTokens).toBe(1000);
      expect(actual.outputTokens).toBe(2000);
      expect(actual.totalTokens).toBe(3000);
      expect(actual.totalCost).toBeGreaterThan(0);
      expect(actual.currency).toBe('USD');
    });

    it('should break down costs', () => {
      const actual = costEstimator.calculateActual(1000, 2000);

      expect(actual).toHaveProperty('inputCost');
      expect(actual).toHaveProperty('outputCost');
      expect(actual.inputCost).toBeGreaterThan(0);
      expect(actual.outputCost).toBeGreaterThan(0);
      
      // Total should equal input + output
      const total = actual.inputCost + actual.outputCost;
      expect(Math.abs(total - actual.totalCost)).toBeLessThan(0.0001);
    });

    it('should calculate for different providers', () => {
      const nimCost = costEstimator.calculateActual(1000, 2000, { 
        provider: 'nvidia-nim' 
      });
      const ollamaCost = costEstimator.calculateActual(1000, 2000, { 
        provider: 'ollama' 
      });

      expect(nimCost.totalCost).toBeGreaterThan(0);
      expect(ollamaCost.totalCost).toBe(0);
    });

    it('should round costs to 4 decimal places', () => {
      const actual = costEstimator.calculateActual(1234, 5678);

      const inputStr = actual.inputCost.toString();
      const outputStr = actual.outputCost.toString();
      const totalStr = actual.totalCost.toString();

      if (inputStr.includes('.')) {
        expect(inputStr.split('.')[1].length).toBeLessThanOrEqual(4);
      }
      if (outputStr.includes('.')) {
        expect(outputStr.split('.')[1].length).toBeLessThanOrEqual(4);
      }
      if (totalStr.includes('.')) {
        expect(totalStr.split('.')[1].length).toBeLessThanOrEqual(4);
      }
    });
  });

  describe('Cost Recording', () => {
    it('should record cost in database', async () => {
      const userId = 1;
      const estimate = costEstimator.estimate('chat');
      const actual = costEstimator.calculateActual(500, 1000);

      const result = await costEstimator.recordCost(userId, 'chat', estimate, actual);

      expect(result.success).toBe(true);
    });

    it('should store cost details', async () => {
      const userId = 1;
      const estimate = costEstimator.estimate('chat');
      const actual = costEstimator.calculateActual(500, 1000);

      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      // Verify stored in database
      const dbResult = await db.query(`
        SELECT * FROM cost_tracking WHERE user_id = ? AND operation = ?
      `, [userId, 'chat']);

      expect(dbResult.rows.length).toBe(1);
      expect(dbResult.rows[0].operation).toBe('chat');
      expect(dbResult.rows[0].actual_cost).toBe(actual.totalCost);
      expect(dbResult.rows[0].input_tokens).toBe(500);
      expect(dbResult.rows[0].output_tokens).toBe(1000);
    });

    it('should use estimate if no actual provided', async () => {
      const userId = 1;
      const estimate = costEstimator.estimate('chat');

      await costEstimator.recordCost(userId, 'chat', estimate);

      const dbResult = await db.query(`
        SELECT * FROM cost_tracking WHERE user_id = ?
      `, [userId]);

      expect(dbResult.rows[0].actual_cost).toBe(estimate.estimatedCost);
      expect(dbResult.rows[0].input_tokens).toBe(estimate.estimatedInputTokens);
    });
  });

  describe('Spending Statistics', () => {
    it('should get spending stats', async () => {
      const userId = 1;

      // Record some costs
      const estimate = costEstimator.estimate('chat');
      const actual = costEstimator.calculateActual(500, 1000);
      
      await costEstimator.recordCost(userId, 'chat', estimate, actual);
      await costEstimator.recordCost(userId, 'cvGeneration', estimate, actual);

      const stats = await costEstimator.getSpendingStats(userId);

      expect(stats.total.spent).toBeGreaterThan(0);
      expect(stats.total.requests).toBe(2);
      expect(stats.today.spent).toBeGreaterThan(0);
      expect(stats.month.spent).toBeGreaterThan(0);
    });

    it('should group spending by operation', async () => {
      const userId = 1;
      const estimate = costEstimator.estimate('chat');
      const actual = costEstimator.calculateActual(500, 1000);

      await costEstimator.recordCost(userId, 'chat', estimate, actual);
      await costEstimator.recordCost(userId, 'chat', estimate, actual);
      await costEstimator.recordCost(userId, 'cvGeneration', estimate, actual);

      const stats = await costEstimator.getSpendingStats(userId);

      expect(stats.byOperation).toHaveLength(2);
      
      const chatOp = stats.byOperation.find(op => op.operation === 'chat');
      const cvOp = stats.byOperation.find(op => op.operation === 'cvGeneration');

      expect(chatOp.count).toBe(2);
      expect(cvOp.count).toBe(1);
    });

    it('should calculate token usage', async () => {
      const userId = 1;
      const estimate = costEstimator.estimate('chat');
      const actual = costEstimator.calculateActual(500, 1000);

      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      const stats = await costEstimator.getSpendingStats(userId);

      expect(stats.total.inputTokens).toBe(500);
      expect(stats.total.outputTokens).toBe(1000);
    });

    it('should get top costs', async () => {
      const userId = 1;

      // Record various costs
      const smallEstimate = costEstimator.estimate('chat');
      const largeEstimate = costEstimator.estimate('cvGeneration');
      const smallActual = costEstimator.calculateActual(100, 200);
      const largeActual = costEstimator.calculateActual(2000, 3000);

      await costEstimator.recordCost(userId, 'chat', smallEstimate, smallActual);
      await costEstimator.recordCost(userId, 'cvGeneration', largeEstimate, largeActual);

      const stats = await costEstimator.getSpendingStats(userId);

      expect(stats.topCosts.length).toBeGreaterThan(0);
      // Most expensive should be first
      expect(stats.topCosts[0].cost).toBeGreaterThan(stats.topCosts[1].cost);
    });

    it('should separate today and month stats', async () => {
      const userId = 1;
      const estimate = costEstimator.estimate('chat');
      const actual = costEstimator.calculateActual(500, 1000);

      // Record today's cost
      await costEstimator.recordCost(userId, 'chat', estimate, actual);

      // Manually insert old cost (35 days ago)
      const oldTimestamp = Date.now() - (35 * 24 * 60 * 60 * 1000);
      await db.run(`
        INSERT INTO cost_tracking (
          user_id, operation, estimated_cost, actual_cost,
          input_tokens, output_tokens, total_tokens, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [userId, 'chat', 0.01, 0.01, 500, 1000, 1500, oldTimestamp]);

      const stats = await costEstimator.getSpendingStats(userId);

      // Today should have 1 request
      expect(stats.today.requests).toBe(1);
      
      // Total should have 2 requests
      expect(stats.total.requests).toBe(2);
      
      // Month (30 days) should have 1 request (old one is outside window)
      expect(stats.month.requests).toBe(1);
    });
  });

  describe('Pricing Configuration', () => {
    it('should get pricing config', () => {
      const pricing = costEstimator.getPricingConfig();

      expect(pricing).toHaveProperty('nvidia-nim');
      expect(pricing).toHaveProperty('ollama');
      expect(pricing['nvidia-nim']).toHaveProperty('meta/llama-3.1-70b-instruct');
    });

    it('should update pricing', () => {
      costEstimator.updatePricing('nvidia-nim', 'new-model', {
        input: 0.001,
        output: 0.005
      });

      const pricing = costEstimator.getPricingConfig();
      expect(pricing['nvidia-nim']['new-model']).toBeDefined();
      expect(pricing['nvidia-nim']['new-model'].input).toBe(0.001);
      expect(pricing['nvidia-nim']['new-model'].output).toBe(0.005);
    });
  });

  describe('Error Handling', () => {
    it('should return safe estimate on error', () => {
      // Cause error by invalid provider
      const estimate = costEstimator.estimate('chat', { 
        provider: null 
      });

      // Should still return an estimate
      expect(estimate).toHaveProperty('estimatedCost');
      expect(estimate.estimatedCost).toBeGreaterThanOrEqual(0);
    });

    it('should handle recording errors gracefully', async () => {
      // Mock database run to throw error
      vi.spyOn(db, 'run').mockRejectedValueOnce(new Error('Database error'));

      const estimate = costEstimator.estimate('chat');
      const result = await costEstimator.recordCost(1, 'chat', estimate);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();

      vi.restoreAllMocks();
    });
  });
});

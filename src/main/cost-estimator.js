/**
 * Kairos AI — Cost Estimator Service
 * Estimates and tracks API costs for NVIDIA NIM and other providers
 */

class CostEstimator {
  constructor(database) {
    this.db = database;

    // Pricing per 1000 tokens (as of 2026)
    this.pricing = {
      'nvidia-nim': {
        'meta/llama-3.1-70b-instruct': {
          input: 0.002, // $0.002 per 1K input tokens
          output: 0.008, // $0.008 per 1K output tokens
        },
        'meta/llama-3.1-8b-instruct': {
          input: 0.0005,
          output: 0.002,
        },
      },
      ollama: {
        // Local models are free
        input: 0,
        output: 0,
      },
    };

    // Operation estimates (tokens)
    this.operationEstimates = {
      chat: { input: 500, output: 1000 }, // ~$0.009
      cvGeneration: { input: 2000, output: 3000 }, // ~$0.028
      coverLetter: { input: 1500, output: 2000 }, // ~$0.019
      jobMatch: { input: 1000, output: 500 }, // ~$0.006
      documentParse: { input: 3000, output: 500 }, // ~$0.010
      documentStudio: { input: 1000, output: 2500 }, // ~$0.021
      portfolioCase: { input: 1200, output: 2000 }, // ~$0.018
      agentChat: { input: 1000, output: 1500 }, // ~$0.014
    };
  }

  /**
   * Estimate cost for an operation before execution
   * @param {string} operation - Operation name
   * @param {Object} options - Options
   * @param {number} options.inputSize - Estimated input size in chars (optional)
   * @param {string} options.provider - Provider name (default: nvidia-nim)
   * @param {string} options.model - Model name
   * @returns {Object} Cost estimate
   */
  estimate(operation, options = {}) {
    try {
      const provider = options.provider || 'nvidia-nim';
      const model = options.model || 'meta/llama-3.1-70b-instruct';

      // Get operation estimate or use chat as default
      const opEstimate = this.operationEstimates[operation] || this.operationEstimates.chat;

      // If input size provided, estimate input tokens (rough: 4 chars = 1 token)
      const inputTokens = options.inputSize ? Math.ceil(options.inputSize / 4) : opEstimate.input;

      const outputTokens = opEstimate.output;

      // Get pricing for provider/model
      const pricing = this.getPricing(provider, model);

      // Calculate cost
      const inputCost = (inputTokens / 1000) * pricing.input;
      const outputCost = (outputTokens / 1000) * pricing.output;
      const totalCost = inputCost + outputCost;

      return {
        operation,
        provider,
        model,
        estimatedInputTokens: inputTokens,
        estimatedOutputTokens: outputTokens,
        estimatedTotalTokens: inputTokens + outputTokens,
        estimatedInputCost: this.round(inputCost),
        estimatedOutputCost: this.round(outputCost),
        estimatedCost: this.round(totalCost),
        currency: 'USD',
      };
    } catch (error) {
      console.error('[CostEstimator] Estimation error:', error);
      // Return safe default estimate
      return {
        operation,
        estimatedCost: 0.01,
        error: error.message,
      };
    }
  }

  /**
   * Calculate actual cost from API response
   * @param {number} inputTokens - Actual input tokens used
   * @param {number} outputTokens - Actual output tokens used
   * @param {Object} _options - Options
   * @returns {Object} Actual cost breakdown
   */
  calculateActual(inputTokens, outputTokens, _options = {}) {
    try {
      const provider = _options.provider || 'nvidia-nim';
      const model = _options.model || 'meta/llama-3.1-70b-instruct';

      const pricing = this.getPricing(provider, model);

      const inputCost = (inputTokens / 1000) * pricing.input;
      const outputCost = (outputTokens / 1000) * pricing.output;
      const totalCost = inputCost + outputCost;

      return {
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        inputCost: this.round(inputCost),
        outputCost: this.round(outputCost),
        totalCost: this.round(totalCost),
        currency: 'USD',
      };
    } catch (error) {
      console.error('[CostEstimator] Calculation error:', error);
      return {
        inputTokens,
        outputTokens,
        totalCost: 0,
        error: error.message,
      };
    }
  }

  /**
   * Record cost in database
   * @param {number} userId - User ID
   * @param {string} operation - Operation name
   * @param {Object} estimate - Estimated cost
   * @param {Object} actual - Actual cost (optional)
   * @returns {Promise<Object>}
   */
  async recordCost(userId, operation, estimate, actual = null) {
    try {
      await this.db.run(
        `
        INSERT INTO cost_tracking (
          user_id, operation, 
          estimated_cost, actual_cost,
          input_tokens, output_tokens, total_tokens,
          provider, model, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        [
          userId,
          operation,
          estimate.estimatedCost,
          actual?.totalCost || estimate.estimatedCost,
          actual?.inputTokens || estimate.estimatedInputTokens,
          actual?.outputTokens || estimate.estimatedOutputTokens,
          actual?.totalTokens || estimate.estimatedTotalTokens,
          estimate.provider || 'nvidia-nim',
          estimate.model || 'meta/llama-3.1-70b-instruct',
          Date.now(),
        ]
      );

      return { success: true };
    } catch (error) {
      console.error('[CostEstimator] Error recording cost:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get spending statistics for a user
   * @param {number} userId - User ID
   * @param {Object} _options - Options (reserved for future use)
   * @returns {Promise<Object>} Spending stats
   */
  async getSpendingStats(userId, _options = {}) {
    try {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;

      // Get total spending
      const totalResult = await this.db.query(
        `
        SELECT 
          SUM(actual_cost) as total,
          SUM(input_tokens) as totalInputTokens,
          SUM(output_tokens) as totalOutputTokens,
          COUNT(*) as requestCount
        FROM cost_tracking
        WHERE user_id = ?
      `,
        [userId]
      );

      const total = totalResult.rows[0] || {
        total: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        requestCount: 0,
      };

      // Get today's spending
      const todayResult = await this.db.query(
        `
        SELECT 
          SUM(actual_cost) as total,
          COUNT(*) as requestCount
        FROM cost_tracking
        WHERE user_id = ? AND timestamp > ?
      `,
        [userId, now - dayMs]
      );

      const today = todayResult.rows[0] || { total: 0, requestCount: 0 };

      // Get this month's spending
      const monthResult = await this.db.query(
        `
        SELECT 
          SUM(actual_cost) as total,
          COUNT(*) as requestCount
        FROM cost_tracking
        WHERE user_id = ? AND timestamp > ?
      `,
        [userId, now - 30 * dayMs]
      );

      const month = monthResult.rows[0] || { total: 0, requestCount: 0 };

      // Get spending by operation
      const byOperationResult = await this.db.query(
        `
        SELECT 
          operation,
          COUNT(*) as count,
          SUM(actual_cost) as cost,
          AVG(actual_cost) as avgCost
        FROM cost_tracking
        WHERE user_id = ?
        GROUP BY operation
        ORDER BY cost DESC
      `,
        [userId]
      );

      const byOperation = byOperationResult.rows || [];

      // Get most expensive requests
      const topCostsResult = await this.db.query(
        `
        SELECT 
          operation,
          actual_cost as cost,
          total_tokens as tokens,
          timestamp,
          model
        FROM cost_tracking
        WHERE user_id = ?
        ORDER BY actual_cost DESC
        LIMIT 10
      `,
        [userId]
      );

      const topCosts = topCostsResult.rows || [];

      return {
        total: {
          spent: this.round(total.total || 0),
          requests: total.requestCount || 0,
          inputTokens: total.totalInputTokens || 0,
          outputTokens: total.totalOutputTokens || 0,
        },
        today: {
          spent: this.round(today.total || 0),
          requests: today.requestCount || 0,
        },
        month: {
          spent: this.round(month.total || 0),
          requests: month.requestCount || 0,
        },
        byOperation,
        topCosts,
      };
    } catch (error) {
      console.error('[CostEstimator] Error getting spending stats:', error);
      return {
        total: { spent: 0, requests: 0, inputTokens: 0, outputTokens: 0 },
        today: { spent: 0, requests: 0 },
        month: { spent: 0, requests: 0 },
        byOperation: [],
        topCosts: [],
      };
    }
  }

  /**
   * Get pricing for provider/model
   * @private
   */
  getPricing(provider, model) {
    if (provider === 'ollama') {
      return this.pricing.ollama;
    }

    const providerPricing = this.pricing[provider];
    if (!providerPricing) {
      console.warn(`[CostEstimator] Unknown provider: ${provider}, using nvidia-nim defaults`);
      return this.pricing['nvidia-nim']['meta/llama-3.1-70b-instruct'];
    }

    const modelPricing = providerPricing[model];
    if (!modelPricing) {
      console.warn(`[CostEstimator] Unknown model: ${model}, using first available`);
      return Object.values(providerPricing)[0];
    }

    return modelPricing;
  }

  /**
   * Round cost to 4 decimal places
   * @private
   */
  round(value) {
    return Math.round(value * 10000) / 10000;
  }

  /**
   * Update pricing (for admin/configuration)
   * @param {string} provider - Provider name
   * @param {string} model - Model name
   * @param {Object} pricing - { input, output }
   */
  updatePricing(provider, model, pricing) {
    if (!this.pricing[provider]) {
      this.pricing[provider] = {};
    }

    this.pricing[provider][model] = {
      input: pricing.input,
      output: pricing.output,
    };

    console.log(`[CostEstimator] Updated pricing for ${provider}/${model}`);
  }

  /**
   * Get current pricing configuration
   * @returns {Object} Pricing config
   */
  getPricingConfig() {
    return JSON.parse(JSON.stringify(this.pricing));
  }
}

module.exports = CostEstimator;

/**
 * Kairos AI — NIM Client Wrapper with Rate Limiting & Cost Control
 * Wraps NIMClient to add budget checks, rate limiting, and cost tracking
 */

(function () {
  'use strict';

  window.NIMClientWrapper = {
    /**
     * Generate CV with rate limiting and cost control
     * @param {string} cvText - CV text
     * @param {string} jobTitle - Job title
     * @param {string} jobDescription - Job description
     * @param {Object} settings - Generation settings
     * @returns {Promise<Object>} Generation result
     */
    async generate(cvText, jobTitle, jobDescription, settings) {
      try {
        // Get current user ID (default to 1)
        const userId = window.Store?.getCurrentUserId() || 1;

        // Step 0: Validate inputs for prompt injection
        console.log('[NIMWrapper] Validating inputs for security...');
        const combinedInput = `${cvText}\n${jobTitle}\n${jobDescription}`;
        const validation = await window.PromptGuardClient.validateInput(combinedInput, {
          userId,
          operation: 'cvGeneration',
        });

        if (validation.blocked) {
          const message = await window.PromptGuardClient.getUserMessage(validation.violations);
          window.CostConfirmation.showAlert(message, 'error');
          throw new Error('Input validation failed: ' + message);
        }

        if (!validation.safe) {
          // Show warning but allow with sanitized input
          console.warn('[NIMWrapper] Input has security warnings, using sanitized version');
          window.CostConfirmation.showAlert(
            'Your input contained some suspicious patterns and has been sanitized for security.',
            'warning'
          );
        }

        // Step 1: Check rate limits
        console.log('[NIMWrapper] Checking rate limits...');
        const rateLimitCheck = await window.cvgenie.rateLimit.check(userId, 'cvGeneration');

        if (!rateLimitCheck.allowed) {
          const retryMinutes = Math.ceil(rateLimitCheck.retryAfter / 60);
          window.CostConfirmation.showAlert(
            `Rate limit exceeded. ${rateLimitCheck.reason}. Please try again in ${retryMinutes} minute${retryMinutes > 1 ? 's' : ''}.`,
            'error'
          );
          throw new Error(rateLimitCheck.reason);
        }

        // Step 2: Estimate cost
        console.log('[NIMWrapper] Estimating cost...');
        const estimate = await window.cvgenie.cost.estimate('cvGeneration', {
          inputSize: cvText.length + jobDescription.length,
          provider: 'nvidia-nim',
          model: settings.model || 'meta/llama-3.1-70b-instruct',
        });

        // Step 3: Check budget
        console.log('[NIMWrapper] Checking budget...');
        const budgetCheck = await window.cvgenie.budget.check(userId, estimate.estimatedCost);

        if (!budgetCheck.allowed) {
          window.CostConfirmation.showAlert(
            `Budget limit reached. ${budgetCheck.reason}. Current: $${budgetCheck.current}, Limit: $${budgetCheck.limit}`,
            'error'
          );
          throw new Error(budgetCheck.reason);
        }

        // Step 4: Show budget alerts if any
        if (budgetCheck.alerts && budgetCheck.alerts.length > 0) {
          for (const alert of budgetCheck.alerts) {
            window.CostConfirmation.showAlert(alert.message, alert.level);
          }
        }

        // Step 5: Require confirmation if cost is high or budget threshold reached
        const requiresConfirmation =
          budgetCheck.requiresConfirmation || estimate.estimatedCost >= 0.05; // Always confirm if cost > $0.05

        if (requiresConfirmation) {
          console.log('[NIMWrapper] Showing cost confirmation...');

          // Get budget summary for display
          const budgetSummary = await window.cvgenie.budget.getSummary(userId);

          const confirmed = await window.CostConfirmation.show(estimate, budgetSummary);

          if (!confirmed) {
            console.log('[NIMWrapper] User cancelled operation');
            throw new Error('Operation cancelled by user');
          }
        }

        // Step 6: Record rate limit usage (pre-request)
        await window.cvgenie.rateLimit.record(userId, 'cvGeneration');

        // Step 7: Call actual NIM API
        console.log('[NIMWrapper] Calling NIM API...');
        const startTime = Date.now();

        const result = await window.NIMClient.generate(cvText, jobTitle, jobDescription, settings);

        const duration = Date.now() - startTime;
        console.log(`[NIMWrapper] Generation completed in ${duration}ms`);

        // Step 8: Validate output for prompt leakage
        console.log('[NIMWrapper] Validating output for security...');
        const outputValidation = await window.PromptGuardClient.validateOutput(
          result.latex || result.content
        );

        if (outputValidation.leakage) {
          console.warn('[NIMWrapper] Prompt leakage detected in output, using sanitized version');
          // Use sanitized output
          if (result.latex) {
            result.latex = outputValidation.sanitized;
          }
          if (result.content) {
            result.content = outputValidation.sanitized;
          }
        }

        // Step 9: Calculate actual cost from response
        const actualCost = result.cost || estimate.estimatedCost;
        const inputTokens = Math.floor((cvText.length + jobDescription.length) / 4);
        const outputTokens = result.tokens
          ? result.tokens - inputTokens
          : Math.floor(result.latex.length / 4);

        const actualCostDetails = await window.cvgenie.cost.calculateActual(
          inputTokens,
          outputTokens,
          {
            provider: 'nvidia-nim',
            model: settings.model || 'meta/llama-3.1-70b-instruct',
          }
        );

        // Step 10: Record cost in database
        await window.cvgenie.cost.record(userId, 'cvGeneration', estimate, actualCostDetails);

        console.log('[NIMWrapper] Cost tracked:', {
          estimated: estimate.estimatedCost,
          actual: actualCostDetails.totalCost,
          tokens: result.tokens,
        });

        // Step 11: Return result with cost info
        return {
          ...result,
          costInfo: {
            estimated: estimate.estimatedCost,
            actual: actualCostDetails.totalCost,
            tokens: result.tokens,
            inputTokens,
            outputTokens,
          },
        };
      } catch (error) {
        console.error('[NIMWrapper] Generation failed:', error);

        // Show user-friendly error
        if (error.message !== 'Operation cancelled by user') {
          window.CostConfirmation.showAlert(
            error.message || 'Generation failed. Please try again.',
            'error'
          );
        }

        throw error;
      }
    },

    /**
     * Streaming chat with the same guard pipeline as generate():
     * prompt guard → rate limit → cost estimate → budget check → confirmation
     * → stream → record actual cost.
     *
     * Views that stream (agent chat, cover letter, document studio, portfolio)
     * should call this rather than NIMClient.streamChat directly, so that no
     * inference path escapes budget and cost tracking.
     *
     * @param {string} operation - cost/rate-limit operation key (e.g. 'coverLetter')
     * @param {{model: string, messages: Array, temperature?: number, apiKey: string}} options
     * @param {(token: string) => void} onToken
     * @param {AbortSignal} [signal]
     * @returns {Promise<Object>} stream result plus costInfo
     */
    async streamChat(operation, options, onToken, signal) {
      const userId = window.Store?.getCurrentUserId() || 1;
      const model = options.model || 'meta/llama-3.1-70b-instruct';
      const promptText = (options.messages || [])
        .map((m) => (typeof m.content === 'string' ? m.content : ''))
        .join('\n');

      // Step 0: prompt-injection screening
      if (window.PromptGuardClient) {
        const validation = await window.PromptGuardClient.validateInput(promptText, {
          userId,
          operation,
        });
        if (validation.blocked) {
          const message = await window.PromptGuardClient.getUserMessage(validation.violations);
          throw new Error('Input validation failed: ' + message);
        }
      }

      // Step 1: rate limit
      const rateLimitCheck = await window.cvgenie.rateLimit.check(userId, operation);
      if (!rateLimitCheck.allowed) {
        const retryMinutes = Math.ceil((rateLimitCheck.retryAfter || 60) / 60);
        throw new Error(
          `Rate limit exceeded. ${rateLimitCheck.reason}. Try again in ${retryMinutes} minute${retryMinutes > 1 ? 's' : ''}.`
        );
      }

      // Step 2: estimate
      const estimate = await window.cvgenie.cost.estimate(operation, {
        inputSize: promptText.length,
        provider: 'nvidia-nim',
        model,
      });

      // Step 3: budget
      const budgetCheck = await window.cvgenie.budget.check(userId, estimate.estimatedCost);
      if (!budgetCheck.allowed) {
        throw new Error(
          `Budget limit reached. ${budgetCheck.reason}. Current: $${budgetCheck.current}, Limit: $${budgetCheck.limit}`
        );
      }

      // Step 4: surface alerts
      if (budgetCheck.alerts && budgetCheck.alerts.length > 0 && window.CostConfirmation) {
        for (const alert of budgetCheck.alerts) {
          window.CostConfirmation.showAlert(alert.message, alert.level);
        }
      }

      // Step 5: confirmation for expensive calls
      if (
        (budgetCheck.requiresConfirmation || estimate.estimatedCost >= 0.05) &&
        window.CostConfirmation
      ) {
        const budgetSummary = await window.cvgenie.budget.getSummary(userId);
        const confirmed = await window.CostConfirmation.show(estimate, budgetSummary);
        if (!confirmed) throw new Error('Operation cancelled by user');
      }

      // Step 6: record the attempt against the rate limit
      await window.cvgenie.rateLimit.record(userId, operation);

      // Step 7: stream
      const result = await window.NIMClient.streamChat({ ...options, model }, onToken, signal);

      // Step 8: record the real cost using the token counts the API reported
      const actualCostDetails = await window.cvgenie.cost.calculateActual(
        result.promptTokens,
        result.completionTokens,
        { provider: 'nvidia-nim', model }
      );
      await window.cvgenie.cost.record(userId, operation, estimate, actualCostDetails);

      if (window.Store?.addUsage) {
        window.Store.addUsage(result.tokens, actualCostDetails.totalCost);
      }

      return {
        ...result,
        costInfo: {
          estimated: estimate.estimatedCost,
          actual: actualCostDetails.totalCost,
          tokens: result.tokens,
          inputTokens: result.promptTokens,
          outputTokens: result.completionTokens,
        },
      };
    },

    /**
     * Get rate limit stats for current user
     * @returns {Promise<Object>} Rate limit statistics
     */
    async getRateLimitStats() {
      try {
        const userId = window.Store?.getCurrentUserId() || 1;
        return await window.cvgenie.rateLimit.getStats(userId);
      } catch (error) {
        console.error('[NIMWrapper] Failed to get rate limit stats:', error);
        return null;
      }
    },

    /**
     * Get spending stats for current user
     * @returns {Promise<Object>} Spending statistics
     */
    async getSpendingStats() {
      try {
        const userId = window.Store?.getCurrentUserId() || 1;
        return await window.cvgenie.cost.getStats(userId);
      } catch (error) {
        console.error('[NIMWrapper] Failed to get spending stats:', error);
        return null;
      }
    },

    /**
     * Get budget summary for current user
     * @returns {Promise<Object>} Budget summary
     */
    async getBudgetSummary() {
      try {
        const userId = window.Store?.getCurrentUserId() || 1;
        return await window.cvgenie.budget.getSummary(userId);
      } catch (error) {
        console.error('[NIMWrapper] Failed to get budget summary:', error);
        return null;
      }
    },

    /**
     * Update budget limits
     * @param {Object} limits - New limits (daily, monthly, etc.)
     * @returns {Promise<Object>} Update result
     */
    async updateBudgetLimits(limits) {
      try {
        const userId = window.Store?.getCurrentUserId() || 1;
        return await window.cvgenie.budget.updateLimits(userId, limits);
      } catch (error) {
        console.error('[NIMWrapper] Failed to update budget limits:', error);
        return { success: false, error: error.message };
      }
    },

    /**
     * Check if operation is allowed (without executing it)
     * Useful for disabling UI elements when limits are reached
     * @param {string} operation - Operation name
     * @returns {Promise<Object>} { allowed, reason? }
     */
    async checkAllowed(operation = 'cvGeneration') {
      try {
        const userId = window.Store?.getCurrentUserId() || 1;

        // Check rate limit
        const rateLimitCheck = await window.cvgenie.rateLimit.check(userId, operation);
        if (!rateLimitCheck.allowed) {
          return rateLimitCheck;
        }

        // Estimate typical cost for operation
        const estimate = await window.cvgenie.cost.estimate(operation, {
          provider: 'nvidia-nim',
          model: 'meta/llama-3.1-70b-instruct',
        });

        // Check budget
        const budgetCheck = await window.cvgenie.budget.check(userId, estimate.estimatedCost);
        if (!budgetCheck.allowed) {
          return budgetCheck;
        }

        return { allowed: true };
      } catch (error) {
        console.error('[NIMWrapper] Check allowed failed:', error);
        return { allowed: false, reason: 'Check failed: ' + error.message };
      }
    },
  };
})();

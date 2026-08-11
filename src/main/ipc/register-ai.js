/**
 * Rate limiting, cost estimation, budget control and prompt-guard handlers —
 * the main-process half of the AI enforcement pipeline. There is deliberately
 * no `ai:*` IPC channel and no main-process middleware wrapping model calls:
 * inference is issued from the renderer straight to the provider's HTTPS
 * endpoint, so a request never crosses into main and main has no point at
 * which it could intercept one.
 *
 * Enforcement therefore lives in the renderer, in NIMClientWrapper.streamChat
 * (src/renderer/lib/nim-client-wrapper.js), which runs the full pipeline —
 * prompt guard, rate limit, cost estimate, budget check, spend recording —
 * over the `promptGuard:*`, `rateLimit:*`, `cost:*` and `budget:*` handlers
 * registered here.
 *
 * The consequence is worth stating plainly: because the guard runs renderer-
 * side, renderer code that reaches NIMClient without running it is unscreened.
 * That is a defence-in-depth limit, not a remote attack surface — the renderer
 * runs our own code under contextIsolation — but every AI call site must run
 * the pipeline. Four do today: document-studio and portfolio through the
 * wrapper, agents and cover-letter through an equivalent inline sequence.
 * New call sites should prefer the wrapper over hand-rolling it again.
 */
module.exports = function registerAiIpc({ ipcMain, authService, rateLimiter, costEstimator, budgetManager, promptGuard, sessionUserId }) {
  /**
   * Check rate limit for operation
   * Returns: { allowed: boolean, reason?, retryAfter? }
   */
  ipcMain.handle('rateLimit:check', async (event, _userId, operation) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { allowed: false, reason: 'Not authenticated' };
      return await rateLimiter.checkLimit(userId, operation);
    } catch (error) {
      console.error('[IPC] rateLimit:check error:', error);
      return { allowed: false, reason: 'Rate limit check failed', error: error.message };
    }
  });

  /**
   * Record API usage
   * Returns: { success: boolean }
   */
  ipcMain.handle('rateLimit:record', async (event, _userId, operation) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { success: false, error: 'Not authenticated' };
      return await rateLimiter.recordUsage(userId, operation);
    } catch (error) {
      console.error('[IPC] rateLimit:record error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get rate limit statistics
   * Returns: { minute, hour, day, byOperation, remaining, percentUsed }
   */
  ipcMain.handle('rateLimit:getStats', async (event, _userId) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null)
        return { minute: 0, hour: 0, day: 0, byOperation: [], remaining: {}, percentUsed: {} };
      return await rateLimiter.getStats(userId);
    } catch (error) {
      console.error('[IPC] rateLimit:getStats error:', error);
      return { minute: 0, hour: 0, day: 0, byOperation: [], remaining: {}, percentUsed: {} };
    }
  });

  /**
   * Reset rate limits for user (admin function)
   * Returns: { success: boolean }
   */
  ipcMain.handle('rateLimit:reset', async (event, _userId) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { success: false, error: 'Not authenticated' };
      return await rateLimiter.resetLimits(userId);
    } catch (error) {
      console.error('[IPC] rateLimit:reset error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Estimate cost for operation
   * Returns: { estimatedCost, estimatedTokens, operation, provider, model }
   */
  ipcMain.handle('cost:estimate', async (_, operation, options) => {
    try {
      return costEstimator.estimate(operation, options);
    } catch (error) {
      console.error('[IPC] cost:estimate error:', error);
      return { estimatedCost: 0.01, error: error.message };
    }
  });

  /**
   * Calculate actual cost from token usage
   * Returns: { inputCost, outputCost, totalCost, totalTokens }
   */
  ipcMain.handle('cost:calculateActual', async (_, inputTokens, outputTokens, options) => {
    try {
      return costEstimator.calculateActual(inputTokens, outputTokens, options);
    } catch (error) {
      console.error('[IPC] cost:calculateActual error:', error);
      return { totalCost: 0, error: error.message };
    }
  });

  /**
   * Record cost in database
   * Returns: { success: boolean }
   */
  ipcMain.handle('cost:record', async (event, _userId, operation, estimate, actual) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { success: false, error: 'Not authenticated' };
      return await costEstimator.recordCost(userId, operation, estimate, actual);
    } catch (error) {
      console.error('[IPC] cost:record error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get spending statistics
   * Returns: { total, today, month, byOperation, topCosts }
   */
  ipcMain.handle('cost:getStats', async (event, _userId) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { total: {}, today: {}, month: {}, byOperation: [], topCosts: [] };
      return await costEstimator.getSpendingStats(userId);
    } catch (error) {
      console.error('[IPC] cost:getStats error:', error);
      return { total: {}, today: {}, month: {}, byOperation: [], topCosts: [] };
    }
  });

  /**
   * Check budget before operation
   * Returns: { allowed: boolean, reason?, alerts?, requiresConfirmation? }
   */
  ipcMain.handle('budget:check', async (event, _userId, estimatedCost) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { allowed: false, reason: 'Not authenticated' };
      return await budgetManager.checkBudget(userId, estimatedCost);
    } catch (error) {
      console.error('[IPC] budget:check error:', error);
      return { allowed: false, reason: 'Budget check failed', error: error.message };
    }
  });

  /**
   * Get user's budget limits
   * Returns: { daily, monthly, alertThreshold, confirmationThreshold, enabled }
   */
  ipcMain.handle('budget:getLimits', async (event, _userId) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return budgetManager.defaultLimits;
      return await budgetManager.getUserLimits(userId);
    } catch (error) {
      console.error('[IPC] budget:getLimits error:', error);
      return budgetManager.defaultLimits;
    }
  });

  /**
   * Update user's budget limits
   * Returns: { success: boolean }
   */
  ipcMain.handle('budget:updateLimits', async (event, _userId, limits) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return { success: false, error: 'Not authenticated' };
      return await budgetManager.updateLimits(userId, limits);
    } catch (error) {
      console.error('[IPC] budget:updateLimits error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get budget summary
   * Returns: { limits, spending, remaining, percentUsed, alerts, status }
   */
  ipcMain.handle('budget:getSummary', async (event, _userId) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null)
        return {
          limits: {},
          spending: {},
          remaining: {},
          percentUsed: {},
          alerts: [],
          status: 'unknown',
        };
      return await budgetManager.getSummary(userId);
    } catch (error) {
      console.error('[IPC] budget:getSummary error:', error);
      return {
        limits: {},
        spending: {},
        remaining: {},
        percentUsed: {},
        alerts: [],
        status: 'unknown',
      };
    }
  });

  /**
   * Get unacknowledged budget alerts
   * Returns: Array of alert objects
   */
  ipcMain.handle('budget:getAlerts', async (event, _userId) => {
    try {
      const userId = sessionUserId(event);
      if (userId === null) return [];
      return await budgetManager.getUnacknowledgedAlerts(userId);
    } catch (error) {
      console.error('[IPC] budget:getAlerts error:', error);
      return [];
    }
  });

  /**
   * Acknowledge budget alert
   * Returns: { success: boolean }
   */
  ipcMain.handle('budget:acknowledgeAlert', async (event, alertId) => {
    try {
      if (!sessionUserId(event)) return { success: false, error: 'Not authenticated' };
      return await budgetManager.acknowledgeAlert(alertId);
    } catch (error) {
      console.error('[IPC] budget:acknowledgeAlert error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Validate user input for prompt injection attacks
   * Parameters: { input: string, context?: { userId, operation } }
   * Returns: { safe: boolean, violations: [], sanitized: string, severity: string, blocked: boolean }
   */
  ipcMain.handle('promptGuard:validate', async (event, { input, context }) => {
    try {
      // Attribute the check to the session that owns this renderer rather than to
      // a renderer-supplied userId. The screening itself runs either way — an
      // unauthenticated caller still gets its prompt inspected — but the identity
      // written into the violation log is one the renderer cannot choose.
      const session = authService.validateSession(event.sender.id);
      return promptGuard.validate(input, {
        ...(context || {}),
        userId: session ? session.id : null,
      });
    } catch (error) {
      console.error('[IPC] promptGuard:validate error:', error);
      return {
        safe: false,
        violations: [{ type: 'validation_error', message: error.message }],
        sanitized: '',
        severity: 'critical',
        blocked: true,
      };
    }
  });

  /**
   * Validate AI model output for prompt leakage
   * Parameters: { output: string }
   * Returns: { safe: boolean, sanitized: string, leakage: boolean }
   */
  ipcMain.handle('promptGuard:validateOutput', async (_, { output }) => {
    try {
      return promptGuard.validateOutput(output);
    } catch (error) {
      console.error('[IPC] promptGuard:validateOutput error:', error);
      return {
        safe: false,
        sanitized: output,
        leakage: true,
      };
    }
  });

  /**
   * Harden a system prompt with protection instructions
   * Parameters: { systemPrompt: string }
   * Returns: { hardened: string }
   */
  ipcMain.handle('promptGuard:hardenPrompt', async (_, { systemPrompt }) => {
    try {
      const hardened = promptGuard.hardenSystemPrompt(systemPrompt);
      return { success: true, hardened };
    } catch (error) {
      console.error('[IPC] promptGuard:hardenPrompt error:', error);
      return { success: false, hardened: systemPrompt, error: error.message };
    }
  });

  /**
   * Get user-friendly error message for violations
   * Parameters: { violations: Array }
   * Returns: { message: string }
   */
  ipcMain.handle('promptGuard:getUserMessage', async (_, { violations }) => {
    try {
      const message = promptGuard.getUserMessage(violations);
      return { success: true, message };
    } catch (error) {
      console.error('[IPC] promptGuard:getUserMessage error:', error);
      return {
        success: true,
        message: 'Your request could not be processed.',
      };
    }
  });
};
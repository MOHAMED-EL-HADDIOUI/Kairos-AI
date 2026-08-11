/**
 * Kairos AI — Usage Dashboard Component
 * Displays rate limiting, cost tracking, and budget information
 */
/* global escapeHtml */

(function () {
  'use strict';

  window.UsageDashboard = {
    /**
     * Render usage dashboard in a container
     * @param {HTMLElement} container - Container element
     * @returns {Promise<void>}
     */
    async render(container) {
      try {
        const userId = window.Store?.getCurrentUserId() || 1;

        // Fetch all data in parallel
        const [rateLimitStats, spendingStats, budgetSummary] = await Promise.all([
          window.cvgenie.rateLimit.getStats(userId),
          window.cvgenie.cost.getStats(userId),
          window.cvgenie.budget.getSummary(userId),
        ]);

        container.innerHTML = this._buildDashboardHTML(
          rateLimitStats,
          spendingStats,
          budgetSummary
        );

        this._attachEventHandlers(container, userId);
      } catch (error) {
        console.error('[UsageDashboard] Render failed:', error);
        container.innerHTML = `
          <div class="usage-dashboard-error">
            <p>Failed to load usage statistics</p>
            <button class="btn btn-sm" onclick="window.UsageDashboard.render(this.closest('.usage-dashboard-container'))">
              Retry
            </button>
          </div>
        `;
      }
    },

    /**
     * Build dashboard HTML
     * @private
     */
    _buildDashboardHTML(rateLimit, spending, budget) {
      return `
        <div class="usage-dashboard">
          <!-- Header -->
          <div class="usage-dashboard-header">
            <h3>API Usage & Cost Control</h3>
            <p class="usage-subtitle">Monitor your AI usage, spending, and budget limits</p>
          </div>

          <!-- Budget Overview Cards -->
          <div class="usage-cards-grid">
            ${this._buildBudgetCard('Daily Budget', budget.spending.daily, budget.limits.daily, budget.percentUsed.daily)}
            ${this._buildBudgetCard('Monthly Budget', budget.spending.monthly, budget.limits.monthly, budget.percentUsed.monthly)}
            ${this._buildSpendingCard('Total Spent', spending.total.spent, spending.total.requests)}
            ${this._buildRateLimitCard('Requests Today', rateLimit.day, rateLimit.remaining.day)}
          </div>

          <!-- Rate Limiting Section -->
          <div class="usage-section">
            <div class="usage-section-header">
              <h4>Rate Limits</h4>
              <span class="usage-badge">Refreshes automatically</span>
            </div>
            
            <div class="rate-limit-bars">
              ${this._buildRateLimitBar('Per Minute', rateLimit.minute, 10, rateLimit.percentUsed.minute)}
              ${this._buildRateLimitBar('Per Hour', rateLimit.hour, 100, rateLimit.percentUsed.hour)}
              ${this._buildRateLimitBar('Per Day', rateLimit.day, 500, rateLimit.percentUsed.day)}
            </div>

            ${
              rateLimit.byOperation?.length > 0
                ? `
              <div class="operation-breakdown">
                <h5>Usage by Operation (Last 24h)</h5>
                <div class="operation-list">
                  ${rateLimit.byOperation
                    .map(
                      (op) => `
                    <div class="operation-item">
                      <span class="operation-name">${this._formatOperation(op.operation)}</span>
                      <span class="operation-count">${op.count} requests</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }
          </div>

          <!-- Spending Section -->
          <div class="usage-section">
            <div class="usage-section-header">
              <h4>Cost Tracking</h4>
              <span class="usage-badge">Updated in real-time</span>
            </div>

            <div class="spending-summary">
              <div class="spending-row">
                <span>Today</span>
                <span class="spending-value">$${spending.today.spent.toFixed(4)} (${spending.today.requests} requests)</span>
              </div>
              <div class="spending-row">
                <span>This Month</span>
                <span class="spending-value">$${spending.month.spent.toFixed(4)} (${spending.month.requests} requests)</span>
              </div>
              <div class="spending-row">
                <span>All Time</span>
                <span class="spending-value">$${spending.total.spent.toFixed(4)} (${spending.total.requests} requests)</span>
              </div>
            </div>

            ${
              spending.byOperation?.length > 0
                ? `
              <div class="operation-breakdown">
                <h5>Spending by Operation</h5>
                <div class="operation-list">
                  ${spending.byOperation
                    .map(
                      (op) => `
                    <div class="operation-item">
                      <div class="operation-info">
                        <span class="operation-name">${this._formatOperation(op.operation)}</span>
                        <span class="operation-count">${op.count} requests</span>
                      </div>
                      <span class="operation-cost">$${(op.cost || 0).toFixed(4)}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }

            ${
              spending.topCosts?.length > 0
                ? `
              <div class="operation-breakdown">
                <h5>Most Expensive Requests</h5>
                <div class="operation-list">
                  ${spending.topCosts
                    .slice(0, 5)
                    .map(
                      (req) => `
                    <div class="operation-item">
                      <div class="operation-info">
                        <span class="operation-name">${this._formatOperation(req.operation)}</span>
                        <span class="operation-count">${req.tokens?.toLocaleString() || 0} tokens</span>
                      </div>
                      <span class="operation-cost">$${(req.cost || 0).toFixed(4)}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }
          </div>

          <!-- Budget Configuration Section -->
          <div class="usage-section">
            <div class="usage-section-header">
              <h4>Budget Settings</h4>
              <button class="btn btn-sm btn-ghost" id="btn-edit-budget">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
                Edit Limits
              </button>
            </div>

            <div class="budget-config" id="budget-config-view">
              <div class="config-item">
                <label>Daily Limit</label>
                <span class="config-value">$${budget.limits.daily.toFixed(2)}</span>
              </div>
              <div class="config-item">
                <label>Monthly Limit</label>
                <span class="config-value">$${budget.limits.monthly.toFixed(2)}</span>
              </div>
              <div class="config-item">
                <label>Budget Enforcement</label>
                <span class="config-value">${budget.limits.enabled ? 'Enabled' : 'Disabled'}</span>
              </div>
              <div class="config-item">
                <label>Confirmation Threshold</label>
                <span class="config-value">$${budget.limits.confirmationThreshold.toFixed(2)}</span>
              </div>
            </div>

            <div class="budget-config-form hidden" id="budget-config-form">
              <div class="form-group">
                <label for="budget-daily-limit">Daily Limit ($)</label>
                <input type="number" id="budget-daily-limit" class="text-input" 
                       min="0" step="0.01" value="${budget.limits.daily.toFixed(2)}" />
              </div>
              <div class="form-group">
                <label for="budget-monthly-limit">Monthly Limit ($)</label>
                <input type="number" id="budget-monthly-limit" class="text-input" 
                       min="0" step="0.01" value="${budget.limits.monthly.toFixed(2)}" />
              </div>
              <div class="form-group">
                <label for="budget-confirm-threshold">Confirmation Threshold ($)</label>
                <input type="number" id="budget-confirm-threshold" class="text-input" 
                       min="0" step="0.01" value="${budget.limits.confirmationThreshold.toFixed(2)}" />
                <small>Show confirmation dialog if cost exceeds this amount</small>
              </div>
              <div class="form-group">
                <label class="checkbox-label">
                  <input type="checkbox" id="budget-enabled" 
                         ${budget.limits.enabled ? 'checked' : ''} />
                  <span>Enable budget enforcement</span>
                </label>
              </div>
              <div class="form-actions">
                <button class="btn btn-ghost btn-sm" id="btn-cancel-budget">Cancel</button>
                <button class="btn btn-primary btn-sm" id="btn-save-budget">Save Changes</button>
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div class="usage-actions">
            <button class="btn btn-ghost" id="btn-refresh-stats">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="23 4 23 10 17 10"/>
                <polyline points="1 20 1 14 7 14"/>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
              </svg>
              Refresh Stats
            </button>
          </div>
        </div>
      `;
    },

    /**
     * Build budget card
     * @private
     */
    _buildBudgetCard(title, current, limit, percent) {
      const status = percent >= 80 ? 'danger' : percent >= 50 ? 'warning' : 'success';
      return `
        <div class="usage-card ${status}">
          <div class="usage-card-header">
            <span class="usage-card-title">${title}</span>
            <span class="usage-card-percent">${percent}%</span>
          </div>
          <div class="usage-card-value">$${current.toFixed(2)} / $${limit.toFixed(2)}</div>
          <div class="usage-card-bar">
            <div class="usage-card-bar-fill" style="width: ${Math.min(100, percent)}%"></div>
          </div>
          <div class="usage-card-footer">
            $${(limit - current).toFixed(2)} remaining
          </div>
        </div>
      `;
    },

    /**
     * Build spending card
     * @private
     */
    _buildSpendingCard(title, amount, requests) {
      return `
        <div class="usage-card">
          <div class="usage-card-header">
            <span class="usage-card-title">${title}</span>
          </div>
          <div class="usage-card-value">$${amount.toFixed(4)}</div>
          <div class="usage-card-footer">
            ${requests.toLocaleString()} total requests
          </div>
        </div>
      `;
    },

    /**
     * Build rate limit card
     * @private
     */
    _buildRateLimitCard(title, used, remaining) {
      return `
        <div class="usage-card">
          <div class="usage-card-header">
            <span class="usage-card-title">${title}</span>
          </div>
          <div class="usage-card-value">${used}</div>
          <div class="usage-card-footer">
            ${remaining} remaining
          </div>
        </div>
      `;
    },

    /**
     * Build rate limit bar
     * @private
     */
    _buildRateLimitBar(label, current, limit, percent) {
      const status = percent >= 80 ? 'danger' : percent >= 50 ? 'warning' : 'success';
      return `
        <div class="rate-limit-bar-item">
          <div class="rate-limit-bar-header">
            <span>${label}</span>
            <span>${current} / ${limit}</span>
          </div>
          <div class="rate-limit-bar">
            <div class="rate-limit-bar-fill ${status}" style="width: ${Math.min(100, percent)}%"></div>
          </div>
        </div>
      `;
    },

    /**
     * Format operation name for display
     * @private
     */
    _formatOperation(op) {
      const names = {
        chat: 'AI Chat',
        cvGeneration: 'CV Generation',
        coverLetter: 'Cover Letter',
        jobMatch: 'Job Matching',
        documentParse: 'Document Analysis',
        agentChat: 'Agent Conversation',
        general: 'General',
      };
      return names[op] || escapeHtml(op);
    },

    /**
     * Attach event handlers
     * @private
     */
    _attachEventHandlers(container, userId) {
      // Refresh button
      const refreshBtn = container.querySelector('#btn-refresh-stats');
      if (refreshBtn) {
        refreshBtn.addEventListener('click', () => this.render(container));
      }

      // Edit budget button
      const editBtn = container.querySelector('#btn-edit-budget');
      const configView = container.querySelector('#budget-config-view');
      const configForm = container.querySelector('#budget-config-form');

      if (editBtn && configView && configForm) {
        editBtn.addEventListener('click', () => {
          configView.classList.add('hidden');
          configForm.classList.remove('hidden');
        });
      }

      // Cancel budget edit
      const cancelBtn = container.querySelector('#btn-cancel-budget');
      if (cancelBtn && configView && configForm) {
        cancelBtn.addEventListener('click', () => {
          configForm.classList.add('hidden');
          configView.classList.remove('hidden');
        });
      }

      // Save budget changes
      const saveBtn = container.querySelector('#btn-save-budget');
      if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
          try {
            const daily = parseFloat(container.querySelector('#budget-daily-limit').value);
            const monthly = parseFloat(container.querySelector('#budget-monthly-limit').value);
            const threshold = parseFloat(
              container.querySelector('#budget-confirm-threshold').value
            );
            const enabled = container.querySelector('#budget-enabled').checked;

            const result = await window.cvgenie.budget.updateLimits(userId, {
              daily,
              monthly,
              confirmationThreshold: threshold,
              enabled,
            });

            if (result.success) {
              window.CostConfirmation.showAlert('Budget limits updated successfully', 'info');
              this.render(container);
            } else {
              throw new Error(result.error || 'Update failed');
            }
          } catch (error) {
            console.error('[UsageDashboard] Save failed:', error);
            window.CostConfirmation.showAlert('Failed to update budget limits', 'error');
          }
        });
      }
    },
  };
})();

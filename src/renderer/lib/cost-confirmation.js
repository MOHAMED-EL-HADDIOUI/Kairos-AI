/**
 * Kairos AI — Cost Confirmation Modal
 * Prompts user to confirm expensive AI operations
 */

(function () {
  'use strict';

  const escapeHtml = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  window.CostConfirmation = {
    /**
     * Show cost confirmation dialog
     * @param {Object} estimate - Cost estimate object
     * @param {Object} budgetInfo - Budget info (spending, limits, etc.)
     * @returns {Promise<boolean>} Resolves to true if confirmed, false if cancelled
     */
    async show(estimate, budgetInfo) {
      return new Promise((resolve) => {
        // Remove any existing modals
        const existing = document.querySelector('.cost-confirmation-modal');
        if (existing) existing.remove();

        // Create modal
        const modal = document.createElement('div');
        modal.className = 'cost-confirmation-modal';
        modal.innerHTML = this._buildModalHTML(estimate, budgetInfo);

        document.body.appendChild(modal);

        // Add animation
        setTimeout(() => modal.classList.add('show'), 10);

        // Handle confirm button
        const confirmBtn = modal.querySelector('.confirm-btn');
        const cancelBtn = modal.querySelector('.cancel-btn');
        const closeBtn = modal.querySelector('.modal-close');

        const handleConfirm = () => {
          modal.classList.remove('show');
          setTimeout(() => {
            modal.remove();
            resolve(true);
          }, 200);
        };

        const handleCancel = () => {
          modal.classList.remove('show');
          setTimeout(() => {
            modal.remove();
            resolve(false);
          }, 200);
        };

        confirmBtn.addEventListener('click', handleConfirm);
        cancelBtn.addEventListener('click', handleCancel);
        closeBtn.addEventListener('click', handleCancel);

        // ESC key to cancel
        const handleKeydown = (e) => {
          if (e.key === 'Escape') {
            handleCancel();
            document.removeEventListener('keydown', handleKeydown);
          }
        };
        document.addEventListener('keydown', handleKeydown);

        // Click outside to cancel
        modal.addEventListener('click', (e) => {
          if (e.target === modal) {
            handleCancel();
          }
        });
      });
    },

    /**
     * Build modal HTML
     * @private
     */
    _buildModalHTML(estimate, budgetInfo) {
      const cost = estimate.estimatedCost.toFixed(4);
      const operation = this._formatOperation(estimate.operation);
      const tokens = estimate.estimatedTotalTokens.toLocaleString();

      // Calculate budget percentages
      const dailyPercent = budgetInfo.percentUsed?.daily || 0;
      const monthlyPercent = budgetInfo.percentUsed?.monthly || 0;
      const dailyRemaining = budgetInfo.remaining?.daily || 0;
      const monthlyRemaining = budgetInfo.remaining?.monthly || 0;

      // Determine warning level
      const warningLevel =
        dailyPercent >= 80 || monthlyPercent >= 80
          ? 'high'
          : dailyPercent >= 50 || monthlyPercent >= 50
            ? 'medium'
            : 'low';

      return `
        <div class="cost-modal-content">
          <button class="modal-close" aria-label="Close">&times;</button>
          
          <div class="modal-header">
            <div class="cost-icon ${warningLevel}">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 6v6l4 2"/>
              </svg>
            </div>
            <h2>Confirm AI Operation</h2>
            <p class="modal-subtitle">This operation will use paid API credits</p>
          </div>

          <div class="cost-details">
            <div class="cost-item">
              <span class="cost-label">Operation</span>
              <span class="cost-value">${operation}</span>
            </div>
            <div class="cost-item">
              <span class="cost-label">Estimated Cost</span>
              <span class="cost-value cost-amount">$${cost} USD</span>
            </div>
            <div class="cost-item">
              <span class="cost-label">Token Usage</span>
              <span class="cost-value">${tokens} tokens</span>
            </div>
            <div class="cost-item">
              <span class="cost-label">Model</span>
              <span class="cost-value">${estimate.model || 'N/A'}</span>
            </div>
          </div>

          <div class="budget-status ${warningLevel}">
            <h3>Budget Status</h3>
            <div class="budget-bars">
              <div class="budget-bar-wrapper">
                <div class="budget-bar-header">
                  <span>Daily Budget</span>
                  <span>${dailyPercent}%</span>
                </div>
                <div class="budget-bar">
                  <div class="budget-bar-fill" style="width: ${dailyPercent}%"></div>
                </div>
                <div class="budget-bar-footer">
                  $${dailyRemaining.toFixed(2)} remaining today
                </div>
              </div>

              <div class="budget-bar-wrapper">
                <div class="budget-bar-header">
                  <span>Monthly Budget</span>
                  <span>${monthlyPercent}%</span>
                </div>
                <div class="budget-bar">
                  <div class="budget-bar-fill" style="width: ${monthlyPercent}%"></div>
                </div>
                <div class="budget-bar-footer">
                  $${monthlyRemaining.toFixed(2)} remaining this month
                </div>
              </div>
            </div>
          </div>

          ${this._buildWarningMessage(warningLevel, dailyPercent, monthlyPercent)}

          <div class="modal-actions">
            <button class="cancel-btn">Cancel</button>
            <button class="confirm-btn ${warningLevel}">
              ${warningLevel === 'high' ? 'Proceed Anyway' : 'Confirm & Continue'}
            </button>
          </div>
        </div>
      `;
    },

    /**
     * Build warning message based on budget status
     * @private
     */
    _buildWarningMessage(level, dailyPercent, monthlyPercent) {
      if (level === 'high') {
        return `
          <div class="warning-message high">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <div>
              <strong>Budget Alert:</strong> You've used ${Math.max(dailyPercent, monthlyPercent)}% of your budget. Consider reviewing your limits in Settings.
            </div>
          </div>
        `;
      } else if (level === 'medium') {
        return `
          <div class="warning-message medium">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <div>
              <strong>Notice:</strong> You're halfway through your budget. Monitor usage to avoid hitting limits.
            </div>
          </div>
        `;
      }
      return '';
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
      };
      return names[op] || escapeHtml(op);
    },

    /**
     * Show simple alert toast (for budget exceeded, rate limit, etc.)
     * @param {string} message - Alert message
     * @param {string} type - Alert type (error, warning, info)
     */
    showAlert(message, type = 'warning') {
      const toast = document.createElement('div');
      toast.className = `cost-alert-toast ${type}`;
      toast.innerHTML = `
        <div class="toast-content">
          <span class="toast-icon">
            ${type === 'error' ? '🚫' : type === 'warning' ? '⚠️' : 'ℹ️'}
          </span>
          <div class="toast-message">
            <strong>${escapeHtml(message)}</strong>
          </div>
          <button class="toast-close" onclick="this.closest('.cost-alert-toast').remove()">×</button>
        </div>
      `;

      document.body.appendChild(toast);
      setTimeout(() => toast.classList.add('show'), 10);
      setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, 5000);
    },
  };
})();

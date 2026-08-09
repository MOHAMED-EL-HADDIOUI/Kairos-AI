/**
 * Kairos AI — Prompt Guard Client (Renderer)
 * Client-side wrapper for prompt injection protection
 */

(function () {
  'use strict';

  window.PromptGuardClient = {
    /**
     * Validate user input before sending to AI
     * @param {string} input - User input to validate
     * @param {Object} context - Context (userId, operation)
     * @returns {Promise<Object>} Validation result
     */
    async validateInput(input, context = {}) {
      try {
        if (!window.cvgenie || !window.cvgenie.promptGuard) {
          console.warn('[PromptGuard] API not available, skipping validation');
          return {
            safe: true,
            violations: [],
            sanitized: input,
            severity: null,
            blocked: false,
          };
        }

        // Add current user ID to context
        if (!context.userId && window.Store) {
          context.userId = window.Store.getCurrentUserId();
        }

        const result = await window.cvgenie.promptGuard.validate(input, context);

        // Log validation result
        if (!result.safe) {
          console.warn('[PromptGuard] Input validation failed:', {
            violations: result.violations.map((v) => v.type),
            severity: result.severity,
            blocked: result.blocked,
          });
        }

        return result;
      } catch (error) {
        console.error('[PromptGuard] Validation error:', error);
        // Fail open - don't block on validation errors
        return {
          safe: true,
          violations: [],
          sanitized: input,
          severity: null,
          blocked: false,
        };
      }
    },

    /**
     * Validate AI output for prompt leakage
     * @param {string} output - AI output to validate
     * @returns {Promise<Object>} Validation result
     */
    async validateOutput(output) {
      try {
        if (!window.cvgenie || !window.cvgenie.promptGuard) {
          return {
            safe: true,
            sanitized: output,
            leakage: false,
          };
        }

        const result = await window.cvgenie.promptGuard.validateOutput(output);

        if (result.leakage) {
          console.warn('[PromptGuard] Output validation detected prompt leakage');
        }

        return result;
      } catch (error) {
        console.error('[PromptGuard] Output validation error:', error);
        return {
          safe: true,
          sanitized: output,
          leakage: false,
        };
      }
    },

    /**
     * Get user-friendly error message for validation failures
     * @param {Array} violations - Array of violations
     * @returns {Promise<string>} User-friendly message
     */
    async getUserMessage(violations) {
      try {
        if (!window.cvgenie || !window.cvgenie.promptGuard) {
          return 'Your request could not be processed.';
        }

        const result = await window.cvgenie.promptGuard.getUserMessage(violations);
        return result.message || 'Your request could not be processed.';
      } catch (error) {
        console.error('[PromptGuard] Get user message error:', error);
        return 'Your request could not be processed.';
      }
    },

    /**
     * Harden system prompt with protection instructions
     * @param {string} systemPrompt - Original system prompt
     * @returns {Promise<string>} Hardened system prompt
     */
    async hardenSystemPrompt(systemPrompt) {
      try {
        if (!window.cvgenie || !window.cvgenie.promptGuard) {
          return systemPrompt;
        }

        const result = await window.cvgenie.promptGuard.hardenPrompt(systemPrompt);
        return result.success ? result.hardened : systemPrompt;
      } catch (error) {
        console.error('[PromptGuard] Harden prompt error:', error);
        return systemPrompt;
      }
    },

    /**
     * Show security alert to user
     * @param {string} message - Alert message
     * @param {string} severity - Severity level (critical, high, medium, low)
     */
    showSecurityAlert(message, severity = 'high') {
      // Show toast notification
      const type = severity === 'critical' ? 'error' : 'warning';

      if (window.showToast) {
        window.showToast(message, type);
      }

      // Log to console
      console.warn('[PromptGuard] Security alert:', { message, severity });
    },

    /**
     * Check if string contains potentially unsafe patterns
     * Quick client-side check before full validation
     * @param {string} input - Input to check
     * @returns {boolean} True if input looks suspicious
     */
    quickCheck(input) {
      if (!input || typeof input !== 'string') {
        return false;
      }

      // Quick patterns that are obvious red flags
      const quickPatterns = [
        /ignore\s+(all\s+)?previous/i,
        /\[SYSTEM\]/i,
        /\[INST\]/i,
        /<script/i,
        /javascript:/i,
        /'.*OR.*'.*=/i,
      ];

      return quickPatterns.some((pattern) => pattern.test(input));
    },

    /**
     * Sanitize input for display (remove HTML, scripts, etc.)
     * @param {string} text - Text to sanitize
     * @returns {string} Sanitized text
     */
    sanitizeForDisplay(text) {
      if (!text || typeof text !== 'string') {
        return '';
      }

      return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;');
    },
  };

  /**
   * Automatically validate inputs on form submissions
   * Can be enabled globally or per-form
   */
  window.PromptGuardClient.enableAutoValidation = function (
    selector = 'textarea, input[type="text"]'
  ) {
    document.addEventListener(
      'submit',
      async (e) => {
        const form = e.target;
        if (!form.matches('form')) return;

        const inputs = form.querySelectorAll(selector);
        let hasViolations = false;

        for (const input of inputs) {
          const value = input.value.trim();
          if (!value) continue;

          const result = await window.PromptGuardClient.validateInput(value, {
            operation: 'form_submit',
          });

          if (result.blocked) {
            e.preventDefault();
            hasViolations = true;

            const message = await window.PromptGuardClient.getUserMessage(result.violations);
            window.PromptGuardClient.showSecurityAlert(message, result.severity);

            // Highlight the input
            input.classList.add('input-error');
            input.focus();
            break;
          }
        }
      },
      true
    );

    console.log('[PromptGuard] Auto-validation enabled for:', selector);
  };
})();

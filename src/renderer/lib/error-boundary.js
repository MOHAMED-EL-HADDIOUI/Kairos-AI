/**
 * Kairos AI — Error Boundary for Renderer Process
 * Captures and reports errors from the renderer to main process
 */

(function () {
  'use strict';

  class ErrorBoundary {
    constructor() {
      this.isInitialized = false;
      this.errorQueue = [];
      this.isReporting = false;
    }

    /**
     * Initialize error handlers
     */
    init() {
      if (this.isInitialized) return;

      // Catch synchronous errors
      window.addEventListener('error', (event) => {
        this.handleError(event.error || new Error(event.message), {
          type: 'windowError',
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno,
        });
        event.preventDefault(); // Prevent default error handling
      });

      // Catch async errors (unhandled promise rejections)
      window.addEventListener('unhandledrejection', (event) => {
        this.handleError(event.reason || new Error('Unhandled Promise Rejection'), {
          type: 'unhandledRejection',
          promise: event.promise.toString(),
        });
        event.preventDefault();
      });

      this.isInitialized = true;
      console.log('[ErrorBoundary] Initialized');
    }

    /**
     * Handle error and report to main process
     * @param {Error} error - Error object
     * @param {object} context - Additional context
     */
    async handleError(error, context = {}) {
      try {
        const errorData = this.buildErrorData(error, context);

        // Queue the error
        this.errorQueue.push(errorData);

        // Report to main process (async, non-blocking)
        this.reportErrors().catch((err) => {
          console.error('[ErrorBoundary] Failed to report error:', err);
        });

        // Show user-friendly error UI
        this.showErrorToast(error);

        // Log to console for debugging
        console.error('[ErrorBoundary] Caught error:', error);
      } catch (handlerError) {
        // Fallback if error handler itself fails
        console.error('[ErrorBoundary] Handler failed:', handlerError);
        console.error('[ErrorBoundary] Original error:', error);
      }
    }

    /**
     * Build structured error data
     * @private
     */
    buildErrorData(error, context) {
      const isError = error instanceof Error;

      return {
        error_type: context.type || 'error',
        error_message: isError ? error.message : String(error),
        error_stack: isError ? error.stack : null,
        error_code: error.code || error.errno || null,
        context: JSON.stringify({
          ...context,
          url: window.location.href,
          userAgent: navigator.userAgent,
          timestamp: new Date().toISOString(),
          memory: performance.memory
            ? {
                used: performance.memory.usedJSHeapSize,
                total: performance.memory.totalJSHeapSize,
                limit: performance.memory.jsHeapSizeLimit,
              }
            : null,
        }),
        timestamp: Date.now(),
      };
    }

    /**
     * Report errors to main process
     * @private
     */
    async reportErrors() {
      if (this.isReporting || this.errorQueue.length === 0) return;

      this.isReporting = true;

      try {
        while (this.errorQueue.length > 0) {
          const errorData = this.errorQueue.shift();

          if (window.cvgenie && window.cvgenie.error) {
            await window.cvgenie.error.report(errorData);
          }
        }
      } catch (error) {
        console.error('[ErrorBoundary] Reporting failed:', error);
      } finally {
        this.isReporting = false;
      }
    }

    /**
     * Show user-friendly error toast
     * @private
     */
    showErrorToast(error) {
      try {
        const message = this.getUserFriendlyMessage(error);

        // Create toast element
        const toast = document.createElement('div');
        toast.className = 'error-toast';
        toast.innerHTML = `
          <div class="toast-content">
            <span class="toast-icon">⚠️</span>
            <div class="toast-message">
              <strong>Something went wrong</strong>
              <p>${message}</p>
            </div>
            <button class="toast-close" onclick="this.closest('.error-toast').remove()">
              ×
            </button>
          </div>
        `;

        // Add toast to DOM
        document.body.appendChild(toast);

        // Auto-dismiss after 5 seconds
        setTimeout(() => {
          if (toast.parentNode) {
            toast.remove();
          }
        }, 5000);

        // Add animation
        setTimeout(() => {
          toast.classList.add('show');
        }, 10);
      } catch (error) {
        console.error('[ErrorBoundary] Failed to show toast:', error);
      }
    }

    /**
     * Get user-friendly error message
     * @private
     */
    getUserFriendlyMessage(error) {
      const message = error.message || String(error);
      const code = error.code || '';

      // Database errors
      if (message.includes('SQLITE') || message.includes('database')) {
        return 'A database error occurred. Your changes may not have been saved.';
      }

      // Network errors
      if (code === 'ENOTFOUND' || code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
        return 'Unable to connect to the server. Please check your internet connection.';
      }

      if (message.includes('fetch') || message.includes('Failed to fetch')) {
        return 'Network request failed. Please try again.';
      }

      // File system errors
      if (code === 'ENOENT') {
        return 'The requested file could not be found.';
      }

      if (code === 'EACCES' || code === 'EPERM') {
        return 'Permission denied. Please check file permissions.';
      }

      // Validation errors
      if (message.includes('validation') || message.includes('invalid')) {
        return 'Invalid input. Please check your data and try again.';
      }

      // Generic message
      return 'An unexpected error occurred. The app will try to recover automatically.';
    }

    /**
     * Manually report an error (for try-catch blocks)
     * @param {Error} error - Error to report
     * @param {object} context - Additional context
     */
    report(error, context = {}) {
      this.handleError(error, { ...context, type: 'manual' });
    }
  }

  // Create global instance
  window.ErrorBoundary = new ErrorBoundary();

  // Export for use in other modules
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ErrorBoundary;
  }
})();

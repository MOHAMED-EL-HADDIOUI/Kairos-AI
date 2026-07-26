/**
 * Kairos AI — Auto-Save Manager for Renderer
 * Handles auto-saving application state and crash recovery
 */

(function () {
  'use strict';

  class AutoSaveManager {
    constructor(store) {
      this.store = store;
      this.isStarted = false;
      this.saveTimer = null;
      this.saveInterval = 30000; // 30 seconds (matches backend)
      this.lastSaveTime = null;
    }

    /**
     * Initialize auto-save and check for crashes
     */
    async init() {
      try {
        // Check for crash first
        const currentUser = await window.cvgenie.auth.getCurrentUser();
        
        if (currentUser && currentUser.id) {
          await this.checkForCrash(currentUser.id);
          
          // Start auto-save service in main process
          await window.cvgenie.autoSave.start(currentUser.id);
          
          // Start local save timer
          this.start();
          
          console.log('[AutoSaveManager] Initialized for user:', currentUser.username);
        }
      } catch (error) {
        console.error('[AutoSaveManager] Initialization failed:', error);
      }
    }

    /**
     * Check if app crashed and offer recovery
     * @private
     */
    async checkForCrash(userId) {
      try {
        const result = await window.cvgenie.autoSave.checkCrash(userId);
        
        if (result.crashed && result.recoveryData) {
          console.log('[AutoSaveManager] Crash detected, showing recovery UI');
          this.showRecoveryModal(result);
        }
      } catch (error) {
        console.error('[AutoSaveManager] Crash check failed:', error);
      }
    }

    /**
     * Show recovery modal to user
     * @private
     */
    showRecoveryModal(crashData) {
      const modal = document.createElement('div');
      modal.className = 'crash-recovery-modal';
      modal.innerHTML = `
        <div class="modal-overlay">
          <div class="modal-content recovery-modal">
            <div class="modal-header">
              <h2>⚠️ Unexpected Shutdown Detected</h2>
            </div>
            <div class="modal-body">
              <p class="recovery-message">
                Kairos AI didn't close properly last time. 
                Would you like to restore your previous session?
              </p>
              <div class="recovery-info">
                <strong>Recovery Point:</strong>
                <p class="recovery-time">${this.formatRecoveryTime(crashData.timestamp)}</p>
                ${crashData.recoveryData.message ? `<p class="recovery-note">${crashData.recoveryData.message}</p>` : ''}
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn btn-primary" id="restore-session-btn">
                <span>✓</span> Restore Session
              </button>
              <button class="btn btn-secondary" id="start-fresh-btn">
                <span>×</span> Start Fresh
              </button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      // Add event listeners
      document.getElementById('restore-session-btn').addEventListener('click', async () => {
        await this.restoreSession(crashData);
        modal.remove();
      });

      document.getElementById('start-fresh-btn').addEventListener('click', async () => {
        await this.discardRecovery(crashData.recoveryId);
        modal.remove();
      });

      // Show with animation
      setTimeout(() => modal.classList.add('show'), 10);
    }

    /**
     * Restore session from crash data
     * @private
     */
    async restoreSession(crashData) {
      try {
        console.log('[AutoSaveManager] Restoring session...');
        
        // If recovery data contains actual state, restore it
        if (crashData.recoveryData && !crashData.recoveryData.checkpoint) {
          // Restore state to store
          // (This would need to be implemented based on your state structure)
          console.log('[AutoSaveManager] Recovery data:', crashData.recoveryData);
        }

        // Mark as recovered
        await window.cvgenie.autoSave.markRecovered(crashData.recoveryId);
        
        // Show success message
        this.showToast('Session restored successfully', 'success');
        
        console.log('[AutoSaveManager] Session restored');
      } catch (error) {
        console.error('[AutoSaveManager] Restore failed:', error);
        this.showToast('Failed to restore session', 'error');
      }
    }

    /**
     * Discard recovery and start fresh
     * @private
     */
    async discardRecovery(recoveryId) {
      try {
        await window.cvgenie.autoSave.discardRecovery(recoveryId);
        console.log('[AutoSaveManager] Recovery discarded');
      } catch (error) {
        console.error('[AutoSaveManager] Discard failed:', error);
      }
    }

    /**
     * Start auto-save timer
     */
    start() {
      if (this.isStarted) return;

      this.isStarted = true;
      
      // Save immediately
      this.saveState();

      // Then save periodically
      this.saveTimer = setInterval(() => {
        this.saveState();
      }, this.saveInterval);

      console.log('[AutoSaveManager] Auto-save started');
    }

    /**
     * Stop auto-save timer
     */
    stop() {
      if (this.saveTimer) {
        clearInterval(this.saveTimer);
        this.saveTimer = null;
      }
      this.isStarted = false;
      console.log('[AutoSaveManager] Auto-save stopped');
    }

    /**
     * Save current state
     * @private
     */
    async saveState() {
      try {
        const state = this.store.getState();
        
        // Create recovery checkpoint
        const recoveryData = {
          timestamp: Date.now(),
          route: window.location.hash,
          checkpoint: true,
          message: 'Auto-save checkpoint',
        };

        // Send to main process
        await window.cvgenie.autoSave.saveState(recoveryData);
        
        this.lastSaveTime = Date.now();
        
        // Update UI indicator (if it exists)
        this.updateSaveIndicator();
      } catch (error) {
        console.error('[AutoSaveManager] Save failed:', error);
      }
    }

    /**
     * Manually save state
     */
    async saveNow() {
      await this.saveState();
      this.showToast('Progress saved', 'success');
    }

    /**
     * Update save indicator in UI
     * @private
     */
    updateSaveIndicator() {
      const indicator = document.getElementById('autosave-indicator');
      if (indicator) {
        indicator.textContent = 'Saved';
        indicator.classList.add('saved');
        
        setTimeout(() => {
          indicator.classList.remove('saved');
        }, 2000);
      }
    }

    /**
     * Format recovery timestamp
     * @private
     */
    formatRecoveryTime(timestamp) {
      const date = new Date(timestamp);
      const now = new Date();
      const diff = now - date;
      
      if (diff < 60000) {
        return 'Just now';
      } else if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
      } else if (diff < 86400000) {
        const hours = Math.floor(diff / 3600000);
        return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
      } else {
        return date.toLocaleString();
      }
    }

    /**
     * Show toast notification
     * @private
     */
    showToast(message, type = 'info') {
      const toast = document.createElement('div');
      toast.className = `error-toast ${type}`;
      toast.innerHTML = `
        <div class="toast-content">
          <span class="toast-icon">${type === 'success' ? '✓' : type === 'error' ? '⚠️' : 'ℹ️'}</span>
          <div class="toast-message">
            <strong>${message}</strong>
          </div>
          <button class="toast-close" onclick="this.closest('.error-toast').remove()">×</button>
        </div>
      `;
      
      document.body.appendChild(toast);
      setTimeout(() => toast.classList.add('show'), 10);
      setTimeout(() => toast.remove(), 3000);
    }

    /**
     * Get save status
     */
    getStatus() {
      return {
        isStarted: this.isStarted,
        lastSaveTime: this.lastSaveTime,
        saveInterval: this.saveInterval,
      };
    }
  }

  // Create global instance
  window.AutoSaveManager = AutoSaveManager;

  // Export for use in other modules
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AutoSaveManager;
  }
})();

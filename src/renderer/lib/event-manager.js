/**
 * Kairos AI — Event Listener Manager
 * Prevents memory leaks by tracking and cleaning up event listeners
 */

class EventListenerManager {
  constructor() {
    this.listeners = new WeakMap();
    this.viewListeners = new Map(); // viewId -> Set of cleanup functions
  }

  /**
   * Add tracked event listener to element
   * @param {HTMLElement} element - DOM element
   * @param {string} event - Event name
   * @param {Function} handler - Event handler
   * @param {Object} options - Event options
   * @param {string} viewId - Optional view identifier for bulk cleanup
   */
  add(element, event, handler, options = {}, viewId = null) {
    if (!element || !event || !handler) {
      console.error('[EventManager] Invalid parameters for addEventListener');
      return null;
    }

    // Add the event listener
    element.addEventListener(event, handler, options);

    // Create cleanup function
    const cleanup = () => {
      element.removeEventListener(event, handler, options);
    };

    // Track cleanup by view if provided
    if (viewId) {
      if (!this.viewListeners.has(viewId)) {
        this.viewListeners.set(viewId, new Set());
      }
      this.viewListeners.get(viewId).add(cleanup);
    }

    return cleanup;
  }

  /**
   * Remove all listeners for a specific view
   * @param {string} viewId - View identifier
   */
  cleanupView(viewId) {
    const cleanupFns = this.viewListeners.get(viewId);
    if (cleanupFns) {
      cleanupFns.forEach((fn) => fn());
      this.viewListeners.delete(viewId);
    }
  }

  /**
   * Clean up all tracked listeners
   */
  cleanupAll() {
    for (const [viewId, cleanupFns] of this.viewListeners.entries()) {
      cleanupFns.forEach((fn) => fn());
    }
    this.viewListeners.clear();
  }

  /**
   * Get listener count for debugging
   */
  getListenerCount(viewId = null) {
    if (viewId) {
      const cleanupFns = this.viewListeners.get(viewId);
      return cleanupFns ? cleanupFns.size : 0;
    }
    let total = 0;
    for (const cleanupFns of this.viewListeners.values()) {
      total += cleanupFns.size;
    }
    return total;
  }

  /**
   * Helper: Delegate event listener (more efficient for dynamic content)
   * @param {HTMLElement} parent - Parent element
   * @param {string} selector - Child selector
   * @param {string} event - Event name
   * @param {Function} handler - Event handler
   * @param {string} viewId - View identifier
   */
  delegate(parent, selector, event, handler, viewId = null) {
    const delegatedHandler = (e) => {
      const target = e.target.closest(selector);
      if (target) {
        handler.call(target, e);
      }
    };

    return this.add(parent, event, delegatedHandler, false, viewId);
  }
}

// Global instance
if (typeof window !== 'undefined') {
  window.EventManager = new EventListenerManager();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = EventListenerManager;
}

/**
 * Kairos AI — Keyboard Navigation Manager
 * Implements WCAG AA keyboard accessibility
 */

class KeyboardNavigationManager {
  constructor() {
    this.activeModal = null;
    this.activeDropdown = null;
    this.focusTrap = null;
    this.init();
  }

  init() {
    document.addEventListener('keydown', this.handleGlobalKeydown.bind(this));

    // Focus visible styles
    this.addFocusVisibleStyles();
  }

  /**
   * Global keyboard handler
   */
  handleGlobalKeydown(e) {
    // Escape key - close modals, dropdowns, overlays
    if (e.key === 'Escape') {
      this.handleEscape(e);
    }

    // Tab key - focus management
    if (e.key === 'Tab') {
      this.handleTab(e);
    }

    // Enter/Space - activate buttons, links
    if (e.key === 'Enter' || e.key === ' ') {
      this.handleActivation(e);
    }

    // Arrow keys - navigate lists, dropdowns
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      this.handleArrowKeys(e);
    }

    // Ctrl+K - command palette
    if (e.ctrlKey && e.key === 'k') {
      e.preventDefault();
      this.openCommandPalette();
    }
  }

  /**
   * Handle Escape key
   */
  handleEscape(e) {
    // Close active modal
    const modal = document.querySelector('.modal.active, .overlay.active');
    if (modal) {
      e.preventDefault();
      this.closeModal(modal);
      return;
    }

    // Close active dropdown
    const dropdown = document.querySelector('.dropdown.active, .lang-dropdown.active');
    if (dropdown) {
      e.preventDefault();
      dropdown.classList.remove('active');
      this.activeDropdown = null;
      return;
    }

    // Close command palette
    const cmdPalette = document.querySelector('#kairos-cmd-palette');
    if (cmdPalette && cmdPalette.style.display !== 'none') {
      e.preventDefault();
      cmdPalette.style.display = 'none';
    }
  }

  /**
   * Handle Tab key for focus management
   */
  handleTab(e) {
    // If in modal, trap focus within modal
    if (this.activeModal) {
      const focusableElements = this.getFocusableElements(this.activeModal);
      if (focusableElements.length === 0) {
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey) {
        // Shift+Tab - backward
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab - forward
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    }
  }

  /**
   * Handle Enter/Space activation
   */
  handleActivation(e) {
    const target = e.target;

    // Skip if in text input
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
      if (e.key === ' ') {
        return; // Allow space in text fields
      }
    }

    // Activate buttons with Space
    if (target.tagName === 'BUTTON' && e.key === ' ') {
      e.preventDefault();
      target.click();
    }

    // Activate custom interactive elements
    if (
      target.hasAttribute('role') &&
      ['button', 'menuitem', 'option'].includes(target.getAttribute('role'))
    ) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        target.click();
      }
    }
  }

  /**
   * Handle arrow key navigation
   */
  handleArrowKeys(e) {
    const target = e.target;

    // Dropdown navigation
    if (target.closest('.dropdown, .lang-dropdown')) {
      this.handleDropdownArrows(e, target);
      return;
    }

    // List navigation
    if (target.closest('[role="listbox"], [role="menu"]')) {
      this.handleListArrows(e, target);
      return;
    }

    // Kanban board navigation
    if (target.closest('.job-tracker-pipeline')) {
      this.handleKanbanArrows(e, target);
      return;
    }
  }

  /**
   * Navigate dropdown with arrows
   */
  handleDropdownArrows(e, target) {
    const dropdown = target.closest('.dropdown, .lang-dropdown');
    const options = Array.from(
      dropdown.querySelectorAll('[role="menuitem"], .dropdown-item, .lang-option')
    );

    if (options.length === 0) {
      return;
    }

    const currentIndex = options.indexOf(target);
    let nextIndex = currentIndex;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      nextIndex = (currentIndex + 1) % options.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextIndex = currentIndex - 1;
      if (nextIndex < 0) {
        nextIndex = options.length - 1;
      }
    }

    options[nextIndex].focus();
  }

  /**
   * Navigate list with arrows
   */
  handleListArrows(e, target) {
    const list = target.closest('[role="listbox"], [role="menu"]');
    const items = Array.from(list.querySelectorAll('[role="option"], [role="menuitem"]'));

    const currentIndex = items.indexOf(target);
    let nextIndex = currentIndex;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      nextIndex = Math.min(currentIndex + 1, items.length - 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextIndex = Math.max(currentIndex - 1, 0);
    }

    items[nextIndex].focus();
  }

  /**
   * Navigate Kanban board with arrows
   */
  handleKanbanArrows(e, target) {
    const card = target.closest('.job-card');
    if (!card) {
      return;
    }

    const column = card.closest('.pipeline-column');
    const allCards = Array.from(column.querySelectorAll('.job-card'));
    const currentIndex = allCards.indexOf(card);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextCard = allCards[currentIndex + 1];
      if (nextCard) {
        nextCard.focus();
        nextCard.setAttribute('tabindex', '0');
        card.setAttribute('tabindex', '-1');
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevCard = allCards[currentIndex - 1];
      if (prevCard) {
        prevCard.focus();
        prevCard.setAttribute('tabindex', '0');
        card.setAttribute('tabindex', '-1');
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.moveCardBetweenColumns(card, e.key === 'ArrowRight' ? 1 : -1);
    }
  }

  /**
   * Move job card between Kanban columns
   */
  moveCardBetweenColumns(card, direction) {
    const currentColumn = card.closest('.pipeline-column');
    const allColumns = Array.from(document.querySelectorAll('.pipeline-column'));
    const currentIndex = allColumns.indexOf(currentColumn);
    const targetIndex = currentIndex + direction;

    if (targetIndex >= 0 && targetIndex < allColumns.length) {
      const targetColumn = allColumns[targetIndex];
      const targetBody = targetColumn.querySelector('.pipeline-body');

      if (targetBody) {
        targetBody.appendChild(card);
        card.focus();

        // Update stage in store
        const jobId = card.dataset.jobId;
        const newStage = targetColumn.dataset.stage;
        if (jobId && newStage && window.Store) {
          window.Store.updateJobStage(jobId, newStage);
        }
      }
    }
  }

  /**
   * Close modal and restore focus
   */
  closeModal(modal) {
    modal.classList.remove('active');
    this.activeModal = null;

    // Restore focus to trigger element
    if (this.focusTrap && this.focusTrap.triggerElement) {
      this.focusTrap.triggerElement.focus();
    }
    this.focusTrap = null;
  }

  /**
   * Open modal with focus trap
   */
  openModal(modal, triggerElement = null) {
    this.activeModal = modal;
    modal.classList.add('active');

    this.focusTrap = {
      triggerElement: triggerElement || document.activeElement,
    };

    // Focus first focusable element
    const focusableElements = this.getFocusableElements(modal);
    if (focusableElements.length > 0) {
      focusableElements[0].focus();
    }
  }

  /**
   * Get all focusable elements in container
   */
  getFocusableElements(container) {
    const selector =
      'a[href], button:not([disabled]), textarea:not([disabled]), ' +
      'input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

    return Array.from(container.querySelectorAll(selector)).filter(
      (el) => el.offsetParent !== null
    ); // Filter out hidden elements
  }

  /**
   * Add focus-visible styles
   */
  addFocusVisibleStyles() {
    if (!document.querySelector('#kairos-keyboard-styles')) {
      const style = document.createElement('style');
      style.id = 'kairos-keyboard-styles';
      style.textContent = `
        /* Focus visible styles for keyboard navigation */
        *:focus-visible {
          outline: 3px solid var(--k-violet, #7c3aed);
          outline-offset: 2px;
          border-radius: 4px;
        }

        button:focus-visible,
        a:focus-visible,
        [role="button"]:focus-visible {
          outline: 3px solid var(--k-violet, #7c3aed);
          outline-offset: 2px;
          box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.2);
        }

        input:focus-visible,
        textarea:focus-visible,
        select:focus-visible {
          outline: 2px solid var(--k-violet, #7c3aed);
          outline-offset: 1px;
          border-color: var(--k-violet, #7c3aed);
        }

        /* Skip link */
        .skip-link {
          position: absolute;
          top: -40px;
          left: 0;
          background: var(--k-violet, #7c3aed);
          color: white;
          padding: 8px 16px;
          text-decoration: none;
          z-index: 10000;
        }

        .skip-link:focus {
          top: 0;
        }
      `;
      document.head.appendChild(style);
    }
  }

  /**
   * Open command palette
   */
  openCommandPalette() {
    const palette = document.querySelector('#kairos-cmd-palette');
    if (palette) {
      palette.style.display = 'flex';
      const input = palette.querySelector('input');
      if (input) {
        input.focus();
      }
    } else {
      // Trigger global search button
      const searchBtn = document.querySelector('#btn-open-cmd');
      if (searchBtn) {
        searchBtn.click();
      }
    }
  }

  /**
   * Add skip link to page
   */
  addSkipLink() {
    if (!document.querySelector('.skip-link')) {
      const skipLink = document.createElement('a');
      skipLink.className = 'skip-link';
      skipLink.href = '#kairos-main-viewport';
      skipLink.textContent = 'Skip to main content';
      document.body.insertBefore(skipLink, document.body.firstChild);
    }
  }
}

// Initialize keyboard navigation
if (typeof window !== 'undefined') {
  window.KairosKeyboardNav = new KeyboardNavigationManager();

  // Add skip link when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.KairosKeyboardNav.addSkipLink();
    });
  } else {
    window.KairosKeyboardNav.addSkipLink();
  }
}

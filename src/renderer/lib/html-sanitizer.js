// Kairos AI - Safe HTML Sanitization Utility
// Prevents XSS attacks by sanitizing user-generated content
/* global DOMPurify */

/**
 * HTML Sanitizer for XSS Prevention
 * Use this for ALL user-generated content before inserting into DOM
 */
class HTMLSanitizer {
  /**
   * Sanitize HTML content with DOMPurify
   * @param {string} dirty - Untrusted HTML content
   * @param {object} options - DOMPurify configuration options
   * @returns {string} - Sanitized HTML safe for innerHTML
   */
  static sanitize(dirty, options = {}) {
    if (!dirty || typeof dirty !== 'string') {
      return '';
    }

    const defaultConfig = {
      ALLOWED_TAGS: [
        'b',
        'i',
        'em',
        'strong',
        'u',
        'code',
        'pre',
        'p',
        'br',
        'span',
        'div',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'ul',
        'ol',
        'li',
        'a',
        'blockquote',
      ],
      ALLOWED_ATTR: ['href', 'title', 'class'],
      ALLOW_DATA_ATTR: false,
      // The hyphen in the positive class is literal (last position); in the
      // negated class it must stay escaped so it is not parsed as a range.
      ALLOWED_URI_REGEXP:
        /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
      ...options,
    };

    return DOMPurify.sanitize(dirty, defaultConfig);
  }

  /**
   * Escape HTML special characters
   * Use this for plain text that should be displayed as-is
   * @param {string} text - Plain text to escape
   * @returns {string} - Escaped text safe for innerHTML
   */
  static escape(text) {
    if (!text || typeof text !== 'string') {
      return '';
    }

    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Set text content safely (preferred method - no HTML parsing)
   * @param {HTMLElement} element - DOM element
   * @param {string} text - Plain text content
   */
  static setText(element, text) {
    if (!element) return;
    element.textContent = text || '';
  }

  /**
   * Set HTML content with sanitization
   * ONLY use this if you actually need HTML rendering
   * For plain text, use setText() instead
   * @param {HTMLElement} element - DOM element
   * @param {string} html - HTML content to sanitize and insert
   * @param {object} options - DOMPurify configuration
   */
  static setHTML(element, html, options = {}) {
    if (!element) return;
    element.innerHTML = this.sanitize(html, options);
  }

  /**
   * Sanitize for code display (allows code tags but nothing else)
   * @param {string} code - Code content
   * @returns {string} - Sanitized code safe for display
   */
  static sanitizeCode(code) {
    return this.sanitize(code, {
      ALLOWED_TAGS: ['code', 'pre', 'span'],
      ALLOWED_ATTR: ['class'],
    });
  }

  /**
   * Sanitize markdown-like content (basic formatting only)
   * @param {string} markdown - Markdown content
   * @returns {string} - Sanitized HTML
   */
  static sanitizeMarkdown(markdown) {
    return this.sanitize(markdown, {
      ALLOWED_TAGS: [
        'b',
        'i',
        'em',
        'strong',
        'u',
        'code',
        'pre',
        'p',
        'br',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'ul',
        'ol',
        'li',
        'blockquote',
      ],
      ALLOWED_ATTR: [],
    });
  }

  /**
   * Strip all HTML tags (returns plain text only)
   * @param {string} html - HTML content
   * @returns {string} - Plain text with no HTML
   */
  static stripHTML(html) {
    if (!html || typeof html !== 'string') {
      return '';
    }

    const div = document.createElement('div');
    div.innerHTML = this.sanitize(html, { ALLOWED_TAGS: [] });
    return div.textContent || div.innerText || '';
  }
}

// Export for use in renderer process
if (typeof window !== 'undefined') {
  window.HTMLSanitizer = HTMLSanitizer;
}

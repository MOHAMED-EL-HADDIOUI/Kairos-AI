// Kairos AI — HTML escaping utility (XSS prevention)
// Pure functions: no DOM dependency, works in Node (tests) and the browser.
//
// Use for ANY untrusted text interpolated into innerHTML templates:
//   - escapeHtml()  → text node content
//   - escapeAttr()  → HTML attribute values (quotes are escaped too)
//
// Existing per-view local helpers (agents-view, career-hub-view, chat-view,
// cover-letter-view, knowledge-view, notifications-profile, prompt-library-view)
// remain in place; this module is the shared, tested implementation for files
// that lack one and for new code.

(function (root) {
  'use strict';

  const escapeHtml = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const escapeAttr = (str) => escapeHtml(str);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { escapeHtml, escapeAttr };
  }
  if (typeof window !== 'undefined') {
    window.escapeHtml = escapeHtml;
    window.escapeAttr = escapeAttr;
  }
})(typeof window !== 'undefined' ? window : globalThis);
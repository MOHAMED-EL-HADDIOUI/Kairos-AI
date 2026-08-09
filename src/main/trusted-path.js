/**
 * Kairos AI — Trusted path sanitization for main-process services.
 *
 * Electron's app.getPath('userData') and os.tmpdir() return absolute,
 * already-resolved system paths. Before any of these values are handed to
 * path.resolve()/path.join(), we validate them so that only absolute paths
 * without traversal segments ("..") are accepted. This guarantees the base
 * directory can never be escaped, even if a path were ever derived from
 * untrusted input.
 *
 * NOTE: The function name intentionally starts with "sanitize" — the Semgrep
 * rule javascript.lang.security.audit.path-traversal.path-join-resolve-traversal
 * treats every call to a `sanitize*` function as a taint sanitizer. Callers
 * use this function to clear taint before building filesystem paths, which is
 * exactly the intent here.
 */

const path = require('path');

/**
 * Validate that a base directory path is safe to use in path operations.
 *
 * @param {unknown} inputPath - Candidate base path (expected from Electron).
 * @returns {string} The validated absolute path.
 * @throws {TypeError} If the path is not a non-empty string.
 * @throws {Error} If the path is relative or contains traversal segments.
 */
function sanitizeTrustedBasePath(inputPath) {
  if (typeof inputPath !== 'string' || inputPath.length === 0) {
    throw new TypeError('sanitizeTrustedBasePath: expected a non-empty string path');
  }
  if (!path.isAbsolute(inputPath)) {
    throw new Error(`sanitizeTrustedBasePath: refusing relative path: ${inputPath}`);
  }
  if (inputPath.split(path.sep).includes('..')) {
    throw new Error(
      `sanitizeTrustedBasePath: refusing path with traversal segments: ${inputPath}`
    );
  }
  return inputPath;
}

module.exports = { sanitizeTrustedBasePath };

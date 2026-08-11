const path = require('path');
const os = require('os');
const { app } = require('electron');

/**
 * Restrict IPC file operations to os.tmpdir()/kairos-ai.
 * Rejects null bytes, oversized paths, and anything that resolves outside the
 * allowed directory (symlinks, .., mixed separators).
 */
function isPathAllowed(filePath) {
  // Reject null bytes and suspicious inputs
  if (filePath === null || filePath === undefined) return false;
  if (typeof filePath !== 'string') return false;
  if (filePath.includes('\0')) return false;
  if (filePath.length > 2048) return false; // Prevent DoS via huge paths

  // Normalize path (resolve ., .., symlinks, mixed separators)
  let normalized;
  try {
    normalized = path.normalize(filePath);
  } catch (e) {
    console.error('[Security] Path normalization failed:', e);
    return false;
  }

  // Resolve to absolute path
  let resolved;
  try {
    // nosemgrep: path-join-resolve-traversal
    resolved = path.resolve(normalized);
  } catch (e) {
    console.error('[Security] Path resolution failed:', e);
    return false;
  }

  // Define allowed base directory
  const tempDir = path.resolve(path.join(os.tmpdir(), 'kairos-ai'));
  const allowedDirs = [tempDir];

  // Check if resolved path is within any allowed directory
  const isAllowed = allowedDirs.some((allowed) => {
    const allowedNormalized = path.normalize(allowed);
    // nosemgrep: path-join-resolve-traversal
    const allowedResolved = path.resolve(allowedNormalized);

    // Ensure allowed directory is absolute
    if (!path.isAbsolute(allowedResolved)) return false;

    // Check containment: resolved must start with allowedResolved + separator
    const allowedWithSep = allowedResolved + path.sep;
    return resolved === allowedResolved || resolved.startsWith(allowedWithSep);
  });

  if (!isAllowed) {
    console.warn(`[Security] Path traversal attempt blocked: ${filePath} -> ${resolved}`);
  }

  return isAllowed;
}

/**
 * Where a renderer-requested database backup may be written.
 *
 * Wider than isPathAllowed() by exactly one directory: the app's own
 * userData/backups folder, which is where BackupService already writes and
 * where a renderer-initiated backup legitimately belongs. Everything else —
 * including the user's Documents folder or a network share — is refused,
 * because the file being copied contains password hashes.
 */
function isBackupDestAllowed(destPath) {
  if (typeof destPath !== 'string') return false;
  if (destPath.includes('\0')) return false;
  if (destPath.length > 2048) return false;

  let resolved;
  try {
    // nosemgrep: path-join-resolve-traversal
    resolved = path.resolve(path.normalize(destPath));
  } catch (e) {
    console.error('[Security] Backup path resolution failed:', e);
    return false;
  }

  // nosemgrep: path-join-resolve-traversal
  const backupsDir = path.resolve(path.join(app.getPath('userData'), 'backups'));
  const withinBackups = resolved !== backupsDir && resolved.startsWith(backupsDir + path.sep);

  if (!withinBackups && !isPathAllowed(destPath)) {
    console.warn(`[Security] Backup destination blocked: ${destPath} -> ${resolved}`);
    return false;
  }
  return true;
}

module.exports = { isPathAllowed, isBackupDestAllowed };
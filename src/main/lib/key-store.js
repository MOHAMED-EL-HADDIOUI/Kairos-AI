// Kairos AI - Database encryption key store.
// Creates a random 256-bit key on first use and persists it either
// OS-encrypted via Electron safeStorage (preferred) or, when the OS
// keystore is unavailable, in plaintext with a warning.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const KEY_HEX_LENGTH = 64;

function isValidKey(key) {
  return typeof key === 'string' && /^[0-9a-f]{64}$/.test(key);
}

/**
 * @returns {string} 64-char hex key, loaded or freshly generated.
 * @throws when the key file is unreadable.
 */
function loadOrCreateKey({ safeStorage, userDataPath, logger = console }) {
  // userDataPath is a system path from Electron's app.getPath('userData');
  // the file name is a hardcoded constant, not user input.
  const keyFile = path.join(userDataPath, 'kairos-key.bin'); // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
  const storage = safeStorage && safeStorage.isEncryptionAvailable ? safeStorage : null;

  const readStoredKey = () => {
    if (!fs.existsSync(keyFile)) return null;
    const raw = fs.readFileSync(keyFile);
    let key;
    if (storage) {
      try {
        key = storage.decryptString(raw);
      } catch {
        logger.error('[KeyStore] Failed to decrypt stored key, generating a new one');
        return null;
      }
    } else {
      key = raw.toString('utf8');
    }
    return isValidKey(key) ? key : null;
  };

  const createAndStoreKey = () => {
    const key = crypto.randomBytes(32).toString('hex');
    const useSecure = !!storage && storage.isEncryptionAvailable();
    const payload = useSecure ? storage.encryptString(key) : Buffer.from(key, 'utf8');
    fs.writeFileSync(keyFile, payload);
    if (!useSecure) {
      logger.warn('[KeyStore] safeStorage unavailable - database key stored in plaintext');
    }
    return key;
  };

  const existing = readStoredKey();
  if (existing) return existing;
  return createAndStoreKey();
}

module.exports = { loadOrCreateKey, isValidKey, KEY_HEX_LENGTH };
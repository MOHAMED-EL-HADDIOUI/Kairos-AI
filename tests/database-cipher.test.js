import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { loadOrCreateKey, isValidKey } from '../src/main/lib/key-store.js';
import KairosDatabase from '../src/database/database.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kairos-keytest-' + process.pid));
const keyFile = path.join(tmpDir, 'kairos-key.bin');

function fakeSafeStorage() {
  const map = new Map();
  return {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('enc:' + s),
    decryptString: (b) => (b.toString('utf8').startsWith('enc:') ? b.toString('utf8').slice(4) : null),
  };
}

describe('loadOrCreateKey', () => {
  const logger = { warn: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    if (fs.existsSync(keyFile)) fs.unlinkSync(keyFile);
    logger.warn.mockClear();
    logger.error.mockClear();
  });
  afterEach(() => {
    try {
      if (fs.existsSync(keyFile)) fs.unlinkSync(keyFile);
    } catch {}
  });

  it('creates a valid 256-bit key on first run', () => {
    const key = loadOrCreateKey({ safeStorage: null, userDataPath: tmpDir, logger });
    expect(isValidKey(key)).toBe(true);
    expect(fs.existsSync(keyFile)).toBe(true);
  });

  it('persists the key OS-encrypted via safeStorage when available', () => {
    const storage = fakeSafeStorage();
    loadOrCreateKey({ safeStorage: storage, userDataPath: tmpDir, logger });
    const raw = fs.readFileSync(keyFile).toString('utf8');
    expect(raw.startsWith('enc:')).toBe(true);
    expect(raw.slice(4)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('reuses the stored key across calls', () => {
    const storage = fakeSafeStorage();
    const first = loadOrCreateKey({ safeStorage: storage, userDataPath: tmpDir, logger });
    const second = loadOrCreateKey({ safeStorage: storage, userDataPath: tmpDir, logger });
    expect(second).toBe(first);
  });

  it('warns and stores plaintext when safeStorage is unavailable', () => {
    loadOrCreateKey({ safeStorage: null, userDataPath: tmpDir, logger });
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('plaintext'));
  });

  it('regenerates the key when the stored file is unreadable', () => {
    fs.writeFileSync(keyFile, Buffer.from('enc:' + 'garbage'));
    const key = loadOrCreateKey({ safeStorage: fakeSafeStorage(), userDataPath: tmpDir, logger });
    expect(isValidKey(key)).toBe(true);
  });
});

describe('KairosDatabase with encryption key', () => {
  const dbPath = path.join(tmpDir, 'kairos-enc.db');
  const key = crypto.randomBytes(32).toString('hex');

  afterEach(() => {
    for (const f of [dbPath, dbPath + '-wal', dbPath + '-shm']) {
      try {
        fs.unlinkSync(f);
      } catch {}
    }
  });

  it('writes and reads encrypted data with the same key', () => {
    const db = new KairosDatabase(dbPath, { key });
    db.init();
    db.run('INSERT INTO users (username, password_hash) VALUES (?, ?)', ['alice', 'hash']);
    const res = db.query('SELECT username FROM users WHERE username = ?', ['alice']);
    const row = res.rows;
    expect(row[0].username).toBe('alice');
    db.close();
  });

  it('does not store plaintext in the database file', () => {
    const db = new KairosDatabase(dbPath, { key });
    db.init();
    db.run('INSERT INTO users (username, password_hash) VALUES (?, ?)', ['secretuser', 'hash']);
    db.close();
    const raw = fs.readFileSync(dbPath, 'utf8');
    expect(raw.includes('secretuser')).toBe(false);
    expect(raw.includes('hash')).toBe(false);
  });

  it('fails to open the file without the key', () => {
    const db = new KairosDatabase(dbPath, { key });
    db.init();
    db.run('INSERT INTO users (username, password_hash) VALUES (?, ?)', ['bob', 'hash']);
    db.close();

    const wrong = new KairosDatabase(dbPath, { key: crypto.randomBytes(32).toString('hex') });
    expect(() => wrong.init()).toThrow(/not a database|cipher/i);
  });

  it('migrates a legacy plain database to encrypted on first open with a key', () => {
    const plainDb = new KairosDatabase(dbPath);
    plainDb.init();
    plainDb.run('INSERT INTO users (username, password_hash) VALUES (?, ?)', ['legacy', 'hash']);
    plainDb.close();

    const encrypted = new KairosDatabase(dbPath, { key });
    encrypted.init();
    const res = encrypted.query('SELECT username FROM users WHERE username = ?', ['legacy']);
    const row = res.rows;
    expect(row[0].username).toBe('legacy');
    encrypted.close();

    const raw = fs.readFileSync(dbPath, 'utf8');
    expect(raw.includes('legacy')).toBe(false);

    const reopened = new KairosDatabase(dbPath, { key });
    reopened.init();
    const againRes = reopened.query('SELECT username FROM users WHERE username = ?', ['legacy']);
    const again = againRes.rows;
    expect(again[0].username).toBe('legacy');
    reopened.close();
  });
});

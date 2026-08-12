// Kairos AI v3.1 — SQLite Database Manager (Main Process)
// Production-grade database with better-sqlite3-multiple-ciphers, the
// drop-in SQLCipher-capable fork of better-sqlite3. Unencrypted by default;
// pass `{ key }` to encrypt the database at rest (cipher support).

const Database = require('better-sqlite3-multiple-ciphers');
const path = require('path');
const fs = require('fs');

class KairosDatabase {
  constructor(dbPath, options = {}) {
    this.dbPath = dbPath;
    this.path = dbPath; // Expose path for BackupService
    this.db = null;
    this.isInitialized = false;
    this.options = {
      verbose: options.verbose || false,
      readonly: options.readonly || false,
      key: options.key || null,
    };
  }

  /**
   * Set the encryption key before init(). Required when the key can only be
   * obtained after app start (e.g. Electron safeStorage needs app ready).
   */
  setEncryptionKey(key) {
    this.options.key = key;
    return this;
  }

  /**
   * Initialize database connection and schema
   */
  init() {
    if (this.isInitialized) return true;

    try {
      // Ensure database directory exists
      const dbDir = path.dirname(this.dbPath);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }

      // Open database connection
      const dbParams = {
        readonly: this.options.readonly,
        verbose: this.options.verbose ? console.log : null,
      };
      this.db = new Database(this.dbPath, dbParams);

      // Encryption: set the key before any other pragma touches the file.
      // A plain (unencrypted) SQLite file rejects the key pragma on the
      // first read, so we reopen without a key and rekey it in place,
      // transparently migrating legacy databases on first launch.
      if (this.options.key) {
        const key =
          typeof this.options.key === 'string'
            ? this.options.key.replace(/'/g, "''")
            : String(this.options.key).replace(/'/g, "''");
        this.db.pragma(`key = '${key}'`);
        try {
          this.db.pragma('user_version');
        } catch {
          // Plain (unencrypted) legacy file: reopen without a key and
          // encrypt it in place via rekey.
          this.db.close();
          this.db = new Database(this.dbPath, dbParams);
          this.db.pragma(`rekey = '${key}'`);
        }
      }

      // Enable foreign keys
      this.db.pragma('foreign_keys = ON');

      // Performance optimizations
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = NORMAL');
      this.db.pragma('cache_size = -64000'); // 64MB cache

      // Initialize schema
      this.initializeSchema();

      this.isInitialized = true;
      console.log(`[Database] Initialized at ${this.dbPath}`);
      return true;
    } catch (error) {
      console.error('[Database] Initialization failed:', error);
      try {
        if (this.db) this.db.close();
      } catch {
        // Report the original failure; a stuck handle should not mask it.
      }
      throw error;
    }
  }

  /**
   * Load and execute schema from schema.sql
   */
  initializeSchema() {
    try {
      const schemaPath = path.join(__dirname, 'schema.sql');
      if (!fs.existsSync(schemaPath)) {
        throw new Error('schema.sql not found');
      }

      const schema = fs.readFileSync(schemaPath, 'utf-8');
      this.db.exec(schema);
      console.log('[Database] Schema initialized');

      // Run migrations after schema initialization
      this.runMigrations();
    } catch (error) {
      console.error('[Database] Schema initialization failed:', error);
      throw error;
    }
  }

  /**
   * Run all pending database migrations
   */
  runMigrations() {
    try {
      const migrationsDir = path.join(__dirname, 'migrations');
      if (!fs.existsSync(migrationsDir)) {
        console.log('[Database] No migrations directory found');
        return;
      }

      const migrationFiles = fs
        .readdirSync(migrationsDir)
        .filter((f) => f.endsWith('.sql'))
        .sort();

      if (migrationFiles.length === 0) {
        console.log('[Database] No migrations to run');
        return;
      }

      for (const file of migrationFiles) {
        const migrationPath = path.join(migrationsDir, file);
        const migration = fs.readFileSync(migrationPath, 'utf-8');

        try {
          this.db.exec(migration);
          console.log(`[Database] Applied migration: ${file}`);
        } catch (migrationError) {
          // Ignore "duplicate column" errors (migration already applied)
          if (migrationError.message.includes('duplicate column name')) {
            console.log(`[Database] Migration ${file} already applied, skipping`);
          } else {
            throw migrationError;
          }
        }
      }
    } catch (error) {
      console.error('[Database] Migration failed:', error);
      // Don't throw - migrations are optional enhancements
    }
  }

  /**
   * Execute SELECT query with retry logic for SQLITE_BUSY
   */
  query(sql, params = []) {
    if (!this.isInitialized) this.init();

    const MAX_RETRIES = 3;
    const RETRY_DELAY_MS = 100;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const stmt = this.db.prepare(sql);
        const rows = stmt.all(...params);
        return { success: true, rows };
      } catch (error) {
        // Handle SQLITE_BUSY and SQLITE_LOCKED
        if (error.code === 'SQLITE_BUSY' || error.code === 'SQLITE_LOCKED') {
          if (attempt < MAX_RETRIES) {
            const delay = RETRY_DELAY_MS * Math.pow(2, attempt);
            console.warn(
              `[Database] SQLITE_BUSY attempt ${attempt + 1}/${MAX_RETRIES}, retrying in ${delay}ms`
            );
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay);
            continue;
          }
        }

        console.error('[Database] Query error:', error.message);
        return { success: false, error: error.message, rows: [] };
      }
    }

    return { success: false, error: 'Query failed after retries', rows: [] };
  }

  /**
   * Execute INSERT, UPDATE, DELETE with retry logic
   */
  run(sql, params = []) {
    if (!this.isInitialized) this.init();

    const MAX_RETRIES = 3;
    const RETRY_DELAY_MS = 100;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const stmt = this.db.prepare(sql);
        const info = stmt.run(...params);
        return {
          success: true,
          changes: info.changes,
          lastInsertRowid: info.lastInsertRowid,
        };
      } catch (error) {
        // Handle SQLITE_BUSY and SQLITE_LOCKED
        if (error.code === 'SQLITE_BUSY' || error.code === 'SQLITE_LOCKED') {
          if (attempt < MAX_RETRIES) {
            const delay = RETRY_DELAY_MS * Math.pow(2, attempt);
            console.warn(
              `[Database] SQLITE_BUSY attempt ${attempt + 1}/${MAX_RETRIES}, retrying in ${delay}ms`
            );
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay);
            continue;
          }
        }

        console.error('[Database] Run error:', error.message);
        return { success: false, error: error.message, changes: 0 };
      }
    }

    return { success: false, error: 'Operation failed after retries', changes: 0 };
  }

  /**
   * Execute multiple statements in a transaction
   */
  transaction(operations) {
    if (!this.isInitialized) this.init();

    const tx = this.db.transaction(() => {
      const results = [];
      for (const op of operations) {
        const stmt = this.db.prepare(op.sql);
        const result =
          op.type === 'query' ? stmt.all(...(op.params || [])) : stmt.run(...(op.params || []));
        results.push(result);
      }
      return results;
    });

    try {
      const results = tx();
      return { success: true, results };
    } catch (error) {
      console.error('[Database] Transaction error:', error.message);
      return { success: false, error: error.message, results: [] };
    }
  }

  /**
   * Close database connection
   */
  close() {
    if (this.db) {
      this.db.close();
      this.isInitialized = false;
      console.log('[Database] Connection closed');
    }
  }

  /**
   * Get current schema version
   */
  getSchemaVersion() {
    const result = this.query('SELECT MAX(version) as version FROM schema_version', []);
    return result.success && result.rows.length > 0 ? result.rows[0].version : 0;
  }

  /**
   * Backup database to file.
   *
   * Uses better-sqlite3's online backup API, which is WAL-safe — a plain file
   * copy of the .db would miss anything still sitting in the -wal file. Note
   * that `db.backup()` is asynchronous: it MUST be awaited, or this returns
   * success before a single page has been written and any real failure escapes
   * as an unhandled rejection instead of `{ success: false }`.
   */
  async backup(destPath) {
    if (!this.isInitialized) this.init();

    try {
      await this.db.backup(destPath);
      console.log(`[Database] Backup created at ${destPath}`);
      this.path = this.dbPath; // Ensure path is accessible
      return { success: true, path: destPath };
    } catch (error) {
      console.error('[Database] Backup failed:', error.message);
      return { success: false, error: error.message };
    }
  }
}

module.exports = KairosDatabase;

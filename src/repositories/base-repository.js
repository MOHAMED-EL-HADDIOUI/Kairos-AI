// Kairos AI v4.0 — Base Repository Pattern Class

class KairosBaseRepository {
  // Whitelist of allowed table names to prevent SQL injection
  static ALLOWED_TABLES = [
    'users',
    'user_settings',
    'job_applications',
    'chat_conversations',
    'chat_messages',
    'documents',
    'document_chunks',
    'prompts',
    'agents',
    'tasks',
    'error_logs',
    'api_usage',
    'cost_tracking',
    'backups',
    'sessions',
  ];

  constructor(tableName) {
    // Validate table name against whitelist to prevent SQL injection
    if (!KairosBaseRepository.ALLOWED_TABLES.includes(tableName)) {
      throw new Error(
        `[BaseRepository] Invalid table name: "${tableName}". Must be one of: ${KairosBaseRepository.ALLOWED_TABLES.join(', ')}`
      );
    }

    this.tableName = tableName;
    this.db = typeof window !== 'undefined' && window.KairosDatabase ? window.KairosDatabase : null;
  }

  generateUUID() {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }
    return 'k_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 9);
  }

  async findById(id) {
    if (!id) return null;
    // NOTE: tableName is safe to interpolate — constructor validates it against
    // KairosBaseRepository.ALLOWED_TABLES whitelist. SQLite cannot parameterize
    // identifiers, only values. All values are parameterized below.
    const res = await this.db.query(
      `SELECT * FROM ${this.tableName} WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [id]
    );
    return res && res.rows && res.rows.length ? res.rows[0] : null;
  }

  async findAll(condition = '', params = []) {
    // condition is caller-controlled expression text (e.g. "user_id = ?") that
    // is embedded verbatim in the WHERE clause, so it is allowlisted here —
    // only params may carry untrusted values.
    if (condition) {
      this._assertSafeCondition(condition);
    }
    const whereClause = condition
      ? `WHERE deleted_at IS NULL AND (${condition})`
      : 'WHERE deleted_at IS NULL';
    const res = await this.db.query(
      `SELECT * FROM ${this.tableName} ${whereClause} ORDER BY created_at DESC`,
      params
    );
    return res && res.rows ? res.rows : [];
  }

  async insert(data) {
    const id = data.id || this.generateUUID();
    // Column names come from application code (Object.keys on trusted data objects), not user input.
    const keys = Object.keys(data).filter((k) => k !== 'id');
    this._assertSafeColumns(keys);
    const placeholders = keys.map(() => '?').join(', ');
    const columns = keys.map((k) => `"${k}"`).join(', ');
    const values = keys.map((k) =>
      typeof data[k] === 'object' ? JSON.stringify(data[k]) : data[k]
    );

    const sql = `INSERT INTO ${this.tableName} (id, ${columns}) VALUES (?, ${placeholders})`;
    await this.db.query(sql, [id, ...values]);
    return { id, ...data };
  }

  async update(id, data) {
    const keys = Object.keys(data).filter((k) => k !== 'id');
    this._assertSafeColumns(keys);
    const setClause = keys.map((k) => `"${k}" = ?`).join(', ');
    const values = keys.map((k) =>
      typeof data[k] === 'object' ? JSON.stringify(data[k]) : data[k]
    );

    const sql = `UPDATE ${this.tableName} SET ${setClause}, updated_at = strftime('%s','now') WHERE id = ? AND deleted_at IS NULL`;
    await this.db.query(sql, [...values, id]);
    return this.findById(id);
  }

  async softDelete(id) {
    const sql = `UPDATE ${this.tableName} SET deleted_at = strftime('%s','now') WHERE id = ?`;
    return this.db.query(sql, [id]);
  }

  /**
   * Guard against SQL injection via the free-form `condition` expression in
   * findAll(). The expression is embedded directly into the WHERE clause, so
   * only a conservative subset of SQL-expression characters is permitted.
   * Identifiers, whitespace, comparison/boolean operators, string and number
   * literals, and `?` placeholders are allowed. Statement terminators (`;`)
   * and comment markers (`--`, `/*`) are rejected outright.
   */
  _assertSafeCondition(condition) {
    if (typeof condition !== 'string') {
      throw new Error('[BaseRepository] Invalid findAll condition (must be a string)');
    }
    if (/[;-]{2}|\/\*|\*\//.test(condition)) {
      throw new Error(`[BaseRepository] Unsafe findAll condition rejected: "${condition}"`);
    }
    // The condition is embedded as `WHERE deleted_at IS NULL AND (${condition})`,
    // so statement-shaping keywords would let a crafted expression like
    // `1) UNION SELECT password_hash FROM users WHERE (1=1` become a compound
    // query against crown-jewel tables. Reject every keyword that can reshape
    // the statement; plain boolean operators (AND/OR/NOT, =, <>, LIKE, IN,
    // IS NULL, BETWEEN) and `?` placeholders remain usable.
    if (
      /\b(UNION|SELECT|FROM|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|REPLACE|INTO|WHERE|GROUP|ORDER|HAVING|LIMIT|JOIN)\b/i.test(
        condition
      )
    ) {
      throw new Error(`[BaseRepository] Unsafe findAll condition rejected: "${condition}"`);
    }
    if (!/^[A-Za-z0-9_\s.'"=<>!(),?+*%/-]+$/.test(condition)) {
      throw new Error(`[BaseRepository] Unsafe findAll condition rejected: "${condition}"`);
    }
    return true;
  }

  /**
   * Guard against SQL injection via column-name injection.
   * Only allow simple identifier characters; reject anything else.
   */
  _assertSafeColumns(keys) {
    for (const k of keys) {
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k)) {
        throw new Error(`[BaseRepository] Unsafe column name rejected: "${k}"`);
      }
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosBaseRepository;
} else if (typeof window !== 'undefined') {
  window.KairosBaseRepository = KairosBaseRepository;
}

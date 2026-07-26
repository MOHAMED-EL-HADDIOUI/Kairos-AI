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
    'sessions'
  ];

  constructor(tableName) {
    // Validate table name against whitelist to prevent SQL injection
    if (!KairosBaseRepository.ALLOWED_TABLES.includes(tableName)) {
      throw new Error(`[BaseRepository] Invalid table name: "${tableName}". Must be one of: ${KairosBaseRepository.ALLOWED_TABLES.join(', ')}`);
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
    const res = await this.db.query(`SELECT * FROM ${this.tableName} WHERE id = ? AND deleted_at IS NULL LIMIT 1`, [id]);
    return res && res.rows && res.rows.length ? res.rows[0] : null;
  }

  async findAll(condition = '', params = []) {
    const whereClause = condition ? `WHERE deleted_at IS NULL AND (${condition})` : 'WHERE deleted_at IS NULL';
    const res = await this.db.query(`SELECT * FROM ${this.tableName} ${whereClause} ORDER BY created_at DESC`, params);
    return res && res.rows ? res.rows : [];
  }

  async insert(data) {
    const id = data.id || this.generateUUID();
    const keys = Object.keys(data).filter((k) => k !== 'id');
    const placeholders = keys.map(() => '?').join(', ');
    const columns = keys.join(', ');
    const values = keys.map((k) => (typeof data[k] === 'object' ? JSON.stringify(data[k]) : data[k]));

    const sql = `INSERT INTO ${this.tableName} (id, ${columns}) VALUES (?, ${placeholders})`;
    await this.db.query(sql, [id, ...values]);
    return { id, ...data };
  }

  async update(id, data) {
    const keys = Object.keys(data).filter((k) => k !== 'id');
    const setClause = keys.map((k) => `${k} = ?`).join(', ');
    const values = keys.map((k) => (typeof data[k] === 'object' ? JSON.stringify(data[k]) : data[k]));

    const sql = `UPDATE ${this.tableName} SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL`;
    await this.db.query(sql, [...values, id]);
    return this.findById(id);
  }

  async softDelete(id) {
    const sql = `UPDATE ${this.tableName} SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?`;
    return this.db.query(sql, [id]);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosBaseRepository;
} else if (typeof window !== 'undefined') {
  window.KairosBaseRepository = KairosBaseRepository;
}

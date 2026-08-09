/**
 * Test-specific repositories that match the actual database schema
 * These are simplified versions for integration testing
 */

export class TestChatRepository {
  constructor(db) {
    this.db = db;
  }

  create(data) {
    const id = data.id || `chat-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const stmt = this.db.db.prepare(`
      INSERT INTO chat_conversations (id, user_id, title, pinned, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const now = Date.now();
    stmt.run(
      id,
      data.user_id,
      data.title,
      data.pinned || 0,
      now,
      now
    );

    return this.findById(id);
  }

  findById(id) {
    const result = this.db.db.prepare('SELECT * FROM chat_conversations WHERE id = ? AND deleted_at IS NULL')
      .get(id);
    return result || null;
  }

  findAll(filters = {}) {
    let sql = 'SELECT * FROM chat_conversations WHERE deleted_at IS NULL';
    const params = [];

    if (filters.user_id) {
      sql += ' AND user_id = ?';
      params.push(filters.user_id);
    }

    sql += ' ORDER BY created_at ASC'; // Changed to ASC for test expectations

    return this.db.db.prepare(sql).all(...params);
  }

  update(id, data) {
    const updates = [];
    const params = [];

    Object.keys(data).forEach(key => {
      if (key !== 'id') {
        // Mirror the production guard in src/repositories/base-repository.js —
        // column names are interpolated, so anything but a plain identifier is
        // rejected rather than concatenated into the statement.
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
          throw new Error(`[TestChatRepository] Unsafe column name rejected: "${key}"`);
        }
        updates.push(`${key} = ?`);
        params.push(data[key]);
      }
    });

    updates.push('updated_at = ?');
    params.push(Date.now());
    params.push(id);

    const sql = `UPDATE chat_conversations SET ${updates.join(', ')} WHERE id = ?`;
    this.db.db.prepare(sql).run(...params);

    return this.findById(id);
  }

  softDelete(id) {
    // Soft delete the chat
    this.db.db.prepare('UPDATE chat_conversations SET deleted_at = ? WHERE id = ?')
      .run(Date.now(), id);

    // Soft delete associated messages
    this.db.db.prepare('UPDATE chat_messages SET deleted_at = ? WHERE conversation_id = ?')
      .run(Date.now(), id);

    return true;
  }
}

export class TestJobRepository {
  constructor(db) {
    this.db = db;
  }

  create(data) {
    const id = data.id || `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const stmt = this.db.db.prepare(`
      INSERT INTO job_applications (id, user_id, role, company, stage, salary, location,
                                     job_title, job_description, match_score, tags,
                                     interview_date, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = Date.now();
    stmt.run(
      id,
      data.user_id,
      data.position || data.role || '',
      data.company,
      data.status || data.stage || 'applied',
      data.salary_range || data.salary || null,
      data.location || null,
      data.job_title || data.position || null,
      data.job_description || null,
      data.match_score || null,
      data.tags || null,
      data.interview_date || null,
      data.notes || null,
      now,
      now
    );

    return this.findById(id);
  }

  findById(id) {
    const result = this.db.db.prepare('SELECT * FROM job_applications WHERE id = ? AND deleted_at IS NULL')
      .get(id);
    return result || null;
  }

  findAll(filters = {}) {
    let sql = 'SELECT * FROM job_applications WHERE deleted_at IS NULL';
    const params = [];

    if (filters.user_id) {
      sql += ' AND user_id = ?';
      params.push(filters.user_id);
    }

    if (filters.status) {
      if (Array.isArray(filters.status)) {
        sql += ` AND stage IN (${filters.status.map(() => '?').join(',')})`;
        params.push(...filters.status);
      } else {
        sql += ' AND stage = ?';
        params.push(filters.status);
      }
    }

    sql += ' ORDER BY created_at DESC';

    return this.db.db.prepare(sql).all(...params);
  }

  update(id, data) {
    const updates = [];
    const params = [];

    if (data.status) {
      updates.push('stage = ?');
      params.push(data.status);
    }

    if (data.notes) {
      updates.push('notes = ?');
      params.push(data.notes);
    }

    updates.push('updated_at = ?');
    params.push(Date.now());
    params.push(id);

    const sql = `UPDATE job_applications SET ${updates.join(', ')} WHERE id = ?`;
    this.db.db.prepare(sql).run(...params);

    return this.findById(id);
  }

  softDelete(id) {
    this.db.db.prepare('UPDATE job_applications SET deleted_at = ? WHERE id = ?')
      .run(Date.now(), id);
    return true;
  }
}

export class TestSettingsRepository {
  constructor(db) {
    this.db = db;
  }

  getByUserId(userId) {
    return this.db.db.prepare('SELECT * FROM user_settings WHERE user_id = ? AND deleted_at IS NULL')
      .get(userId);
  }

  createOrUpdate(data) {
    const existing = this.getByUserId(data.user_id);

    if (existing) {
      const updates = [];
      const params = [];

      Object.keys(data).forEach(key => {
        if (key !== 'user_id') {
          updates.push(`${key} = ?`);
          params.push(data[key]);
        }
      });

      params.push(data.user_id);

      const sql = `UPDATE user_settings SET ${updates.join(', ')} WHERE user_id = ?`;
      this.db.db.prepare(sql).run(...params);
    } else {
      const keys = Object.keys(data);
      const placeholders = keys.map(() => '?').join(', ');
      const sql = `INSERT INTO user_settings (${keys.join(', ')}) VALUES (${placeholders})`;
      this.db.db.prepare(sql).run(...keys.map(k => data[k]));
    }

    return this.getByUserId(data.user_id);
  }
}

// Kairos AI v4.0 — Settings & API Key Repository
/* global KairosBaseRepository, module, window */

class KairosSettingsRepository extends KairosBaseRepository {
  constructor() {
    super('settings');
  }

  async getSetting(key, defaultValue = null) {
    const res = await this.db.query(
      'SELECT value FROM settings WHERE key = ? AND deleted_at IS NULL LIMIT 1',
      [key]
    );
    if (res && res.rows && res.rows.length) {
      try {
        return JSON.parse(res.rows[0].value);
      } catch {
        return res.rows[0].value;
      }
    }
    return defaultValue;
  }

  async setSetting(key, val) {
    const stringVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
    const existing = await this.getSetting(key);
    if (existing !== null) {
      await this.db.query(
        'UPDATE settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?',
        [stringVal, key]
      );
    } else {
      await this.insert({ key, value: stringVal });
    }
    return val;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosSettingsRepository;
} else if (typeof window !== 'undefined') {
  window.KairosSettingsRepository = KairosSettingsRepository;
}

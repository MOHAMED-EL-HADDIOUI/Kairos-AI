// Kairos AI v4.0 — Automated LocalStorage to SQLite Migration Pipeline

const KairosMigrationService = (() => {
  let _hasMigrated = false;

  return {
    /**
     * Run migration check on application startup
     */
    async migrateLocalStorageToSQLite() {
      if (_hasMigrated) return { success: true, migrated: false };

      try {
        // Ensure Database initialization & schema creation
        if (typeof window !== 'undefined' && window.KairosDatabase) {
          await window.KairosDatabase.init();
        }

        // Execute table creation DDL
        if (typeof window !== 'undefined' && window.KairosMigrations) {
          const ddls = window.KairosMigrations.getSchemaDDL();
          for (const ddl of ddls) {
            await window.KairosDatabase.query(ddl);
          }
        }

        // Check if legacy localStorage state exists
        if (typeof window !== 'undefined' && window.localStorage) {
          const legacyStateStr = window.localStorage.getItem('kairos_state');
          if (legacyStateStr) {
            try {
              const legacyState = JSON.parse(legacyStateStr);
              // Migrate chats
              if (legacyState.chatConversations && Array.isArray(legacyState.chatConversations)) {
                for (const chat of legacyState.chatConversations) {
                  await window.KairosDatabase.query(
                    'INSERT OR IGNORE INTO ai_conversations (id, title, pinned) VALUES (?, ?, ?)',
                    [chat.id, chat.title, chat.pinned ? 1 : 0]
                  );
                  if (chat.messages && Array.isArray(chat.messages)) {
                    for (const msg of chat.messages) {
                      await window.KairosDatabase.query(
                        'INSERT OR IGNORE INTO conversation_messages (id, conversation_id, role, content, tokens) VALUES (?, ?, ?, ?, ?)',
                        [
                          'msg_' + Date.now() + Math.random().toString(36).substring(2, 6),
                          chat.id,
                          msg.role,
                          msg.content,
                          msg.tokens || 0,
                        ]
                      );
                    }
                  }
                }
              }

              // Migrate job applications
              if (legacyState.jobApplications && Array.isArray(legacyState.jobApplications)) {
                for (const job of legacyState.jobApplications) {
                  await window.KairosDatabase.query(
                    'INSERT OR IGNORE INTO job_applications (id, company, role, location, salary, stage, match_score, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                      job.id,
                      job.company,
                      job.role,
                      job.location || 'Remote',
                      job.salary || '',
                      job.stage || 'applied',
                      job.matchScore || 85,
                      job.notes || '',
                    ]
                  );
                }
              }
            } catch (err) {
              console.warn('Legacy state parsing error during migration:', err);
            }
          }
        }

        _hasMigrated = true;
        return { success: true, migrated: true };
      } catch (e) {
        console.error('Migration Pipeline Failed:', e);
        return { success: false, error: e.message };
      }
    },
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosMigrationService;
} else if (typeof window !== 'undefined') {
  window.KairosMigrationService = KairosMigrationService;
}

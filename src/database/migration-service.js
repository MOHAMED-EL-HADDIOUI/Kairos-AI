// Kairos AI v3.1 — Migration Service (LocalStorage → SQLite)
// Executes in main process, called on app startup

const fs = require('fs');
const path = require('path');
const { sanitizeTrustedBasePath } = require('../main/trusted-path');

class MigrationService {
  constructor(database, userDataPath) {
    this.db = database;
    // userDataPath comes from Electron's app.getPath('userData'), a trusted
    // absolute path. Validate it before building any filesystem paths.
    const normalizedBase = sanitizeTrustedBasePath(userDataPath);
    this.userDataPath = normalizedBase;
    this.migrationFlagPath = path.join(normalizedBase, '.migration_complete_v3.1');
  }

  /**
   * Check if migration has already been completed
   */
  isMigrationComplete() {
    return fs.existsSync(this.migrationFlagPath);
  }

  /**
   * Mark migration as complete
   */
  markMigrationComplete() {
    fs.writeFileSync(
      this.migrationFlagPath,
      JSON.stringify({
        version: '3.1',
        timestamp: new Date().toISOString(),
      })
    );
  }

  /**
   * Main migration function - called on app startup
   * @param {Object} localStorageData - Parsed localStorage data from renderer
   */
  async migrateFromLocalStorage(localStorageData) {
    if (this.isMigrationComplete()) {
      console.log('[Migration] Already completed, skipping...');
      return { success: true, alreadyMigrated: true };
    }

    if (!localStorageData || typeof localStorageData !== 'object') {
      console.log('[Migration] No localStorage data to migrate');
      this.markMigrationComplete();
      return { success: true, noData: true };
    }

    console.log('[Migration] Starting localStorage → SQLite migration...');

    try {
      const stats = {
        jobApplications: 0,
        chatConversations: 0,
        chatMessages: 0,
        prompts: 0,
        agents: 0,
        documents: 0,
        tasks: 0,
        contacts: 0,
      };

      // 1. Migrate Job Applications
      if (localStorageData.jobApplications && Array.isArray(localStorageData.jobApplications)) {
        console.log(
          `[Migration] Migrating ${localStorageData.jobApplications.length} job applications...`
        );
        for (const job of localStorageData.jobApplications) {
          const result = this.db.run(
            `INSERT OR IGNORE INTO job_applications 
              (id, user_id, role, company, stage, salary, location, match_score, tags, notes, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              job.id || `job-${Date.now()}-${Math.random()}`,
              1, // default user
              job.role || 'Unknown',
              job.company || 'Unknown',
              job.stage || 'wishlist',
              job.salary || null,
              job.location || null,
              job.matchScore || job.match_score || null,
              JSON.stringify(job.tags || []),
              job.notes || null,
              job.date
                ? Math.floor(new Date(job.date).getTime() / 1000)
                : Math.floor(Date.now() / 1000),
            ]
          );
          if (result.success && result.changes > 0) stats.jobApplications++;
        }
      }

      // 2. Migrate Chat Conversations and Messages
      if (localStorageData.chatConversations && Array.isArray(localStorageData.chatConversations)) {
        console.log(
          `[Migration] Migrating ${localStorageData.chatConversations.length} chat conversations...`
        );
        for (const chat of localStorageData.chatConversations) {
          const chatResult = this.db.run(
            `INSERT OR IGNORE INTO chat_conversations 
              (id, user_id, title, pinned, created_at)
              VALUES (?, ?, ?, ?, ?)`,
            [
              chat.id || `chat-${Date.now()}-${Math.random()}`,
              1,
              chat.title || 'Untitled Conversation',
              chat.pinned ? 1 : 0,
              Math.floor(Date.now() / 1000),
            ]
          );
          if (chatResult.success && chatResult.changes > 0) stats.chatConversations++;

          // Migrate messages
          if (chat.messages && Array.isArray(chat.messages)) {
            for (const msg of chat.messages) {
              const msgResult = this.db.run(
                `INSERT INTO chat_messages (conversation_id, role, content, tokens)
                  VALUES (?, ?, ?, ?)`,
                [chat.id, msg.role || 'user', msg.content || '', msg.tokens || null]
              );
              if (msgResult.success && msgResult.changes > 0) stats.chatMessages++;
            }
          }
        }
      }

      // 3. Migrate Prompts
      if (localStorageData.prompts && Array.isArray(localStorageData.prompts)) {
        console.log(`[Migration] Migrating ${localStorageData.prompts.length} prompts...`);
        for (const prompt of localStorageData.prompts) {
          const result = this.db.run(
            `INSERT OR IGNORE INTO prompts 
              (id, user_id, title, category, template, description, tags)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              prompt.id || `prompt-${Date.now()}-${Math.random()}`,
              1,
              prompt.title || 'Untitled Prompt',
              prompt.category || 'General',
              prompt.template || '',
              prompt.description || null,
              JSON.stringify(prompt.tags || []),
            ]
          );
          if (result.success && result.changes > 0) stats.prompts++;
        }
      }

      // 4. Migrate Agents
      if (localStorageData.agents && Array.isArray(localStorageData.agents)) {
        console.log(`[Migration] Migrating ${localStorageData.agents.length} agents...`);
        for (const agent of localStorageData.agents) {
          const result = this.db.run(
            `INSERT OR IGNORE INTO agents 
              (id, user_id, name, category, avatar, description, system_prompt, pinned, history)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              agent.id || `agent-${Date.now()}-${Math.random()}`,
              1,
              agent.name || 'Unnamed Agent',
              agent.category || 'General',
              agent.avatar || '🤖',
              agent.description || null,
              agent.systemPrompt || null,
              agent.pinned ? 1 : 0,
              JSON.stringify(agent.history || []),
            ]
          );
          if (result.success && result.changes > 0) stats.agents++;
        }
      }

      // 5. Migrate Documents
      if (localStorageData.documents && Array.isArray(localStorageData.documents)) {
        console.log(`[Migration] Migrating ${localStorageData.documents.length} documents...`);
        for (const doc of localStorageData.documents) {
          const result = this.db.run(
            `INSERT OR IGNORE INTO documents 
              (id, user_id, title, type, content, tags)
              VALUES (?, ?, ?, ?, ?, ?)`,
            [
              doc.id || `doc-${Date.now()}-${Math.random()}`,
              1,
              doc.title || 'Untitled Document',
              doc.type || 'text',
              doc.content || null,
              JSON.stringify(doc.tags || []),
            ]
          );
          if (result.success && result.changes > 0) stats.documents++;
        }
      }

      // 6. Migrate Tasks
      if (localStorageData.tasks && Array.isArray(localStorageData.tasks)) {
        console.log(`[Migration] Migrating ${localStorageData.tasks.length} tasks...`);
        for (const task of localStorageData.tasks) {
          const result = this.db.run(
            `INSERT OR IGNORE INTO tasks 
              (id, user_id, title, description, priority, due_date, done)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              task.id || `task-${Date.now()}-${Math.random()}`,
              1,
              task.title || 'Untitled Task',
              task.description || null,
              task.priority || 'Medium',
              task.due || task.due_date || null,
              task.done ? 1 : 0,
            ]
          );
          if (result.success && result.changes > 0) stats.tasks++;
        }
      }

      // 7. Migrate Career Contacts
      if (localStorageData.careerContacts && Array.isArray(localStorageData.careerContacts)) {
        console.log(
          `[Migration] Migrating ${localStorageData.careerContacts.length} career contacts...`
        );
        for (const contact of localStorageData.careerContacts) {
          const result = this.db.run(
            `INSERT OR IGNORE INTO career_contacts 
              (id, user_id, name, title, company, email, phone, linkedin, notes, tags)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              contact.id || `contact-${Date.now()}-${Math.random()}`,
              1,
              contact.name || 'Unknown Contact',
              contact.title || null,
              contact.company || null,
              contact.email || null,
              contact.phone || null,
              contact.linkedin || null,
              contact.notes || null,
              JSON.stringify(contact.tags || []),
            ]
          );
          if (result.success && result.changes > 0) stats.contacts++;
        }
      }

      // 8. Migrate User Settings
      if (localStorageData.settings && typeof localStorageData.settings === 'object') {
        console.log('[Migration] Migrating user settings...');
        const settings = localStorageData.settings;
        this.db.run(
          `INSERT OR REPLACE INTO user_settings 
            (user_id, model, template, language, temperature, theme, accent_color, 
             auto_save, ollama_host, animations_enabled, notifications_enabled, settings_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            1,
            settings.model || 'meta/llama-3.1-70b-instruct',
            settings.template || 'moderncv-banking',
            settings.language || 'en',
            settings.temperature || 0.3,
            settings.theme || 'kairos-dark',
            settings.accentColor || 'violet',
            settings.autoSave !== undefined ? (settings.autoSave ? 1 : 0) : 1,
            settings.ollamaHost || 'http://localhost:11434',
            settings.animationsEnabled !== undefined ? (settings.animationsEnabled ? 1 : 0) : 1,
            settings.notificationsEnabled !== undefined
              ? settings.notificationsEnabled
                ? 1
                : 0
              : 1,
            JSON.stringify(settings),
          ]
        );
      }

      // Mark migration as complete
      this.markMigrationComplete();

      console.log('[Migration] Completed successfully!');
      console.log('[Migration] Stats:', stats);

      return { success: true, stats };
    } catch (error) {
      console.error('[Migration] Failed:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = MigrationService;

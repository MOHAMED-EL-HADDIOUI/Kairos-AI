// Kairos AI v4.0 — AI Chat & Message History Repository
/* global KairosBaseRepository, module, window */

class KairosChatRepository extends KairosBaseRepository {
  constructor() {
    super('ai_conversations');
  }

  async getConversations() {
    return this.findAll();
  }

  async createConversation(title, modelId = 'meta/llama-3.1-70b-instruct') {
    return this.insert({
      title,
      model_id: modelId,
      pinned: 0,
    });
  }

  async getMessages(conversationId) {
    const res = await this.db.query(
      'SELECT * FROM conversation_messages WHERE conversation_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
      [conversationId]
    );
    return res && res.rows ? res.rows : [];
  }

  async addMessage(conversationId, role, content, tokens = 0, model = null) {
    const msgId = this.generateUUID();
    await this.db.query(
      'INSERT INTO conversation_messages (id, conversation_id, role, content, tokens, model) VALUES (?, ?, ?, ?, ?, ?)',
      [msgId, conversationId, role, content, tokens, model]
    );
    // Touch parent conversation updated_at
    await this.db.query('UPDATE ai_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      conversationId,
    ]);
    return { id: msgId, conversationId, role, content, tokens, model };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosChatRepository;
} else if (typeof window !== 'undefined') {
  window.KairosChatRepository = KairosChatRepository;
}

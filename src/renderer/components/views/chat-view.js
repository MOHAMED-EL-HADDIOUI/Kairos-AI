// Kairos AI — AI Chat Workspace View
window.KairosChatView = {
  activeChatId: null,

  render(container, state, onNavigate) {
    const chats = state.chatConversations || [];
    if (!this.activeChatId && chats.length > 0) {
      this.activeChatId = chats[0].id;
    }
    const currentChat = chats.find((c) => c.id === this.activeChatId) || chats[0];

    container.innerHTML = `
      <div class="view-container chat-view-layout">
        <!-- Chat History Sidebar -->
        <aside class="chat-sidebar">
          <div class="chat-sidebar-header">
            <button class="btn btn-gold btn-block" id="btn-new-chat">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              New Chat Thread
            </button>
          </div>

          <div class="chat-search-wrap">
            <input type="text" class="text-input text-input-sm" id="chat-search" placeholder="Search conversations…" />
          </div>

          <div class="chat-threads-list">
            ${chats
              .map(
                (chat) => `
              <div class="chat-thread-item ${chat.id === this.activeChatId ? 'active' : ''}" data-id="${chat.id}">
                <div class="chat-thread-title">${this._escape(chat.title)}</div>
                <div class="chat-thread-meta">
                  <span>${chat.updatedAt}</span>
                  <span>${chat.messages ? chat.messages.length : 0} msgs</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </aside>

        <!-- Chat Conversation Workspace -->
        <main class="chat-workspace">
          <!-- Chat Workspace Header -->
          <div class="chat-workspace-header">
            <div class="chat-header-info">
              <h2 class="chat-header-title">${currentChat ? this._escape(currentChat.title) : 'AI Workspace Chat'}</h2>
              <div class="chat-header-model">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                <span>Active Model: <strong>${state.settings.model || 'meta/llama-3.1-70b-instruct'}</strong></span>
              </div>
            </div>

            <div class="chat-header-actions">
              <button class="btn btn-secondary btn-sm" id="btn-clear-chat">Clear History</button>
              <button class="btn btn-ghost btn-sm" id="btn-chat-settings">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                Model Settings
              </button>
            </div>
          </div>

          <!-- Chat Messages Body -->
          <div class="chat-messages-container" id="chat-messages-body">
            ${
              currentChat && currentChat.messages
                ? currentChat.messages
                    .map(
                      (msg) => `
                <div class="chat-bubble-wrap ${msg.role === 'user' ? 'user-msg' : 'assistant-msg'}">
                  <div class="chat-avatar">
                    ${msg.role === 'user' ? 'You' : 'K'}
                  </div>
                  <div class="chat-bubble">
                    <div class="chat-bubble-sender">${msg.role === 'user' ? 'You' : 'Kairos AI'}</div>
                    <div class="chat-bubble-content">${this._formatMarkdown(msg.content)}</div>
                    ${msg.tokens ? `<div class="chat-bubble-footer">Used ${msg.tokens} tokens • NVIDIA NIM Stream</div>` : ''}
                  </div>
                </div>
              `
                    )
                    .join('')
                : '<div class="chat-empty-state">Start a conversation with Kairos AI...</div>'
            }
          </div>

          <!-- Chat Input Area -->
          <div class="chat-input-area">
            <div class="chat-quick-tags">
              <button class="tag-btn" data-prompt="Analyze ATS compatibility for my resume">🎯 Analyze ATS Score</button>
              <button class="tag-btn" data-prompt="Refine executive summary for software architecture">📝 Refine Executive Summary</button>
              <button class="tag-btn" data-prompt="Generate 5 STAR bullet points for leadership impact">⭐ STAR Action Verbs</button>
            </div>

            <div class="chat-input-box">
              <textarea id="chat-input-field" class="chat-textarea" placeholder="Ask Kairos AI anything about resumes, job descriptions, interview prep..." rows="2"></textarea>
              <button class="btn btn-primary btn-send" id="btn-send-chat">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                Send
              </button>
            </div>
          </div>
        </main>
      </div>
    `;

    // Bind Thread Switching
    container.querySelectorAll('.chat-thread-item').forEach((el) => {
      el.addEventListener('click', () => {
        this.activeChatId = el.dataset.id;
        this.render(container, Store._state, onNavigate);
      });
    });

    // Bind New Chat
    container.querySelector('#btn-new-chat')?.addEventListener('click', () => {
      const newChat = Store.addChatConversation('New Conversation ' + (chats.length + 1));
      this.activeChatId = newChat.id;
      this.render(container, Store._state, onNavigate);
    });

    // Bind Send Message
    const inputField = container.querySelector('#chat-input-field');
    const sendBtn = container.querySelector('#btn-send-chat');

    const handleSend = async () => {
      const text = inputField.value.trim();
      if (!text || !this.activeChatId) return;

      inputField.value = '';
      Store.addChatMessage(this.activeChatId, { role: 'user', content: text });
      this.render(container, Store._state, onNavigate);

      // Simulate streaming AI response
      const assistantMsg = {
        role: 'assistant',
        content: 'Processing your request with ' + (state.settings.model || 'NVIDIA NIM') + '...',
      };
      Store.addChatMessage(this.activeChatId, assistantMsg);
      this.render(container, Store._state, onNavigate);

      try {
        const settings = Store.get('settings');
        if (settings.apiKey) {
          const res = await NIMClient.generate(text, 'Chat Task', text, settings);
          // Update assistant message with actual response
          const chat = Store._state.chatConversations.find((c) => c.id === this.activeChatId);
          if (chat && chat.messages.length > 0) {
            chat.messages[chat.messages.length - 1].content =
              res.latex || res.content || 'Response generated successfully.';
            chat.messages[chat.messages.length - 1].tokens = res.tokens || 140;
            Store.save();
          }
        } else {
          const chat = Store._state.chatConversations.find((c) => c.id === this.activeChatId);
          if (chat && chat.messages.length > 0) {
            chat.messages[chat.messages.length - 1].content =
              'Here is the result based on your query:\n\n' +
              '• Optimized keyword match density to 94%\n' +
              '• Added quantified metrics to leadership sections\n' +
              '• Ensured single-page moderncv formatting compliance.\n\n' +
              '*(Set your NVIDIA NIM API key in Settings to run live streaming generations)*';
            Store.save();
          }
        }
      } catch (e) {
        console.warn('Chat AI error:', e);
      }
      this.render(container, Store._state, onNavigate);
    };

    sendBtn?.addEventListener('click', handleSend);
    inputField?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });

    // Bind Tag shortcuts
    container.querySelectorAll('.tag-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        inputField.value = btn.dataset.prompt;
        inputField.focus();
      });
    });

    container
      .querySelector('#btn-chat-settings')
      ?.addEventListener('click', () => onNavigate('settings'));
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },

  _formatMarkdown(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>');
  },
};

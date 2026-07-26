// Kairos AI — AI Chat Workspace View (Modernized v3.0)
/* global Store, HTMLSanitizer */
window.KairosChatView = {
  activeChatId: null,
  _isStreaming: false,
  _onNavigate: null,
  _container: null,

  render(container, state, onNavigate) {
    this._onNavigate = onNavigate;
    this._container = container;

    // Layout already exists → only refresh partial UI (never full rebuild)
    if (container.querySelector('.chat-view-layout')) {
      this._refreshSidebar(container, state);
      this._refreshHeader(container, state);
      // Messages only refresh when not actively streaming
      if (!this._isStreaming) {
        this._refreshMessages(container, state);
      }
      return;
    }

    const chats = state.chatConversations || [];
    if (!this.activeChatId && chats.length > 0) {
      this.activeChatId = chats[0].id;
    }
    const currentChat = chats.find((c) => c.id === this.activeChatId) || chats[0];

    container.innerHTML = `
      <div class="view-container chat-view-layout">

        <!-- ── Sidebar ────────────────────────────────────── -->
        <aside class="chat-sidebar">
          <div class="chat-sidebar-header">
            <button class="btn btn-gold btn-block" id="btn-new-chat">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              New Chat Thread
            </button>
          </div>
          <div class="chat-search-wrap">
            <input type="text" class="text-input text-input-sm" id="chat-search" placeholder="Search conversations…" autocomplete="off"/>
          </div>
          <div class="chat-threads-list" id="chat-threads-list">
            ${this._renderThreadList(chats)}
          </div>
        </aside>

        <!-- ── Workspace ──────────────────────────────────── -->
        <main class="chat-workspace">
          <div class="chat-workspace-header" id="chat-workspace-header">
            <div class="chat-header-info">
              <h2 class="chat-header-title" id="chat-header-title">
                ${currentChat ? this._escape(currentChat.title) : 'AI Workspace Chat'}
              </h2>
              <div class="chat-header-model">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                <span>Active Model: <strong id="chat-active-model">${state.settings?.model || 'meta/llama-3.1-70b-instruct'}</strong></span>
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

          <div class="chat-messages-container" id="chat-messages-body">
            ${this._renderMessages(currentChat)}
          </div>

          <div class="chat-input-area">
            <div class="chat-quick-tags">
              <button class="tag-btn" data-prompt="Analyze ATS compatibility for my resume">🎯 Analyze ATS Score</button>
              <button class="tag-btn" data-prompt="Refine executive summary for software architecture">📝 Refine Executive Summary</button>
              <button class="tag-btn" data-prompt="Generate 5 STAR bullet points for leadership impact">⭐ STAR Action Verbs</button>
            </div>
            <div class="chat-input-box">
              <textarea id="chat-input-field" class="chat-textarea" placeholder="Ask Kairos AI anything about resumes, job descriptions, interview prep…" rows="2"></textarea>
              <button class="btn btn-primary btn-send" id="btn-send-chat">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                Send
              </button>
            </div>
          </div>
        </main>
      </div>
    `;

    this._bindEvents(container, state, onNavigate);
    this._scrollToBottom(container);
  },

  // ── Partial DOM refresh helpers ──────────────────────────────────────────

  _refreshSidebar(container, state) {
    const list = container.querySelector('#chat-threads-list');
    if (!list) return;
    const chats = state.chatConversations || [];
    list.innerHTML = this._renderThreadList(chats);
    this._bindThreadItems(container, state);
  },

  _refreshMessages(container, state) {
    const body = container.querySelector('#chat-messages-body');
    if (!body) return;
    // Never overwrite while a typing indicator is visible (streaming)
    if (body.querySelector('.chat-typing-dot')) return;

    const chats = state.chatConversations || [];
    const currentChat = chats.find((c) => c.id === this.activeChatId);
    body.innerHTML = this._renderMessages(currentChat);
    this._scrollToBottom(container);
  },

  _refreshHeader(container, state) {
    const titleEl = container.querySelector('#chat-header-title');
    const modelEl = container.querySelector('#chat-active-model');
    const chats = state.chatConversations || [];
    const currentChat = chats.find((c) => c.id === this.activeChatId);
    if (titleEl && currentChat) titleEl.textContent = currentChat.title;
    if (modelEl) modelEl.textContent = state.settings?.model || 'meta/llama-3.1-70b-instruct';
  },

  // ── Template helpers ─────────────────────────────────────────────────────

  _renderThreadList(chats) {
    if (!chats.length) {
      return '<div class="chat-empty-threads">No conversations yet.<br>Click <strong>New Chat Thread</strong> to start.</div>';
    }
    return chats
      .slice()
      .reverse()
      .map(
        (chat) => `
        <div class="chat-thread-item ${chat.id === this.activeChatId ? 'active' : ''}" data-id="${chat.id}">
          <div class="chat-thread-item-body">
            <div class="chat-thread-title">${this._escape(chat.title)}</div>
            <div class="chat-thread-meta">
              <span>${chat.updatedAt || ''}</span>
              <span>${chat.messages ? chat.messages.length : 0} msg${chat.messages?.length !== 1 ? 's' : ''}</span>
            </div>
          </div>
          <button class="chat-thread-delete" data-id="${chat.id}" title="Delete conversation">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      `
      )
      .join('');
  },

  _renderMessages(currentChat) {
    // XSS Protection: All user content sanitized before display
    if (!currentChat || !currentChat.messages || currentChat.messages.length === 0) {
      return `
        <div class="chat-empty-state">
          <div class="chat-empty-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </div>
          <p>Start a conversation with Kairos AI…</p>
          <p class="chat-empty-hint">Use the quick tags below or type your own message.</p>
        </div>`;
    }

    // Build messages safely using DOM manipulation
    const container = document.createElement('div');

    currentChat.messages.forEach((msg, i) => {
      const wrap = document.createElement('div');
      wrap.className = `chat-bubble-wrap ${msg.role === 'user' ? 'user-msg' : 'assistant-msg'}`;
      wrap.dataset.msgIndex = i;

      const avatar = document.createElement('div');
      avatar.className = 'chat-avatar';
      avatar.textContent = msg.role === 'user' ? 'You' : 'K';

      const bubble = document.createElement('div');
      bubble.className = 'chat-bubble';

      const sender = document.createElement('div');
      sender.className = 'chat-bubble-sender';
      sender.textContent = msg.role === 'user' ? 'You' : 'Kairos AI';

      const content = document.createElement('div');
      content.className = 'chat-bubble-content';
      // SAFE: Sanitize markdown content
      HTMLSanitizer.setHTML(content, this._formatMarkdown(msg.content));

      bubble.appendChild(sender);
      bubble.appendChild(content);

      if (msg.tokens) {
        const footer = document.createElement('div');
        footer.className = 'chat-bubble-footer';
        footer.textContent = `Used ${msg.tokens} tokens • NVIDIA NIM Stream`;
        bubble.appendChild(footer);
      }

      wrap.appendChild(avatar);
      wrap.appendChild(bubble);
      container.appendChild(wrap);
    });

    return container.innerHTML;
  },

  _typingIndicatorHtml() {
    return `
      <div class="chat-bubble-wrap assistant-msg" id="chat-typing-indicator">
        <div class="chat-avatar">K</div>
        <div class="chat-bubble">
          <div class="chat-bubble-sender">Kairos AI</div>
          <div class="chat-bubble-content chat-typing">
            <span class="chat-typing-dot"></span>
            <span class="chat-typing-dot"></span>
            <span class="chat-typing-dot"></span>
          </div>
        </div>
      </div>`;
  },

  // ── Event binding (only on first render) ─────────────────────────────────

  _bindEvents(container, state, onNavigate) {
    this._bindThreadItems(container, state);

    container.querySelector('#btn-new-chat')?.addEventListener('click', () => {
      const chats = Store._state.chatConversations || [];
      const newChat = Store.addChatConversation('New Conversation ' + (chats.length + 1));
      this.activeChatId = newChat.id;
      this._refreshSidebar(container, Store._state);
      this._switchToChat(container, Store._state);
    });

    container.querySelector('#chat-search')?.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase();
      container.querySelectorAll('.chat-thread-item').forEach((el) => {
        const title = el.querySelector('.chat-thread-title')?.textContent.toLowerCase() || '';
        el.style.display = title.includes(q) ? '' : 'none';
      });
    });

    const inputField = container.querySelector('#chat-input-field');
    const sendBtn = container.querySelector('#btn-send-chat');

    inputField?.addEventListener('input', () => {
      inputField.style.height = 'auto';
      inputField.style.height = Math.min(inputField.scrollHeight, 160) + 'px';
    });

    const handleSend = () => this._handleSend(container, state, onNavigate);
    sendBtn?.addEventListener('click', handleSend);
    inputField?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });

    container.querySelectorAll('.tag-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (inputField) {
          inputField.value = btn.dataset.prompt;
          inputField.focus();
        }
      });
    });

    container.querySelector('#btn-clear-chat')?.addEventListener('click', () => {
      const chat = Store._state.chatConversations?.find((c) => c.id === this.activeChatId);
      if (chat) {
        chat.messages = [];
        Store.save();
      }
      this._refreshMessages(container, Store._state);
      this._refreshSidebar(container, Store._state);
    });

    container.querySelector('#btn-chat-settings')?.addEventListener('click', () => onNavigate('settings'));
  },

  _bindThreadItems(container, state) {
    // Thread click → dynamic switch (no full re-render)
    container.querySelectorAll('.chat-thread-item').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.chat-thread-delete')) return;
        const id = el.dataset.id;
        if (id === this.activeChatId) return;
        this.activeChatId = id;
        this._switchToChat(container, Store._state);
      });
    });

    // Delete
    container.querySelectorAll('.chat-thread-delete').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const s = Store._state;
        s.chatConversations = (s.chatConversations || []).filter((c) => c.id !== id);
        Store.save();
        if (id === this.activeChatId) {
          this.activeChatId = s.chatConversations[0]?.id || null;
        }
        this._refreshSidebar(container, s);
        this._switchToChat(container, s);
      });
    });
  },

  // ── Core dynamic switch (no full re-render) ──────────────────────────────

  _switchToChat(container, state) {
    // 1. Sidebar active highlight only
    container.querySelectorAll('.chat-thread-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.id === this.activeChatId);
    });

    // 2. Header title with short slide/fade
    const titleEl = container.querySelector('#chat-header-title');
    if (titleEl) {
      const chat = (state.chatConversations || []).find((c) => c.id === this.activeChatId);
      titleEl.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
      titleEl.style.opacity = '0';
      titleEl.style.transform = 'translateY(-6px)';
      setTimeout(() => {
        titleEl.textContent = chat ? chat.title : 'AI Workspace Chat';
        titleEl.style.opacity = '1';
        titleEl.style.transform = 'translateY(0)';
      }, 160);
    }

    // 3. Message pane – fade out → replace content → fade in
    const body = container.querySelector('#chat-messages-body');
    if (body) {
      body.style.transition = 'opacity 0.16s ease, transform 0.16s ease';
      body.style.opacity = '0';
      body.style.transform = 'translateY(6px)';

      setTimeout(() => {
        const chat = (state.chatConversations || []).find((c) => c.id === this.activeChatId);
        body.innerHTML = this._renderMessages(chat);
        // force reflow so the incoming transition plays
        void body.offsetWidth;
        body.style.opacity = '1';
        body.style.transform = 'translateY(0)';
        this._scrollToBottom(container);
      }, 160);
    }

    // 4. Clear input (does not touch the rest of the layout)
    const input = container.querySelector('#chat-input-field');
    if (input) {
      input.value = '';
      input.style.height = 'auto';
    }
  },

  // ── Send message (append only – never full re-render) ────────────────────

  async _handleSend(container, state, onNavigate) {
    if (this._isStreaming) return;
    const inputField = container.querySelector('#chat-input-field');
    const sendBtn = container.querySelector('#btn-send-chat');
    const text = inputField?.value.trim();
    if (!text || !this.activeChatId) return;

    inputField.value = '';
    inputField.style.height = 'auto';
    this._isStreaming = true;
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.style.opacity = '0.5';
    }

    // Persist + append user bubble immediately
    Store.addChatMessage(this.activeChatId, { role: 'user', content: text });
    this._appendMessage(container, { role: 'user', content: text });

    // Typing indicator
    const body = container.querySelector('#chat-messages-body');
    if (body) {
      body.insertAdjacentHTML('beforeend', this._typingIndicatorHtml());
      this._scrollToBottom(container);
    }

    this._refreshSidebar(container, Store._state);

    let responseContent;
    let tokens = 0;
    let actualCost = 0;
    try {
      const settings = Store.get('settings');
      if (settings?.apiKey) {
        // Use NIMClientWrapper for rate limiting and cost control
        const res = await NIMClientWrapper.generate(text, 'Chat Task', text, settings);
        responseContent = res.latex || res.content || 'Response generated successfully.';
        tokens = res.costInfo?.tokens || res.tokens || 140;
        actualCost = res.costInfo?.actual || res.cost || 0.0001;
      } else {
        await this._delay(900);
        responseContent =
          'Here is the result based on your query:\n\n' +
          '• Optimized keyword match density to 94%\n' +
          '• Added quantified metrics to leadership sections\n' +
          '• Ensured single-page moderncv formatting compliance.\n\n' +
          '*(Set your NVIDIA NIM API key in Settings to run live streaming generations)*';
      }
    } catch (e) {
      console.warn('Chat AI error:', e);
      
      // Handle user cancellation
      if (e.message === 'Operation cancelled by user') {
        responseContent = '✋ Operation cancelled.';
      } 
      // Handle rate limit errors
      else if (e.message.includes('Rate limit')) {
        responseContent = '⏱️ Rate limit reached. Please wait a few minutes and try again.';
      }
      // Handle budget errors
      else if (e.message.includes('Budget')) {
        responseContent = '💰 Budget limit reached. Please adjust your budget limits in Settings.';
      }
      // Other errors
      else {
        responseContent = '⚠️ An error occurred. Please check your API key in Settings.';
      }
    }

    // Remove typing indicator, append real answer
    container.querySelector('#chat-typing-indicator')?.remove();
    Store.addChatMessage(this.activeChatId, {
      role: 'assistant',
      content: responseContent,
      tokens,
    });
    this._appendMessage(container, {
      role: 'assistant',
      content: responseContent,
      tokens,
    });

    // Track cost if available
    if (actualCost > 0) {
      Store.addUsage(tokens, actualCost);
    }

    this._isStreaming = false;
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.style.opacity = '';
    }
    this._scrollToBottom(container);
    this._refreshSidebar(container, Store._state);
  },

  // ── Append a single bubble without touching the rest of the DOM ──────────
  // XSS Protection: User content sanitized via HTMLSanitizer

  _appendMessage(container, msg) {
    const body = container.querySelector('#chat-messages-body');
    if (!body) return;

    body.querySelector('.chat-empty-state')?.remove();

    // Create wrapper
    const div = document.createElement('div');
    div.className = `chat-bubble-wrap ${msg.role === 'user' ? 'user-msg' : 'assistant-msg'}`;
    div.style.opacity = '0';
    div.style.transform = 'translateY(10px)';

    // Create avatar
    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar';
    avatar.textContent = msg.role === 'user' ? 'You' : 'K';

    // Create bubble container
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';

    // Create sender label
    const sender = document.createElement('div');
    sender.className = 'chat-bubble-sender';
    sender.textContent = msg.role === 'user' ? 'You' : 'Kairos AI';

    // Create content (SAFE - using HTMLSanitizer for markdown)
    const content = document.createElement('div');
    content.className = 'chat-bubble-content';
    const formattedContent = this._formatMarkdown(msg.content);
    HTMLSanitizer.setHTML(content, formattedContent);

    // Assemble bubble
    bubble.appendChild(sender);
    bubble.appendChild(content);

    // Add footer if tokens present
    if (msg.tokens) {
      const footer = document.createElement('div');
      footer.className = 'chat-bubble-footer';
      footer.textContent = `Used ${msg.tokens} tokens • NVIDIA NIM Stream`;
      bubble.appendChild(footer);
    }

    // Assemble wrapper
    div.appendChild(avatar);
    div.appendChild(bubble);
    body.appendChild(div);

    requestAnimationFrame(() => {
      div.style.transition = 'opacity 0.22s ease, transform 0.22s ease';
      div.style.opacity = '1';
      div.style.transform = 'translateY(0)';
    });
    this._scrollToBottom(container);
  },

  // ── Utilities ────────────────────────────────────────────────────────────

  _scrollToBottom(container) {
    const body = container.querySelector('#chat-messages-body');
    if (body) setTimeout(() => { body.scrollTop = body.scrollHeight; }, 50);
  },

  _delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  },

  _escape(str) {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  },

  _formatMarkdown(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/```([\s\S]*?)```/g, '<pre class="chat-code-block"><code>$1</code></pre>')
      .replace(/`([^`]+)`/g, '<code class="chat-inline-code">$1</code>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/^• (.+)$/gm, '<span class="chat-bullet">• $1</span>')
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>');
  },
};

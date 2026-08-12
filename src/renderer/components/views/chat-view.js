// Kairos AI — AI Chat Workspace View (Modernized v3.0)
/* global Store, HTMLSanitizer */
window.KairosChatView = {
  activeChatId: null,
  _isStreaming: false,
  _t(key, fallback) {
    return window.KairosI18nEngine
      ? window.KairosI18nEngine.t(key, fallback)
      : fallback || key;
  },
  // Bumped whenever an in-flight exchange is invalidated (currently: Clear
  // History). _handleSend compares the value it captured before awaiting and
  // drops the reply if it no longer matches.
  _streamGeneration: 0,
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
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>\n              ${this._t('chat.newChat')}\n            </button>
          </div>
          <div class="chat-search-wrap">
            <input type="text" class="text-input text-input-sm" id="chat-search" placeholder="${this._t('chat.searchConversations')}" autocomplete="off"/>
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
                ${currentChat ? this._escape(currentChat.title) : this._t('chat.workspaceTitle')}
              </h2>
              <div class="chat-header-model">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                <span>${this._t('chat.activeModelLabel')}<strong id="chat-active-model">${state.settings?.model || 'meta/llama-3.1-70b-instruct'}</strong></span>
              </div>
            </div>
            <div class="chat-header-actions">
              <!-- Clearing a thread is destructive and irreversible, but was
                   styled identically to the neutral action beside it. It now
                   reads as destructive and offers an undo (see _bindEvents) —
                   preferred over a confirm dialog, which taxes every use to
                   guard the rare mistake. -->
              <button class="btn btn-danger btn-sm" id="btn-clear-chat">${this._t('chat.clearHistory')}</button>
              <button class="btn btn-ghost btn-sm" id="btn-chat-settings">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>\n                ${this._t('chat.modelSettings')}\n              </button>
            </div>
          </div>

          <div class="chat-messages-container" id="chat-messages-body">
            ${this._renderMessages(currentChat)}
          </div>

          <div class="chat-input-area">
            <!-- Emoji were being used as interface icons here (🎯 📝 ⭐). They
                 render differently on every platform, are announced literally by
                 screen readers ("direct hit"), and cannot inherit the text
                 colour of the control they sit in. Replaced with stroke icons
                 from the same set as the rest of the app. -->
            <div class="chat-quick-tags">
              <button class="tag-btn" data-prompt="Analyze ATS compatibility for my resume">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>\n                ${this._t('chat.tagAts')}\n              </button>
              <button class="tag-btn" data-prompt="Refine executive summary for software architecture">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>\n                ${this._t('chat.tagRefine')}\n              </button>
              <button class="tag-btn" data-prompt="Generate 5 STAR bullet points for leadership impact">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>\n                ${this._t('chat.tagStar')}\n              </button>
            </div>
            <div class="chat-input-box">
              <textarea id="chat-input-field" class="chat-textarea" placeholder="${this._t('chat.typePlaceholder')}" rows="2"></textarea>
              <button class="btn btn-primary btn-send" id="btn-send-chat">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>\n                ${this._t('chat.send')}\n              </button>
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
      // Points at the control that resolves it rather than describing it in
      // prose the user then has to go and find.
      return `
        <div class="chat-empty-threads">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span>${this._t('chat.noConversationsYet')}</span>
          <button class="btn btn-secondary btn-sm" data-new-chat>${this._t('chat.startOne')}</button>
        </div>`;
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
              <span>${this._t('chat.msgCount').replace('{n}', chat.messages ? chat.messages.length : 0)}</span>
            </div>
          </div>
          <button class="chat-thread-delete" data-id="${chat.id}" title="${this._t('chat.deleteConversation')}">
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
          <p>${this._t('chat.startConversation')}</p>
          <p class="chat-empty-hint">${this._t('chat.quickTagsHint')}</p>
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
      this._decorateError(bubble, msg);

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

  /**
   * Turns a failed turn into a recognisable error state with a way out.
   *
   * Shared by both bubble-building paths (`_renderMessages`, which serialises
   * to innerHTML, and `_appendMessage`, which builds live nodes) so the two
   * cannot drift. Because one path loses listeners on serialisation, the
   * recovery button carries its intent in data attributes and is handled by a
   * single delegated listener on the transcript.
   */
  _decorateError(bubble, msg) {
    const error = msg?.error;
    if (!error) return;

    bubble.classList.add('chat-bubble-error');
    // Announced as an alert rather than silently styled red: a colour change
    // alone is invisible to a screen reader and to anyone who cannot
    // distinguish it.
    bubble.setAttribute('role', 'alert');

    const sender = bubble.querySelector('.chat-bubble-sender');
    if (sender) {
      sender.textContent = '';
      const icon = document.createElement('span');
      icon.className = 'chat-error-icon';
      icon.setAttribute('aria-hidden', 'true');
      HTMLSanitizer.setHTML(
        icon,
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="13"/><line x1="12" y1="16.5" x2="12.01" y2="16.5"/></svg>'
      );
      const label = document.createElement('span');
      label.textContent = error.title || this._t('chat.somethingWrong');
      sender.append(icon, label);
    }

    if (!error.action) return;

    const actions = document.createElement('div');
    actions.className = 'chat-error-actions';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chat-error-action';
    btn.textContent = error.actionLabel || 'Fix this';
    btn.dataset.chatRecovery = error.action;
    if (error.retryPrompt) btn.dataset.retryPrompt = error.retryPrompt;

    actions.appendChild(btn);
    bubble.appendChild(actions);
  },

  /**
   * Transient "History cleared — Undo" affordance.
   *
   * Deliberately not focus-stealing and announced politely: it is a
   * confirmation, not an interruption. Auto-dismisses at 6s, slightly longer
   * than the usual 3–5s because the action it reverses is destructive and the
   * user may need a moment to notice what happened.
   */
  _showUndoToast(container, onUndo) {
    container.querySelector('#chat-undo-toast')?.remove();

    const toast = document.createElement('div');
    toast.id = 'chat-undo-toast';
    toast.className = 'chat-undo-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    const label = document.createElement('span');
    label.textContent = this._t('chat.historyCleared');

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'chat-undo-btn';
    undoBtn.textContent = this._t('chat.undo');

    toast.append(label, undoBtn);
    container.appendChild(toast);

    const dismiss = () => {
      clearTimeout(timer);
      toast.remove();
    };
    const timer = setTimeout(dismiss, 6000);
    undoBtn.addEventListener('click', () => {
      dismiss();
      onUndo();
    });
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

    // Store.addChatConversation is async — it writes the row over IPC. Without
    // the await this read `Promise.id`, so activeChatId became undefined and
    // _handleSend's `if (!text || !this.activeChatId) return` swallowed every
    // message silently. On a fresh profile that is the whole chat feature: the
    // first render has no conversations to fall back to, so "New Chat Thread"
    // was the only way in and it left the composer permanently inert.
    const startNewChat = async () => {
      const chats = Store._state.chatConversations || [];
      const newChat = await Store.addChatConversation(this._t('chat.newConversation').replace('{n}', chats.length + 1));
      this.activeChatId = newChat.id;
      this._refreshSidebar(container, Store._state);
      this._switchToChat(container, Store._state);
    };
    container.querySelector('#btn-new-chat')?.addEventListener('click', startNewChat);
    // The empty thread list carries its own copy of this action; it is rendered
    // and re-rendered by _refreshSidebar, so bind by delegation rather than
    // re-binding a node that may not exist yet.
    container.addEventListener('click', (e) => {
      if (e.target.closest('[data-new-chat]')) startNewChat();
    });

    container.querySelector('#chat-search')?.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase();
      let visible = 0;
      container.querySelectorAll('.chat-thread-item').forEach((el) => {
        const title = el.querySelector('.chat-thread-title')?.textContent.toLowerCase() || '';
        const match = title.includes(q);
        if (match) visible++;
        el.style.display = match ? '' : 'none';
      });

      // Filtering everything out used to leave a blank panel with no
      // explanation — indistinguishable from "your conversations are gone".
      const list = container.querySelector('#chat-threads-list');
      let noResults = list?.querySelector('.chat-no-results');
      if (list && q && visible === 0) {
        if (!noResults) {
          noResults = document.createElement('div');
          noResults.className = 'chat-no-results';
          list.appendChild(noResults);
        }
        noResults.textContent = `No conversations match “${e.target.value}”`;
      } else {
        noResults?.remove();
      }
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
      // Abandon any reply that is still in flight and take the typing indicator
      // down first. _refreshMessages refuses to repaint while that indicator is
      // on screen, so clearing mid-stream used to do nothing visible and then
      // let the late answer append itself — leaving the transcript showing
      // messages the store no longer had.
      this._streamGeneration++;
      container.querySelector('#chat-typing-indicator')?.remove();

      const chat = Store._state.chatConversations?.find((c) => c.id === this.activeChatId);
      if (chat) {
        // Keep the transcript so the action can be taken back. Clearing was
        // irreversible and unconfirmed: one stray click destroyed a thread with
        // no way back. An undo is better than a confirm here — it costs the
        // careful user nothing and still rescues the careless one.
        const previous = chat.messages;
        const clearedId = chat.id;
        Store.clearChatMessages(clearedId);
        this._showUndoToast(container, () => {
          previous.forEach((m) => Store.addChatMessage(clearedId, m));
          this._refreshMessages(container, Store._state);
          this._refreshSidebar(container, Store._state);
        });
      }
      this._refreshMessages(container, Store._state);
      this._refreshSidebar(container, Store._state);
    });

    container
      .querySelector('#btn-chat-settings')
      ?.addEventListener('click', () => onNavigate('settings'));

    // Recovery actions on failed turns. Delegated from the transcript because
    // `_renderMessages` rebuilds it from an HTML string, which would discard
    // any listener bound to the button directly.
    container.querySelector('#chat-messages-body')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-chat-recovery]');
      if (!btn) return;

      const action = btn.dataset.chatRecovery;
      if (action === 'settings') {
        onNavigate('settings');
        return;
      }
      if (action === 'retry') {
        const input = container.querySelector('#chat-input-field');
        const prompt = btn.dataset.retryPrompt || '';
        if (input && prompt) {
          // The prompt is put back in the box rather than fired straight off:
          // the previous attempt failed, and the user may want to change it
          // before spending another request.
          input.value = prompt;
          input.focus();
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    });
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
        Store.deleteChatConversation(id);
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
        titleEl.textContent = chat ? chat.title : this._t('chat.workspaceTitle');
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

    // Pin the thread for the whole exchange. Everything below the `await` used
    // to read `this.activeChatId` again, which is a *live* field — switching
    // threads (or clicking "New Chat") while a reply was in flight filed the
    // answer under whichever conversation happened to be open when the request
    // resolved, and painted its bubble into that transcript too. The question
    // stayed in thread A, the answer landed in thread B, in the database as
    // well as on screen.
    const chatId = this.activeChatId;
    const generation = ++this._streamGeneration;

    inputField.value = '';
    inputField.style.height = 'auto';
    this._isStreaming = true;
    if (sendBtn) {
      // A dimmed button reads as "unavailable", not as "working" — the user
      // could not tell whether the send had registered. .is-loading swaps the
      // label for an in-place spinner without changing the button's width, so
      // the control communicates progress and the layout stays still.
      sendBtn.disabled = true;
      sendBtn.classList.add('is-loading');
      sendBtn.setAttribute('aria-busy', 'true');
    }

    // Persist + append user bubble immediately
    Store.addChatMessage(chatId, { role: 'user', content: text });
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
    let error = null;
    try {
      const settings = Store.get('settings');
      if (settings?.apiKey) {
        // Use NIMClientWrapper for rate limiting and cost control
        const res = await NIMClientWrapper.generate(text, 'Chat Task', text, settings);
        responseContent = res.latex || res.content || this._t('chat.responseGenerated');
        tokens = res.costInfo?.tokens || res.tokens || 140;
        actualCost = res.costInfo?.actual || res.cost || 0.0001;
      } else {
        // Honest notice instead of a fabricated "optimized your CV" answer:
        // without a provider key there is nothing real to say, so the turn is
        // rendered as a typed error with a direct path to fixing it.
        error = { title: this._t('chat.noApiKeyTitle'), action: 'settings', actionLabel: this._t('chat.openSettings') };
        responseContent =
          this._t('chat.noApiKeyMsg');
      }
    } catch (e) {
      console.warn('Chat AI error:', e);

      // Failures used to arrive as an emoji-prefixed line of assistant prose
      // ("⚠️ An error occurred…"), styled exactly like a successful answer.
      // Two problems: the user had to read the sentence to notice anything
      // had gone wrong, and the suggested fix ("check your API key in
      // Settings") was a instruction to go and find a screen, not a way to
      // get there. Errors are now typed — they render as an error bubble and
      // carry the action that resolves them.
      const message = String(e?.message || '');
      if (message === 'Operation cancelled by user') {
        error = { title: this._t('chat.cancelledTitle'), action: 'retry', actionLabel: this._t('chat.sendAgain') };
        responseContent = this._t('chat.cancelledMsg');
      } else if (message.includes('Rate limit')) {
        error = { title: this._t('chat.rateLimitTitle'), action: 'retry', actionLabel: this._t('chat.tryAgain') };
        responseContent =
          this._t('chat.rateLimitMsg');
      } else if (message.includes('Budget')) {
        error = { title: this._t('chat.budgetReached'), action: 'settings', actionLabel: this._t('chat.adjustBudget') };
        responseContent =
          this._t('chat.budgetExceededMsg');
      } else {
        error = { title: this._t('chat.generationFailed'), action: 'settings', actionLabel: this._t('chat.openSettings') };
        responseContent = message
          ? `${this._t('chat.providerRejected').replace('{message}', message)}`
          : this._t('chat.providerUnreachable');
      }
    }

    // Remove typing indicator, append real answer
    container.querySelector('#chat-typing-indicator')?.remove();

    // The user cleared this thread while the reply was in flight — they asked
    // for an empty transcript, so the answer is dropped rather than reinstated
    // behind their back. The cost below is still recorded: it was spent.
    if (generation === this._streamGeneration) {
      // `error` is persisted with the message: reopening the thread tomorrow
      // should still show that this turn failed, and still offer the way out.
      // `retryPrompt` is the text that produced the failure, so "Send again"
      // does not depend on the input box still holding it.
      const assistantMsg = {
        role: 'assistant',
        content: responseContent,
        tokens,
        ...(error ? { error: { ...error, retryPrompt: text } } : {}),
      };
      Store.addChatMessage(chatId, assistantMsg);
      // Only paint into the transcript if it is still the one that asked. When
      // the user has moved on, the message is already persisted against
      // `chatId` and will be there when they switch back.
      if (this.activeChatId === chatId) {
        this._appendMessage(container, assistantMsg);
      }
    }

    // Track cost if available
    if (actualCost > 0) {
      Store.addUsage(tokens, actualCost);
    }

    this._isStreaming = false;
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.classList.remove('is-loading');
      sendBtn.removeAttribute('aria-busy');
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
    this._decorateError(bubble, msg);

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
    if (body)
      setTimeout(() => {
        body.scrollTop = body.scrollHeight;
      }, 50);
  },

  _delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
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
      .replace(/```([\s\S]*?)```/g, '<pre class="chat-code-block"><code>$1</code></pre>')
      .replace(/`([^`]+)`/g, '<code class="chat-inline-code">$1</code>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/^• (.+)$/gm, '<span class="chat-bullet">• $1</span>')
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>');
  },
};

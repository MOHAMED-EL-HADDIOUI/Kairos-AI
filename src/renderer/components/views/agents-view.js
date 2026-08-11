// Kairos AI — AI Agents View v3.0
// Renders the full AI Agents ecosystem: 15 built-in agents, capability cards, detail panel, agent chat.
// XSS Protection: Chat messages escaped via escapeHtml(), agent metadata needs escaping
// Last reviewed: 2026-07-26
/* global Store, NIMClient, Logger, KairosIcons */

const AgentsView = (() => {
  let _activeAgentId = null;
  let _streaming = false;
  let _abortController = null;
  let _currentCategory = 'All';

  const CATEGORIES = ['All', 'Career', 'Technical', 'Writing', 'Productivity', 'General'];

  function render(container) {
    const agents = Store.get('agents') || [];
    _activeAgentId = _activeAgentId || (agents[0] && agents[0].id);

    container.innerHTML = `
      <div class="agents-layout">
        <!-- Sidebar -->
        <aside class="agents-sidebar">
          <div class="agents-sidebar-header">
            <h2 class="agents-sidebar-title">AI Agents</h2>
            <span class="badge-count">${agents.length}</span>
          </div>

          <div class="agents-filter-row">
            ${CATEGORIES.map(
              (cat) => `
              <button class="agent-cat-btn ${_currentCategory === cat ? 'active' : ''}" data-cat="${cat}">
                ${cat}
              </button>`
            ).join('')}
          </div>

          <div class="agents-list" id="agents-list">
            ${renderAgentList(agents)}
          </div>
        </aside>

        <!-- Detail Panel -->
        <section class="agents-detail" id="agents-detail">
          ${renderAgentDetail(agents)}
        </section>
      </div>
    `;

    bindEvents(container, agents);
  }

  function renderAgentList(agents) {
    const filtered =
      _currentCategory === 'All' ? agents : agents.filter((a) => a.category === _currentCategory);

    if (filtered.length === 0) {
      return `<div class="agents-list-empty">No agents in this category.</div>`;
    }

    return filtered
      .map(
        (agent) => `
      <div class="agent-list-item ${agent.id === _activeAgentId ? 'active' : ''}" data-agent-id="${agent.id}">
        <div class="agent-list-avatar">${KairosIcons.get(agent.avatar, 18)}</div>
        <div class="agent-list-info">
          <div class="agent-list-name">${escapeHtml(agent.name)}</div>
          <div class="agent-list-cat">${escapeHtml(agent.category)}</div>
        </div>
        ${agent.pinned ? '<div class="agent-pin-dot" title="Pinned"></div>' : ''}
      </div>
    `
      )
      .join('');
  }

  function renderAgentDetail(agents) {
    const agent = agents.find((a) => a.id === _activeAgentId);
    if (!agent) {
      return `<div class="agents-empty-state">
        <div class="empty-icon">${KairosIcons.get('robot', 48)}</div>
        <h3>Select an Agent</h3>
        <p>Choose an AI agent from the sidebar to get started</p>
      </div>`;
    }

    const history = agent.history || [];

    return `
      <div class="agent-detail-container">
        <!-- Header -->
        <div class="agent-detail-header">
          <div class="agent-detail-hero">
            <div class="agent-detail-avatar">${KairosIcons.get(agent.avatar, 22)}</div>
            <div class="agent-detail-meta">
              <div class="agent-detail-name-row">
                <h2 class="agent-detail-name">${escapeHtml(agent.name)}</h2>
                <span class="agent-detail-cat-badge">${escapeHtml(agent.category)}</span>
              </div>
              <p class="agent-detail-desc">${escapeHtml(agent.description)}</p>
              <div class="agent-detail-model-row">
                <span class="agent-model-chip"><span class="agent-model-dot"></span>${escapeHtml(agent.defaultModel.split('/').pop())}</span>
                <span class="agent-temp-chip">${KairosIcons.get('thermometer', 12)} ${agent.temperature}</span>
                ${agent.memory ? `<span class="agent-feat-chip">${KairosIcons.get('brain', 12)} Memory</span>` : ''}
                ${(agent.tools || []).length ? `<span class="agent-feat-chip">${KairosIcons.get('wrench', 12)} ${agent.tools.length} Tool${agent.tools.length > 1 ? 's' : ''}</span>` : ''}
              </div>
            </div>
          </div>

          <!-- Capabilities -->
          <div class="agent-capabilities">
            <div class="agent-cap-label">Capabilities</div>
            <div class="agent-cap-chips">
              ${(agent.capabilities || []).map((c) => `<span class="agent-cap-chip">${escapeHtml(c)}</span>`).join('')}
            </div>
          </div>

          <!-- Action Row -->
          <div class="agent-action-row">
            <button class="btn-agent-action primary" id="btn-agent-new-chat" data-agent-id="${agent.id}">
              ${KairosIcons.get('plus', 13)} New Conversation
            </button>
            <button class="btn-agent-action" id="btn-agent-clear" data-agent-id="${agent.id}">
              ${KairosIcons.get('trash', 13)} Clear History
            </button>
            <button class="btn-agent-action ${agent.pinned ? 'active' : ''}" id="btn-agent-pin" data-agent-id="${agent.id}">
              ${KairosIcons.get('pin', 13)} ${agent.pinned ? 'Pinned' : 'Pin'}
            </button>
          </div>
        </div>

        <!-- Chat Area -->
        <div class="agent-chat-area" id="agent-chat-area">
          ${
            history.length === 0
              ? `
            <div class="agent-chat-welcome">
              <div class="agent-chat-welcome-avatar">${KairosIcons.get(agent.avatar, 32)}</div>
              <div class="agent-chat-welcome-text">
                <strong>${escapeHtml(agent.name)}</strong> is ready to help.
                <br>Start a conversation below.
              </div>
            </div>
          `
              : history.map((msg) => renderChatBubble(msg)).join('')
          }
        </div>

        <!-- Input Area -->
        <div class="agent-chat-input-wrap">
          <div class="agent-chat-input-inner">
            <textarea
              class="agent-chat-input"
              id="agent-chat-input"
              placeholder="Message ${escapeHtml(agent.name)}…"
              rows="1"
            ></textarea>
            <button class="agent-send-btn" id="btn-agent-send" data-agent-id="${agent.id}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"></line>
                <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
              </svg>
            </button>
          </div>
          <div class="agent-chat-hint">Press <kbd>Enter</kbd> to send · <kbd>Shift+Enter</kbd> for new line</div>
        </div>
      </div>
    `;
  }

  function renderChatBubble(msg) {
    const isUser = msg.role === 'user';
    return `
      <div class="agent-msg ${isUser ? 'agent-msg-user' : 'agent-msg-ai'}">
        <div class="agent-msg-bubble">
          <div class="agent-msg-content">${escapeHtml(msg.content)}</div>
          ${msg.tokens ? `<div class="agent-msg-meta">${msg.tokens} tokens</div>` : ''}
        </div>
      </div>
    `;
  }

  function bindEvents(container, agents) {
    // Category filter
    container.querySelectorAll('.agent-cat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _currentCategory = btn.dataset.cat;
        render(container);
      });
    });

    // Agent selection
    container.querySelectorAll('.agent-list-item').forEach((item) => {
      item.addEventListener('click', () => {
        _activeAgentId = item.dataset.agentId;
        render(container);
      });
    });

    // New chat / clear / pin
    const btnNew = container.querySelector('#btn-agent-new-chat');
    if (btnNew) {
      btnNew.addEventListener('click', () => {
        Store.clearAgentHistory(btnNew.dataset.agentId);
        render(container);
      });
    }

    const btnClear = container.querySelector('#btn-agent-clear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        Store.clearAgentHistory(btnClear.dataset.agentId);
        render(container);
      });
    }

    const btnPin = container.querySelector('#btn-agent-pin');
    if (btnPin) {
      btnPin.addEventListener('click', () => {
        const agent = Store.getAgent(btnPin.dataset.agentId);
        if (agent) {
          Store.updateAgent(agent.id, { pinned: !agent.pinned });
          render(container);
        }
      });
    }

    // Chat input auto-resize
    const input = container.querySelector('#agent-chat-input');
    if (input) {
      input.addEventListener('input', () => {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 160) + 'px';
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendAgentMessage(container, agents);
        }
      });
    }

    const btnSend = container.querySelector('#btn-agent-send');
    if (btnSend) {
      btnSend.addEventListener('click', () => sendAgentMessage(container, agents));
    }
  }

  async function sendAgentMessage(container, agents) {
    if (_streaming) return;
    const input = container.querySelector('#agent-chat-input');
    const chatArea = container.querySelector('#agent-chat-area');
    if (!input || !chatArea) return;

    const text = input.value.trim();
    if (!text) return;

    const agent = agents.find((a) => a.id === _activeAgentId);
    if (!agent) return;

    const settings = Store.getSettings();
    if (!settings.apiKey) {
      showToast('Please set your API key in Settings first.', 'warning');
      return;
    }

    // Build messages array
    const messages = [
      { role: 'system', content: agent.systemPrompt },
      ...(agent.history || []).slice(-10),
      { role: 'user', content: text },
    ];

    const promptSize = messages.map((m) => m.content).join(' ').length;

    // ── PROMPT GUARD, RATE LIMITING & BUDGET CHECK ────────────────────────
    try {
      const userId = Store.getCurrentUserId();

      // Screen for prompt injection before anything is spent. This view calls
      // NIMClient directly rather than going through NIMClientWrapper, so it
      // has to run the guard itself — the agent's system prompt is included
      // because a stored agent definition is as much an injection vector as
      // the message just typed.
      if (window.PromptGuardClient) {
        const validation = await window.PromptGuardClient.validateInput(
          messages.map((m) => m.content).join('\n'),
          { userId, operation: 'agentChat' }
        );
        if (validation.blocked) {
          const message = await window.PromptGuardClient.getUserMessage(validation.violations);
          showToast(message, 'error');
          return;
        }
      }

      // Check rate limits
      const rateLimitCheck = await window.cvgenie.rateLimit.check(userId, 'agentChat');
      if (!rateLimitCheck.allowed) {
        const retryMinutes = Math.ceil(rateLimitCheck.retryAfter / 60);
        showToast(
          `Rate limit exceeded. ${rateLimitCheck.reason}. Try again in ${retryMinutes} minute${retryMinutes > 1 ? 's' : ''}.`,
          'error'
        );
        return;
      }

      // Estimate cost
      const estimate = await window.cvgenie.cost.estimate('agentChat', {
        inputSize: promptSize,
        provider: 'nvidia-nim',
        model: agent.defaultModel,
      });

      // Check budget
      const budgetCheck = await window.cvgenie.budget.check(userId, estimate.estimatedCost);
      if (!budgetCheck.allowed) {
        showToast(
          `Budget limit reached. ${budgetCheck.reason}. Current: $${budgetCheck.current}, Limit: $${budgetCheck.limit}`,
          'error'
        );
        return;
      }

      // Show budget alerts if any
      if (budgetCheck.alerts && budgetCheck.alerts.length > 0) {
        for (const alert of budgetCheck.alerts) {
          showToast(alert.message, alert.level === 'high' ? 'warning' : 'info');
        }
      }

      // Show confirmation if needed (only for high-cost operations)
      if (estimate.estimatedCost >= 0.08) {
        const budgetSummary = await window.cvgenie.budget.getSummary(userId);
        const confirmed = await window.CostConfirmation.show(estimate, budgetSummary);
        if (!confirmed) {
          showToast('Agent chat cancelled', 'info');
          return;
        }
      }

      // Record rate limit usage
      await window.cvgenie.rateLimit.record(userId, 'agentChat');
    } catch (e) {
      showToast(`Error: ${e.message}`, 'error');
      return;
    }
    // ────────────────────────────────────────────────────────────────────────

    input.value = '';
    input.style.height = 'auto';

    // Add user message to DOM and store
    const userMsg = { role: 'user', content: text };
    Store.addAgentMessage(agent.id, userMsg);
    chatArea.innerHTML += renderChatBubble(userMsg);

    // Add streaming AI bubble
    const aiBubbleId = 'ai-bubble-' + Date.now();
    chatArea.innerHTML += `
      <div class="agent-msg agent-msg-ai" id="${aiBubbleId}">
        <div class="agent-msg-bubble">
          <div class="agent-msg-content streaming-dots"><span></span><span></span><span></span></div>
        </div>
      </div>
    `;
    chatArea.scrollTop = chatArea.scrollHeight;

    _streaming = true;
    _abortController = new AbortController();

    let accumulated = '';
    const aiBubble = container.querySelector(`#${aiBubbleId} .agent-msg-content`);
    const startTime = Date.now();

    try {
      const stream = await NIMClient.streamChat(
        {
          model: agent.defaultModel,
          messages,
          temperature: agent.temperature,
          apiKey: settings.apiKey,
        },
        (token) => {
          accumulated += token;
          if (aiBubble) aiBubble.textContent = accumulated;
          chatArea.scrollTop = chatArea.scrollHeight;
        },
        _abortController.signal
      );

      // Calculate actual cost from the token counts the API reported.
      const duration = Date.now() - startTime;
      const userId = Store.getCurrentUserId();
      const inputTokens = stream.promptTokens || Math.floor(promptSize / 4);
      const outputTokens = stream.completionTokens || Math.floor(accumulated.length / 4);
      const totalTokens = inputTokens + outputTokens;

      const costDetails = await window.cvgenie.cost.calculateActual(inputTokens, outputTokens, {
        provider: 'nvidia-nim',
        model: agent.defaultModel,
      });

      // Record cost
      await window.cvgenie.cost.record(
        userId,
        'agentChat',
        { estimatedCost: costDetails.totalCost },
        costDetails
      );

      // Track in Store
      Store.addUsage(totalTokens, costDetails.totalCost);

      console.log('[Agent Chat] Generated in', duration, 'ms. Cost:', costDetails.totalCost);
    } catch (err) {
      if (err.name !== 'AbortError') {
        if (aiBubble) aiBubble.textContent = `Error: ${err.message}`;
      }
    } finally {
      _streaming = false;
      _abortController = null;
      if (accumulated) {
        Store.addAgentMessage(agent.id, { role: 'assistant', content: accumulated });
      }
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, type) {
    const tc = document.querySelector('#toast-container');
    if (!tc) return;
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.textContent = msg;
    tc.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  return { render };
})();

// Published on window because app.js dispatches through `if (window.AgentsView)`.
// `const AgentsView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.AgentsView = AgentsView;
}

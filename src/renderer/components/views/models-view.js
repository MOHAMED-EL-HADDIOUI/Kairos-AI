// Kairos AI — Model Hub View (Live NVIDIA NIM + Multi-Provider)
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
/* global KairosIcons */
window.KairosModelsView = {
  _t(key, fallback) {
    return window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key;
  },
  _nimModels: null, // cached live fetch results
  _fetchState: 'idle', // idle | loading | done | error
  _filterProvider: 'all',
  _searchQuery: '',

  // ── Static catalogue for non-NIM providers ───────────────────────────────
  STATIC_PROVIDERS: [
    {
      id: 'openai',
      label: 'OpenAI',
      color: '#10a37f',
      logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4d/OpenAI_Logo.svg/512px-OpenAI_Logo.svg.png',
      models: [
        {
          id: 'gpt-4o',
          name: 'GPT-4o',
          ctx: '128k',
          pricing: '$5/1M',
          best: 'Reasoning & Writing',
        },
        {
          id: 'gpt-4o-mini',
          name: 'GPT-4o Mini',
          ctx: '128k',
          pricing: '$0.15/1M',
          best: 'Speed & Cost',
        },
        { id: 'o3-mini', name: 'o3 Mini', ctx: '200k', pricing: '$1.1/1M', best: 'STEM & Logic' },
        {
          id: 'gpt-4-turbo',
          name: 'GPT-4 Turbo',
          ctx: '128k',
          pricing: '$10/1M',
          best: 'Complex Tasks',
        },
      ],
    },
    {
      id: 'anthropic',
      label: 'Anthropic',
      color: '#d4a574',
      models: [
        {
          id: 'claude-3-7-sonnet',
          name: 'Claude 3.7 Sonnet',
          ctx: '200k',
          pricing: '$3/1M',
          best: 'Executive Writing',
        },
        {
          id: 'claude-3-5-haiku',
          name: 'Claude 3.5 Haiku',
          ctx: '200k',
          pricing: '$0.8/1M',
          best: 'Fast Drafts',
        },
        {
          id: 'claude-3-opus',
          name: 'Claude 3 Opus',
          ctx: '200k',
          pricing: '$15/1M',
          best: 'Deep Analysis',
        },
      ],
    },
    {
      id: 'deepseek',
      label: 'DeepSeek',
      color: '#4f8ef7',
      models: [
        {
          id: 'deepseek-chat',
          name: 'DeepSeek V3',
          ctx: '64k',
          pricing: '$0.14/1M',
          best: 'General Chat',
        },
        {
          id: 'deepseek-reasoner',
          name: 'DeepSeek R1',
          ctx: '64k',
          pricing: '$0.55/1M',
          best: 'Chain-of-Thought',
        },
      ],
    },
    {
      id: 'mistral',
      label: 'Mistral AI',
      color: '#f7931e',
      models: [
        {
          id: 'mistral-large-latest',
          name: 'Mistral Large 2',
          ctx: '128k',
          pricing: '$2/1M',
          best: 'Multilingual',
        },
        {
          id: 'codestral-latest',
          name: 'Codestral',
          ctx: '32k',
          pricing: '$1/1M',
          best: 'Code Generation',
        },
        {
          id: 'pixtral-large-2411',
          name: 'Pixtral Large',
          ctx: '128k',
          pricing: '$2/1M',
          best: 'Vision + Text',
        },
      ],
    },
    {
      id: 'local',
      label: 'Local (Ollama)',
      color: '#22c55e',
      models: [
        {
          id: 'ollama/llama3.2',
          name: 'Llama 3.2 3B',
          ctx: '128k',
          pricing: 'Free',
          best: 'Private / Offline',
        },
        {
          id: 'ollama/mistral',
          name: 'Mistral 7B',
          ctx: '32k',
          pricing: 'Free',
          best: 'Fast Local Inference',
        },
        {
          id: 'ollama/deepseek-r1',
          name: 'DeepSeek-R1 8B',
          ctx: '64k',
          pricing: 'Free',
          best: 'Offline Reasoning',
        },
        {
          id: 'ollama/qwen2.5',
          name: 'Qwen 2.5 7B',
          ctx: '128k',
          pricing: 'Free',
          best: 'Multilingual Local',
        },
      ],
    },
  ],

  render(container, state, onNavigate) {
    const apiKey = state.settings?.apiKey;
    const currentModel = state.settings?.model || '';

    container.innerHTML = `
      <div class="view-container models-hub">

        <!-- Header -->
        <div class="view-header">
          <div>
            <h2>${this._t('models.title')}</h2>
            <p>${this._t('models.subtitle')}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="text" class="text-input text-input-sm" id="model-search"
              placeholder="${this._t('models.searchPlaceholder')}…" style="width:200px;" value="${this._escape(this._searchQuery)}"/>
            <button class="btn btn-secondary btn-sm" id="btn-refresh-nim">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
              ${apiKey ? this._t('models.refreshNim') : this._t('models.connectNim')}
            </button>
          </div>
        </div>

        <!-- Provider filter tabs -->
        <div class="model-provider-tabs" id="model-provider-tabs">
          <button class="provider-tab ${this._filterProvider === 'all' ? 'active' : ''}" data-provider="all">${this._t('models.allProviders')}</button>
          <button class="provider-tab ${this._filterProvider === 'nvidia' ? 'active' : ''}" data-provider="nvidia">
            <span style="color:#76b900;display:inline-flex;align-items:center;">${KairosIcons.get('dot', 10)}</span> NVIDIA NIM
            ${apiKey ? '' : `<span class="tab-no-key">${this._t('models.noApiKeyBadge')}</span>`}
          </button>
          ${this.STATIC_PROVIDERS.map(
            (p) => `
            <button class="provider-tab ${this._filterProvider === p.id ? 'active' : ''}" data-provider="${p.id}">${p.label}</button>
          `
          ).join('')}
        </div>

        <!-- NVIDIA NIM Section -->
        <div class="model-section" id="section-nvidia" ${this._filterProvider !== 'all' && this._filterProvider !== 'nvidia' ? 'style="display:none"' : ''}>
          <div class="model-section-header">
            <div class="model-section-title">
              <span class="section-dot" style="background:#76b900;"></span>
              NVIDIA NIM — ${this._t('models.nimSection')}
            </div>
            <span class="badge badge-purple">${apiKey ? this._t('models.connected') : this._t('models.noKey')}</span>
          </div>
          <div id="nvidia-models-panel">
            ${this._renderNvidiaPanel(apiKey, currentModel)}
          </div>
        </div>

        <!-- Static provider sections -->
        ${this.STATIC_PROVIDERS.map(
          (p) => `
          <div class="model-section" id="section-${p.id}"
            ${this._filterProvider !== 'all' && this._filterProvider !== p.id ? 'style="display:none"' : ''}>
            <div class="model-section-header">
              <div class="model-section-title">
                <span class="section-dot" style="background:${p.color};"></span>
                ${p.label}
              </div>
            </div>
            <div class="models-grid">
              ${
                p.models
                  .filter(
                    (m) =>
                      !this._searchQuery ||
                      m.name.toLowerCase().includes(this._searchQuery.toLowerCase()) ||
                      m.id.toLowerCase().includes(this._searchQuery.toLowerCase())
                  )
                  .map((m) => this._renderStaticCard(m, p, currentModel))
                  .join('') || `<p class="no-results">${this._t('models.noMatch')}</p>`
              }
            </div>
          </div>
        `
        ).join('')}

      </div>
    `;

    this._bindEvents(container, state, onNavigate);

    // Auto-fetch NIM models if key present and not yet loaded
    if (apiKey && !this._nimModels && this._fetchState === 'idle') {
      this._fetchNimModels(container, state, apiKey);
    }
  },

  // ── NVIDIA panel rendering ────────────────────────────────────────────────

  _renderNvidiaPanel(apiKey, currentModel) {
    if (!apiKey) {
      return `
        <div class="model-no-key">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.4"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <p>${this._t('models.noNimKey')}</p>
          <p class="model-no-key-hint">${this._t('models.noKeyHint').replace('{settings}', '<strong>Settings → API Keys</strong>').replace('{link}', '<a href="https://build.nvidia.com" target="_blank">build.nvidia.com</a>')}</p>
        </div>`;
    }
    if (this._fetchState === 'loading') {
      return `
        <div class="model-loading">
          <div class="model-spinner"></div>
          <span>${this._t('models.fetching')}…</span>
        </div>`;
    }
    if (this._fetchState === 'error') {
      return `
        <div class="model-error">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style="stroke: var(--k-error)" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          ${this._t('models.fetchFailed')}
        </div>`;
    }
    if (this._nimModels && this._nimModels.length > 0) {
      const filtered = this._nimModels.filter(
        (m) =>
          !this._searchQuery ||
          m.displayName.toLowerCase().includes(this._searchQuery.toLowerCase()) ||
          m.id.toLowerCase().includes(this._searchQuery.toLowerCase())
      );
      return filtered.length
        ? `<div class="models-grid">${filtered.map((m) => this._renderNimCard(m, currentModel)).join('')}</div>`
        : `<p class="no-results">${this._t('models.noMatchQuery').replace('{q}', this._escape(this._searchQuery))}</p>`;
    }
    return `
      <div class="model-idle-hint">
        <p>${this._t('models.idleHint').replace('{refresh}', '<strong>' + this._t('models.refreshNim') + '</strong>')}</p>
      </div>`;
  },

  _renderNimCard(m, currentModel) {
    const isActive = m.id === currentModel;
    const provider = m.owned_by || m.id.split('/')[0] || 'nvidia';
    return `
      <div class="model-card ${isActive ? 'active-model' : ''}">
        <div class="model-card-header">
          <div class="model-name-title">
            <h3 title="${this._escape(m.id)}">${this._escape(m.displayName)}</h3>
            <span class="provider-pill">${this._escape(provider)}</span>
          </div>
          <span class="badge badge-purple">NIM</span>
        </div>
        <div class="model-id-row">${this._escape(m.id)}</div>
        <div class="model-card-footer">
          <span class="status-indicator online">● ${this._t('models.live')}</span>
          <button class="btn btn-sm ${isActive ? 'btn-gold' : 'btn-secondary'} btn-set-model" data-id="${this._escape(m.id)}">
            ${isActive ? KairosIcons.get('check', 12, { strokeWidth: 3 }) + this._t('models.active') : this._t('models.activate')}
          </button>
        </div>
      </div>`;
  },

  _renderStaticCard(m, provider, currentModel) {
    const isActive = m.id === currentModel;
    return `
      <div class="model-card ${isActive ? 'active-model' : ''}">
        <div class="model-card-header">
          <div class="model-name-title">
            <h3>${this._escape(m.name)}</h3>
            <span class="provider-pill" style="border-color:${provider.color}33;color:${provider.color};">${provider.label}</span>
          </div>
          <span class="badge ${provider.id === 'local' ? 'badge-green' : 'badge-purple'}">${provider.id === 'local' ? this._t('models.local') : this._t('models.cloud')}</span>
        </div>
        <div class="model-specs">
          <div class="spec-item"><div class="spec-label">${this._t('models.specContext')}</div><div class="spec-value">${m.ctx}</div></div>
          <div class="spec-item"><div class="spec-label">${this._t('models.specPricing')}</div><div class="spec-value">${m.pricing}</div></div>
          <div class="spec-item"><div class="spec-label">${this._t('models.specBestFor')}</div><div class="spec-value">${m.best}</div></div>
        </div>
        <div class="model-card-footer">
          <span class="status-indicator ${provider.id === 'local' ? 'local' : 'online'}">● ${provider.id === 'local' ? this._t('models.offline') : this._t('models.api')}</span>
          <button class="btn btn-sm ${isActive ? 'btn-gold' : 'btn-secondary'} btn-set-model" data-id="${this._escape(m.id)}">
            ${isActive ? KairosIcons.get('check', 12, { strokeWidth: 3 }) + this._t('models.active') : this._t('models.activate')}
          </button>
        </div>
      </div>`;
  },

  // ── Live NIM fetch ────────────────────────────────────────────────────────

  async _fetchNimModels(container, state, apiKey) {
    this._fetchState = 'loading';
    this._updateNvidiaPanel(container, state);
    try {
      const models = await NIMClient.fetchModels(apiKey);
      this._nimModels = models;
      this._fetchState = 'done';
    } catch (e) {
      console.warn('NIM model fetch error:', e);
      this._fetchState = 'error';
    }
    this._updateNvidiaPanel(container, state);
    // Re-bind set-model buttons in the nvidia panel
    this._bindSetModelButtons(container, state);
  },

  _updateNvidiaPanel(container, state) {
    const panel = container.querySelector('#nvidia-models-panel');
    if (!panel) return;
    panel.innerHTML = this._renderNvidiaPanel(state.settings?.apiKey, state.settings?.model || '');
    this._bindSetModelButtons(container, state);
  },

  // ── Event binding ─────────────────────────────────────────────────────────

  _bindEvents(container, state, onNavigate) {
    // Provider tabs
    container.querySelectorAll('.provider-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this._filterProvider = tab.dataset.provider;
        this.render(container, Store._state, onNavigate);
      });
    });

    // Search
    container.querySelector('#model-search')?.addEventListener('input', (e) => {
      this._searchQuery = e.target.value;
      this.render(container, Store._state, onNavigate);
    });

    // Refresh NIM
    container.querySelector('#btn-refresh-nim')?.addEventListener('click', () => {
      const key = Store._state.settings?.apiKey;
      if (!key) {
        onNavigate('settings');
        return;
      }
      this._nimModels = null;
      this._fetchState = 'idle';
      this._fetchNimModels(container, Store._state, key);
    });

    this._bindSetModelButtons(container, state);
  },

  _bindSetModelButtons(container, state) {
    container.querySelectorAll('.btn-set-model').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        Store.updateSettings({ model: id });
        // Update all buttons in-place without full re-render
        container.querySelectorAll('.model-card').forEach((card) => {
          const cardBtn = card.querySelector('.btn-set-model');
          const cardId = cardBtn?.dataset.id;
          if (!cardBtn) return;
          const isNow = cardId === id;
          card.classList.toggle('active-model', isNow);
          cardBtn.innerHTML = isNow ? KairosIcons.get('check', 12, { strokeWidth: 3 }) + ' Active' : 'Activate';
          cardBtn.className = `btn btn-sm ${isNow ? 'btn-gold' : 'btn-secondary'} btn-set-model`;
          cardBtn.dataset.id = cardId;
        });
        // Update chat active model display if visible
        const chatModelEl = document.querySelector('#chat-active-model');
        if (chatModelEl) chatModelEl.textContent = id;
      });
    });
  },

  _escape(str) {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },
};

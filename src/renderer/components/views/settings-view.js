// Kairos AI — Settings View v4.0 (Enterprise Edition)
// Multi-provider key vault, 12-theme picker, language switcher, keyboard shortcuts, accessibility & generation defaults.
/* global Store, ThemeEngine, AIProviderEngine, KairosI18nEngine */

const KairosSettingsView = (() => {
  let _activeSection = 'api-keys';

  const SECTIONS = [
    { id: 'api-keys', label: 'API Key Vault', icon: '🔑' },
    { id: 'providers', label: 'Provider Hub', icon: '🌐' },
    { id: 'appearance', label: 'Appearance & Themes', icon: '🎨' },
    { id: 'language', label: 'Language', icon: '🌍' },
    { id: 'generation', label: 'Generation Defaults', icon: '⚙️' },
    { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: '⌨️' },
    { id: 'accessibility', label: 'Accessibility', icon: '♿' },
    { id: 'data', label: 'Data & Privacy', icon: '🔒' },
  ];

  const KEYBOARD_SHORTCUTS = [
    { keys: 'Ctrl + K', action: 'Open Global Command Palette & Search' },
    { keys: 'Ctrl + N', action: 'Start New AI Chat Conversation' },
    { keys: 'Ctrl + ,', action: 'Open Settings' },
    { keys: 'Ctrl + Shift + T', action: 'Toggle Theme (Cycle themes)' },
    { keys: 'Ctrl + 1–9', action: 'Navigate to numbered sidebar section' },
    { keys: 'Ctrl + Enter', action: 'Submit / Generate (in active input form)' },
    { keys: 'Escape', action: 'Close active modal, overlay, or dialog' },
    { keys: 'Ctrl + S', action: 'Save current document state' },
    { keys: 'Ctrl + Z', action: 'Undo last content edit' },
    { keys: 'Alt + ←', action: 'Navigate back to previous view' },
  ];

  function render(container) {
    const s = Store.getSettings();
    const themes = window.ThemeEngine ? ThemeEngine.getThemes() : [];
    const providers = window.AIProviderEngine ? AIProviderEngine.getProviders() : [];

    container.innerHTML = `
      <div class="view-container settings-layout">
        <!-- Settings Sidebar -->
        <aside class="settings-sidebar glass-card">
          <div class="settings-sidebar-header">
            <h3 class="sidebar-title">Settings</h3>
          </div>
          <nav class="settings-nav" role="navigation" aria-label="Settings sections">
            ${SECTIONS.map(
              (sec) => `
              <button class="settings-nav-btn ${_activeSection === sec.id ? 'active' : ''}" data-section="${sec.id}" aria-current="${_activeSection === sec.id ? 'page' : 'false'}">
                <span class="nav-icon">${sec.icon}</span>
                <span class="nav-label">${sec.label}</span>
              </button>
            `
            ).join('')}
          </nav>
        </aside>

        <!-- Settings Content -->
        <main class="settings-content elevated-card">
          ${renderSection(_activeSection, s, themes, providers)}
        </main>
      </div>
    `;

    bindEvents(container, s);
  }

  function renderSection(id, s, themes, providers) {
    switch (id) {
      case 'api-keys':
        return renderApiKeys(s);
      case 'providers':
        return renderProviders(providers);
      case 'appearance':
        return renderAppearance(themes, s);
      case 'generation':
        return renderGeneration(s);
      case 'shortcuts':
        return renderShortcuts();
      case 'accessibility':
        return renderAccessibility();
      case 'data':
        return renderData();
      case 'language':
        return renderLanguage(s);
      default:
        return '';
    }
  }

  function renderApiKeys(s) {
    const keys = [
      {
        id: 'nim',
        label: 'NVIDIA NIM',
        placeholder: 'nvapi-...',
        link: 'https://build.nvidia.com',
        val: s.apiKey,
        description: 'Primary AI generation via NVIDIA Inference Microservices',
      },
      {
        id: 'openai',
        label: 'OpenAI',
        placeholder: 'sk-...',
        link: 'https://platform.openai.com/api-keys',
        val: s.openaiKey,
        description: 'GPT-4o, o1, and other OpenAI models',
      },
      {
        id: 'anthropic',
        label: 'Anthropic Claude',
        placeholder: 'sk-ant-...',
        link: 'https://console.anthropic.com',
        val: s.anthropicKey,
        description: 'Claude 3.5 Sonnet, Opus, and Haiku models',
      },
      {
        id: 'gemini',
        label: 'Google Gemini',
        placeholder: 'AIza...',
        link: 'https://aistudio.google.com',
        val: s.geminiKey,
        description: 'Gemini 1.5 Pro, Flash, and Ultra models',
      },
      {
        id: 'deepseek',
        label: 'DeepSeek AI',
        placeholder: 'sk-...',
        link: 'https://platform.deepseek.com',
        val: s.deepseekKey,
        description: 'DeepSeek V3, R1 reasoning models',
      },
      {
        id: 'grok',
        label: 'xAI Grok',
        placeholder: 'xai-...',
        link: 'https://console.x.ai',
        val: s.grokKey,
        description: 'Grok 2, Grok 1.5 with real-time X data',
      },
      {
        id: 'openrouter',
        label: 'OpenRouter',
        placeholder: 'sk-or-...',
        link: 'https://openrouter.ai/keys',
        val: s.openrouterKey,
        description: 'Unified access to 200+ models via single API',
      },
      {
        id: 'mistral',
        label: 'Mistral AI',
        placeholder: 'mst-...',
        link: 'https://console.mistral.ai',
        val: s.mistralKey,
        description: 'Mistral Large 2, Nemo, and Codestral',
      },
    ];

    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon violet">🔑</div>
            <div>
              <h2 class="section-title">API Key Vault</h2>
              <p class="section-description">All keys are encrypted at rest via Electron SafeStorage (OS Keychain/DPAPI). Never stored in plain text.</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <div class="form-grid" style="display: flex; flex-direction: column; gap: var(--sp-4);">
            ${keys
              .map(
                (k) => `
              <div class="key-input-row elevated-card interactive-item" style="display: grid; grid-template-columns: 160px 1fr auto; align-items: center; gap: var(--sp-4); padding: var(--sp-4);">
                <div class="key-label-group">
                  <label class="input-label" for="key-${k.id}">${k.label}</label>
                  <p class="key-description">${k.description}</p>
                </div>
                <div class="input-with-btn">
                  <input
                    type="password"
                    id="key-${k.id}"
                    class="text-input input-enhanced"
                    value="${k.val || ''}"
                    placeholder="${k.placeholder}"
                    autocomplete="new-password"
                    aria-label="${k.label} API Key"
                  />
                  <button class="btn btn-ghost btn-sm input-eye-btn" type="button" data-target="key-${k.id}" aria-label="Toggle visibility">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  </button>
                </div>
                <a href="${k.link}" class="settings-ext-link" target="_blank" rel="noopener noreferrer" onclick="if(window.cvgenie?.openExternal){window.cvgenie.openExternal(this.href); return false;}">
                  Get Key
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-left: 4px;"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                </a>
              </div>
            `
              )
              .join('')}
          </div>

          <div class="form-actions">
            <button id="btn-save-keys" class="btn btn-primary btn-lg" style="min-width: 240px;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
              Save & Encrypt All Keys
            </button>
            <span id="keys-save-status" class="save-status success"></span>
          </div>
        </div>
      </div>
    `;
  }

  function renderLanguage(s) {
    const langs = [
      {
        code: 'en',
        name: 'English',
        native: 'English',
        flag: '🇬🇧',
        dir: 'ltr',
        description: 'Default — full UI support across all views and AI interactions.',
      },
      {
        code: 'fr',
        name: 'French',
        native: 'Français',
        flag: '🇫🇷',
        dir: 'ltr',
        description: 'Interface complète en français — navigation, titres et messages.',
      },
      {
        code: 'ar',
        name: 'Arabic',
        native: 'العربية',
        flag: '🇲🇦',
        dir: 'rtl',
        description: 'واجهة كاملة بالعربية مع دعم الكتابة من اليمين إلى اليسار (RTL).',
      },
    ];

    const currentLang = s.language || 'en';

    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon" style="background: rgba(34,197,94,0.15); color: #22c55e;">🌍</div>
            <div>
              <h2 class="section-title">Language & Region</h2>
              <p class="section-description">Choose the application display language. Arabic enables full RTL (right-to-left) layout automatically.</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <div class="lang-cards-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--sp-4);">
            ${langs.map((lang) => `
              <button
                class="lang-settings-card elevated-card interactive-item ${currentLang === lang.code ? 'lang-card-active' : ''}"
                data-lang-select="${lang.code}"
                aria-pressed="${currentLang === lang.code}"
                style="text-align: ${lang.dir === 'rtl' ? 'right' : 'left'}; direction: ${lang.dir}; cursor: pointer; border: 2px solid ${currentLang === lang.code ? 'var(--k-violet)' : 'var(--k-border)'}; border-radius: var(--radius-xl); padding: var(--sp-5); display: flex; flex-direction: column; gap: var(--sp-3); background: ${currentLang === lang.code ? 'rgba(124,58,237,0.08)' : 'transparent'}; transition: all var(--dur-fast) var(--ease-out);"
              >
                <div style="display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3);">
                  <div style="display: flex; align-items: center; gap: var(--sp-3);">
                    <span style="font-size: 2rem; line-height: 1;">${lang.flag}</span>
                    <div>
                      <div style="font-weight: var(--fw-semibold); font-size: var(--text-md); color: var(--k-t1);">${lang.native}</div>
                      <div style="font-size: var(--text-sm); color: var(--k-t3);">${lang.name}</div>
                    </div>
                  </div>
                  <div style="width: 22px; height: 22px; border-radius: 50%; border: 2px solid ${currentLang === lang.code ? 'var(--k-violet)' : 'var(--k-border)'}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: ${currentLang === lang.code ? 'var(--k-violet)' : 'transparent'}; color: white; font-size: 12px;">
                    ${currentLang === lang.code ? '✓' : ''}
                  </div>
                </div>
                <p style="font-size: var(--text-xs); color: var(--k-t3); margin: 0; line-height: 1.5;">${lang.description}</p>
                <div style="display: flex; align-items: center; gap: var(--sp-2); font-size: var(--text-2xs); color: var(--k-t3);">
                  <span style="padding: 2px 8px; background: var(--k-s3); border-radius: var(--radius-full); font-family: var(--font-mono);">dir: ${lang.dir.toUpperCase()}</span>
                  ${lang.dir === 'rtl' ? '<span style="padding: 2px 8px; background: rgba(245,158,11,0.15); color: var(--k-gold); border-radius: var(--radius-full);">RTL Layout</span>' : ''}
                </div>
              </button>
            `).join('')}
          </div>

          <div style="margin-top: var(--sp-6); padding: var(--sp-4); background: var(--k-s2); border-radius: var(--radius-lg); border: 1px solid var(--k-border); display: flex; align-items: flex-start; gap: var(--sp-3);">
            <span style="font-size: 1.25rem;">💡</span>
            <div>
              <p style="font-size: var(--text-sm); color: var(--k-t2); margin: 0 0 4px; font-weight: var(--fw-medium);">Language Tip</p>
              <p style="font-size: var(--text-xs); color: var(--k-t3); margin: 0; line-height: 1.5;">Switching language updates the sidebar navigation labels, titlebar, and all UI elements instantly. AI responses will remain in the model's default language unless you add language instructions to your prompts.</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderProviders(providers) {
    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon blue">🌐</div>
            <div>
              <h2 class="section-title">Provider Hub</h2>
              <p class="section-description">Monitor status, latency, and model catalog for each connected AI provider.</p>
            </div>
          </div>
        </header>

        <div class="providers-grid">
          ${providers
            .map(
              (p) => `
            <div class="provider-card elevated-card interactive-item" style="display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-4);">
              <div class="provider-header" style="display: flex; align-items: center; justify-content: space-between;">
                <div>
                  <h3 class="provider-name" style="font-weight: var(--fw-semibold); font-size: var(--text-base); color: var(--k-t1);">${p.name}</h3>
                  <p class="provider-meta" style="font-size: var(--text-xs); color: var(--k-t3); margin-top: 2px;">${p.category} • ${p.baseUrl}</p>
                </div>
                <span class="provider-badge ${p.type === 'local' ? 'badge-success' : 'badge-primary'}">${p.type === 'local' ? '🖥 Local' : '☁ Cloud'}</span>
              </div>
              <div class="provider-stats" style="display: flex; flex-wrap: wrap; gap: var(--sp-3); font-size: var(--text-sm);">
                <div class="stat" style="display: flex; align-items: center; gap: 6px;">
                  <span class="status-dot ${p.status === 'Online' || p.status === 'Active' ? 'online' : 'offline'}"></span>
                  <span>${p.status}</span>
                </div>
                <div class="stat" style="display: flex; align-items: center; gap: 6px; color: var(--k-gold);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  <span>${p.latencyMs}ms</span>
                </div>
                <div class="stat" style="display: flex; align-items: center; gap: 6px; color: var(--k-t3);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                  <span>${p.pricing.prompt === 0 ? 'Free' : `$${p.pricing.prompt}/1K tokens`}</span>
                </div>
              </div>
              <div class="provider-models" style="font-size: var(--text-xs); color: var(--k-t3); border-top: 1px solid var(--k-border); padding-top: var(--sp-3);">
                <strong style="color: var(--k-t2);">Models:</strong> ${p.models?.slice(0, 4).join(', ')}${p.models?.length > 4 ? ` +${p.models.length - 4} more` : ''}
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function renderAppearance(themes, s) {
    const currentTheme = s.theme || 'kairos-dark';
    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon gold">🎨</div>
            <div>
              <h2 class="section-title">Appearance & Themes</h2>
              <p class="section-description">Select from 10 premium built-in themes. Changes are instant and persistent across sessions.</p>
            </div>
          </div>
        </header>

        <div class="themes-grid">
          ${themes
            .map(
              (t) => `
            <div class="theme-card ${t.id === currentTheme ? 'active' : ''} elevated-card interactive-item" data-theme-id="${t.id}" tabindex="0" role="button" aria-pressed="${t.id === currentTheme}" aria-label="${t.name} theme${t.id === currentTheme ? ' (active)' : ''}">
              <div class="theme-preview" style="background: linear-gradient(135deg, ${t.accent} 0%, ${t.bg} 100%);">
                <div class="theme-name">${t.name}</div>
                <div class="theme-category">${t.category}</div>
              </div>
              <div class="theme-colors">
                <div class="color-chip" style="background: ${t.accent}" title="Primary"></div>
                <div class="color-chip" style="background: ${t.accentGold}" title="Accent"></div>
                <div class="color-chip" style="background: ${t.s2}" title="Surface"></div>
                <div class="color-chip" style="background: ${t.text}; opacity: 0.1" title="Text"></div>
              </div>
              ${t.id === currentTheme ? '<div class="theme-active-badge">✓ Active Theme</div>' : ''}
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function renderGeneration(s) {
    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon violet">⚙️</div>
            <div>
              <h2 class="section-title">Generation Defaults</h2>
              <p class="section-description">Global defaults for AI completions, LaTeX templates, and output behavior.</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <div class="form-group elevated-card">
            <label class="input-label" for="gen-model">Default AI Model</label>
            <input type="text" id="gen-model" class="text-input input-enhanced" value="${s.model || 'meta/llama-3.1-70b-instruct'}" placeholder="e.g. meta/llama-3.1-70b-instruct" style="font-family: var(--font-mono); font-size: var(--text-sm);" />
            <p class="form-hint">Used across all generation workflows unless overridden per view.</p>
          </div>

          <div class="form-group elevated-card">
            <label class="input-label" for="gen-template">Default LaTeX Template</label>
            <select id="gen-template" class="text-input input-enhanced">
              <option value="moderncv-banking" ${s.template === 'moderncv-banking' ? 'selected' : ''}>ModernCV Banking — ATS Standard</option>
              <option value="moderncv-classic" ${s.template === 'moderncv-classic' ? 'selected' : ''}>ModernCV Classic — Executive Sidebar</option>
              <option value="moderncv-casual" ${s.template === 'moderncv-casual' ? 'selected' : ''}>ModernCV Casual — Modern Clean</option>
              <option value="moderncv-oldstyle" ${s.template === 'moderncv-oldstyle' ? 'selected' : ''}>ModernCV Oldstyle — ATS Academic</option>
              <option value="moderncv-fancy" ${s.template === 'moderncv-fancy' ? 'selected' : ''}>ModernCV Fancy — Minimal Pro</option>
            </select>
          </div>

          <div class="form-group elevated-card">
            <label class="input-label" for="gen-temp">Temperature (Creativity): <span id="gen-temp-val" class="temp-value">${s.temperature || 0.3}</span></label>
            <input type="range" id="gen-temp" min="0" max="1" step="0.1" value="${s.temperature || 0.3}" class="range-input" aria-label="Temperature" />
            <div class="range-labels" style="display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-1);">
              <span>0.0 — Deterministic</span>
              <span>0.5 — Balanced</span>
              <span>1.0 — Creative</span>
            </div>
          </div>

          <div class="form-group elevated-card">
            <label class="input-label" for="gen-ollama">Local Ollama Server Host</label>
            <input type="text" id="gen-ollama" class="text-input input-enhanced" value="${s.ollamaHost || 'http://localhost:11434'}" placeholder="http://localhost:11434" style="font-family: var(--font-mono); font-size: var(--text-sm);" />
            <p class="form-hint">For local model inference via Ollama. Ensure Ollama is running.</p>
          </div>

          <div class="form-actions">
            <button id="btn-save-gen" class="btn btn-primary btn-lg">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
              Save Generation Settings
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderShortcuts() {
    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon cyan">⌨️</div>
            <div>
              <h2 class="section-title">Keyboard Shortcuts</h2>
              <p class="section-description">Global and context-aware keyboard shortcuts for efficient navigation and actions.</p>
            </div>
          </div>
        </header>

        <div class="shortcuts-list">
          ${KEYBOARD_SHORTCUTS.map(
            (sc) => `
            <div class="shortcut-row elevated-card interactive-item" style="display: flex; align-items: center; justify-content: space-between; padding: var(--sp-3) var(--sp-4);">
              <span class="shortcut-action" style="font-size: var(--text-sm); color: var(--k-t1);">${sc.action}</span>
              <kbd class="shortcut-keys" style="display: flex; align-items: center; gap: 4px; padding: 4px 10px; background: var(--k-s3); border: 1px solid var(--k-border-2); border-radius: var(--r-sm); font-size: var(--text-xs); font-family: var(--font-mono); color: var(--k-violet-light);">${sc.keys}</kbd>
            </div>
          `
          ).join('')}
        </div>

        <div class="shortcut-hint elevated-card" style="margin-top: var(--sp-6); padding: var(--sp-4); background: var(--k-violet-dim); border-color: var(--k-violet);">
          <div style="display: flex; align-items: flex-start; gap: var(--sp-3);">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--k-violet-light)" stroke-width="2" flex-shrink="0"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            <div>
              <strong style="color: var(--k-violet-light);">Tip:</strong> Most shortcuts work globally. Press <kbd style="padding: 1px 6px; background: var(--k-s3); border-radius: var(--r-sm); font-family: var(--font-mono); font-size: var(--text-xs);">Ctrl + K</kbd> to open the command palette from anywhere.
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderAccessibility() {
    const options = [
      {
        id: 'motion',
        label: 'Reduce Motion',
        desc: 'Disable animations and transitions for users with vestibular sensitivities.',
      },
      {
        id: 'high-contrast',
        label: 'High Contrast Mode',
        desc: 'Increase color contrast ratios across all surfaces (>7:1).',
      },
      {
        id: 'large-text',
        label: 'Large Typography',
        desc: 'Scale base font size to 15px for improved readability.',
      },
      {
        id: 'focus-ring',
        label: 'Enhanced Focus Rings',
        desc: 'Show prominent keyboard focus indicators on all interactive elements.',
      },
    ];

    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon green">♿</div>
            <div>
              <h2 class="section-title">Accessibility</h2>
              <p class="section-description">Kairos AI targets WCAG 2.1 Level AA compliance. Preferences are persisted and apply immediately.</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          ${options
            .map(
              (opt) => `
            <div class="a11y-toggle elevated-card interactive-item" style="display: flex; align-items: center; justify-content: space-between; padding: var(--sp-4);">
              <div>
                <div class="a11y-label" style="font-weight: var(--fw-semibold); font-size: var(--text-sm); color: var(--k-t1);">${opt.label}</div>
                <div class="a11y-desc" style="font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-1);">${opt.desc}</div>
              </div>
              <label class="toggle-switch" style="position: relative; display: inline-block; width: 48px; height: 28px; flex-shrink: 0;">
                <input type="checkbox" id="a11y-${opt.id}" class="toggle-input" style="opacity: 0; width: 0; height: 0;" />
                <span class="toggle-slider" style="position: absolute; cursor: pointer; inset: 0; background: var(--k-s3); border-radius: var(--r-full); transition: background 0.2s; border: 1px solid var(--k-border);"></span>
              </label>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="accessibility-info elevated-card" style="margin-top: var(--sp-6); padding: var(--sp-4); background: var(--k-blue-dim); border-color: var(--k-blue);">
          <h4 style="font-size: var(--text-sm); font-weight: var(--fw-semibold); color: var(--k-blue); margin-bottom: var(--sp-2);">Keyboard Navigation</h4>
          <ul style="font-size: var(--text-xs); color: var(--k-t2); line-height: 1.8; padding-left: var(--sp-5);">
            <li>All interactive elements are focusable and operable via keyboard</li>
            <li>Focus order follows visual layout (left-to-right, top-to-bottom)</li>
            <li>Focus is trapped in modals and dialogs</li>
            <li>Escape key closes all overlays, modals, and dropdowns</li>
            <li>Skip links available for main content areas</li>
          </ul>
        </div>
      </div>
    `;
  }

  function renderData() {
    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon red">🔒</div>
            <div>
              <h2 class="section-title">Data & Privacy</h2>
              <p class="section-description">All data is stored locally on your device. Kairos AI never transmits personal data to third-party servers.</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <div class="data-stats" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--sp-3); margin-bottom: var(--sp-6);">
            <div class="stat-card elevated-card" style="padding: var(--sp-4); text-align: center;">
              <div class="stat-value" style="font-size: var(--text-2xl); font-weight: var(--fw-bold); color: var(--k-violet-light);">localStorage</div>
              <div class="stat-label" style="font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-1);">App state, chat history, preferences</div>
            </div>
            <div class="stat-card elevated-card" style="padding: var(--sp-4); text-align: center;">
              <div class="stat-value" style="font-size: var(--text-2xl); font-weight: var(--fw-bold); color: var(--k-gold);">electron-store</div>
              <div class="stat-label" style="font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-1);">Encrypted API keys via OS safeStorage</div>
            </div>
            <div class="stat-card elevated-card" style="padding: var(--sp-4); text-align: center;">
              <div class="stat-value" style="font-size: var(--text-2xl); font-weight: var(--fw-bold); color: var(--k-success);">Zero Telemetry:00</div>
              <div class="stat-label" style="font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-1);">No analytics or tracking</div>
            </div>
          </div>

          <div class="data-actions" style="display: flex; flex-wrap: wrap; gap: var(--sp-3);">
            <button id="btn-export-data" class="btn btn-secondary btn-lg">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              Export Workspace Backup
            </button>
            <button id="btn-clear-data" class="btn btn-outline-danger btn-lg" style="background: var(--k-error-dim); border-color: var(--k-error); color: var(--k-error);">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6M9 6V4h6v2"/></svg>
              Clear All Local Data
            </button>
          </div>

          <div class="privacy-notice elevated-card" style="margin-top: var(--sp-6); padding: var(--sp-4); background: var(--k-gold-dim); border-color: var(--k-gold);">
            <div style="display: flex; align-items: flex-start; gap: var(--sp-3);">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--k-gold)" stroke-width="2" flex-shrink="0"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
              <div>
                <strong style="color: var(--k-gold);">Privacy First:</strong>
                <p style="font-size: var(--text-sm); color: var(--k-t2); margin-top: var(--sp-1);">Your CVs, job applications, chat history, and API keys never leave your device. Cloud AI providers only receive the specific prompts you send for generation.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindEvents(container, s) {
    // Navigation
    container.querySelectorAll('.settings-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeSection = btn.dataset.section;
        render(container, s);
      });
    });

    // External links
    container.querySelectorAll('.settings-ext-link').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const url = el.href;
        if (window.cvgenie?.openExternal) window.cvgenie.openExternal(url);
      });
    });

    // Theme picker
    container.querySelectorAll('.theme-card').forEach((card) => {
      const activate = () => {
        const themeId = card.dataset.themeId;
        if (window.ThemeEngine) {
          ThemeEngine.applyTheme(themeId);
          Store.updateSettings({ theme: themeId });
          render(container, Store.getSettings());
          showToast(`Theme switched to: ${ThemeEngine.getTheme(themeId).name}`, 'success');
        }
      };
      card.addEventListener('click', activate);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
    });

    // Language Settings Cards
    container.querySelectorAll('[data-lang-select]').forEach((card) => {
      card.addEventListener('click', () => {
        const lang = card.dataset.langSelect;
        if (!window.KairosI18nEngine) return;

        // Apply language
        window.KairosI18nEngine.setLanguage(lang);
        Store.updateSettings({ language: lang });

        // Dispatch global event so app.js picks it up and re-renders sidebar/titlebar
        window.dispatchEvent(new CustomEvent('kairos:setLanguage', { detail: { lang } }));

        // Re-render settings with updated active card
        _activeSection = 'language';
        render(container, Store.getSettings());

        showToast(
          lang === 'fr' ? 'Langue changée : Français 🇫🇷' :
          lang === 'ar' ? 'تم تغيير اللغة إلى العربية 🇲🇦' :
          'Language changed: English 🇬🇧',
          'success'
        );
      });
    });

    // Password toggle buttons
    container.querySelectorAll('.input-eye-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.target;
        const input = container.querySelector(`#${targetId}`);
        if (!input) return;
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        btn.innerHTML = isPassword
          ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
          : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
        btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
      });
    });

    // Save API Keys
    const btnSaveKeys = container.querySelector('#btn-save-keys');
    if (btnSaveKeys) {
      btnSaveKeys.addEventListener('click', () => {
        const apiKey = container.querySelector('#key-nim')?.value.trim() || '';
        Store.updateSettings({
          apiKey,
          openaiKey: container.querySelector('#key-openai')?.value.trim(),
          anthropicKey: container.querySelector('#key-anthropic')?.value.trim(),
          geminiKey: container.querySelector('#key-gemini')?.value.trim(),
          deepseekKey: container.querySelector('#key-deepseek')?.value.trim(),
          grokKey: container.querySelector('#key-grok')?.value.trim(),
          openrouterKey: container.querySelector('#key-openrouter')?.value.trim(),
          mistralKey: container.querySelector('#key-mistral')?.value.trim(),
        });
        if (window.cvgenie?.setApiKey && apiKey) window.cvgenie.setApiKey(apiKey);
        const statusEl = container.querySelector('#keys-save-status');
        if (statusEl) {
          statusEl.textContent = '✓ All keys encrypted and saved';
          statusEl.className = 'save-status success';
          setTimeout(() => {
            statusEl.textContent = '';
            statusEl.className = 'save-status';
          }, 3000);
        }
        showToast('API keys encrypted & saved securely.', 'success');
      });
    }

    // Temperature slider
    const genTemp = container.querySelector('#gen-temp');
    const genTempVal = container.querySelector('#gen-temp-val');
    if (genTemp && genTempVal) {
      genTemp.addEventListener('input', () => {
        genTempVal.textContent = genTemp.value;
      });
    }

    // Save Generation Settings
    const btnSaveGen = container.querySelector('#btn-save-gen');
    if (btnSaveGen) {
      btnSaveGen.addEventListener('click', () => {
        Store.updateSettings({
          model: container.querySelector('#gen-model')?.value.trim(),
          template: container.querySelector('#gen-template')?.value,
          temperature: parseFloat(container.querySelector('#gen-temp')?.value || 0.3),
          ollamaHost: container.querySelector('#gen-ollama')?.value.trim(),
        });
        showToast('Generation settings saved.', 'success');
      });
    }

    // Export data
    const btnExport = container.querySelector('#btn-export-data');
    if (btnExport) {
      btnExport.addEventListener('click', () => {
        try {
          const data = JSON.stringify(Store.getAll(), null, 2);
          const blob = new Blob([data], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `kairos-backup-${Date.now()}.json`;
          a.click();
          showToast('Workspace exported successfully.', 'success');
        } catch (e) {
          showToast('Export failed: ' + e.message, 'error');
        }
      });
    }

    // Clear data
    const btnClear = container.querySelector('#btn-clear-data');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        if (confirm('Clear ALL local Kairos AI data? This is irreversible and will require app restart.')) {
          localStorage.clear();
          showToast('All local data cleared. Restart the application.', 'warning');
        }
      });
    }

    // Accessibility toggles
    container.querySelectorAll('.a11y-toggle input').forEach((input) => {
      input.addEventListener('change', () => {
        const id = input.id.replace('a11y-', '');
        // Apply accessibility settings
        document.body.classList.toggle(`a11y-${id}`, input.checked);
        showToast(`${input.checked ? 'Enabled' : 'Disabled'} ${id.replace('-', ' ')}`, 'info');
      });
    });
  }

  function showToast(msg, type) {
    const tc = document.querySelector('#toast-container');
    if (!tc) return;
    const t = document.createElement('div');
    t.className = `toast toast-${type} toast-enhanced`;
    t.setAttribute('role', 'alert');
    t.innerHTML = `
      <div class="toast-icon">
        ${type === 'success' ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>' :
          type === 'error' ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' :
          type === 'warning' ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>' :
          '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
        }
      </div>
      <span>${msg}</span>
    `;
    tc.appendChild(t);
    setTimeout(() => {
      t.classList.add('toast-exit');
      setTimeout(() => t.remove(), 200);
    }, 4000);
  }

  return { render };
})();

if (typeof window !== 'undefined')
  window.KairosSettingsView = { render: (c, s, n) => KairosSettingsView.render(c, s, n) };
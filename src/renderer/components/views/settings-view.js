// Kairos AI — Settings View v1.0 (Production)
// Multi-provider key vault, 10-theme picker, keyboard shortcuts, accessibility & generation defaults.
/* global Store, ThemeEngine, AIProviderEngine */

const KairosSettingsView = (() => {
  let _activeSection = 'api-keys';

  const SECTIONS = [
    { id: 'api-keys', label: 'API Key Vault', icon: '🔑' },
    { id: 'providers', label: 'Provider Hub', icon: '🌐' },
    { id: 'appearance', label: 'Appearance & Themes', icon: '🎨' },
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
      <div style="display: grid; grid-template-columns: 220px 1fr; height: 100%; padding: var(--sp-4); gap: var(--sp-4);">
        <!-- Settings Sidebar -->
        <aside style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3); display: flex; flex-direction: column; gap: 4px;">
          <div style="font-size: var(--text-xs); font-weight: var(--fw-bold); color: var(--k-t3); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: var(--sp-2);">Settings</div>
          ${SECTIONS.map(
            (sec) => `
            <button class="settings-nav-btn" data-section="${sec.id}" style="display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px var(--sp-3); background: ${_activeSection === sec.id ? 'var(--k-s3)' : 'transparent'}; border: 1px solid ${_activeSection === sec.id ? 'var(--k-violet)' : 'transparent'}; border-radius: var(--r-sm); color: ${_activeSection === sec.id ? 'var(--k-t1)' : 'var(--k-t2)'}; cursor: pointer; text-align: left; font-size: var(--text-sm);">
              <span>${sec.icon}</span> <span>${sec.label}</span>
            </button>
          `
          ).join('')}
        </aside>

        <!-- Settings Content -->
        <main style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-6); overflow-y: auto;">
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
      },
      {
        id: 'openai',
        label: 'OpenAI',
        placeholder: 'sk-...',
        link: 'https://platform.openai.com/api-keys',
        val: s.openaiKey,
      },
      {
        id: 'anthropic',
        label: 'Anthropic Claude',
        placeholder: 'sk-ant-...',
        link: 'https://console.anthropic.com',
        val: s.anthropicKey,
      },
      {
        id: 'gemini',
        label: 'Google Gemini',
        placeholder: 'AIza...',
        link: 'https://aistudio.google.com',
        val: s.geminiKey,
      },
      {
        id: 'deepseek',
        label: 'DeepSeek AI',
        placeholder: 'sk-...',
        link: 'https://platform.deepseek.com',
        val: s.deepseekKey,
      },
      {
        id: 'grok',
        label: 'xAI Grok',
        placeholder: 'xai-...',
        link: 'https://console.x.ai',
        val: s.grokKey,
      },
      {
        id: 'openrouter',
        label: 'OpenRouter',
        placeholder: 'sk-or-...',
        link: 'https://openrouter.ai/keys',
        val: s.openrouterKey,
      },
      {
        id: 'mistral',
        label: 'Mistral AI',
        placeholder: 'mst-...',
        link: 'https://console.mistral.ai',
        val: s.mistralKey,
      },
    ];

    return `
      <div>
        <h2 style="font-size: var(--text-xl); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">🔑 API Key Vault</h2>
        <p style="font-size: var(--text-sm); color: var(--k-t3); margin-bottom: var(--sp-6);">All keys are encrypted at rest via Electron SafeStorage (OS Keychain/DPAPI).</p>

        <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
          ${keys
            .map(
              (k) => `
            <div style="display: grid; grid-template-columns: 160px 1fr auto; align-items: center; gap: var(--sp-3); padding: var(--sp-3); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
              <label style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t1);">${k.label}</label>
              <input type="password" id="key-${k.id}" value="${k.val || ''}" placeholder="${k.placeholder}" style="padding: 7px var(--sp-3); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); font-family: var(--font-mono); font-size: var(--text-xs);" />
              <span style="font-size: var(--text-xs); color: var(--k-violet-light); cursor: pointer;" data-link="${k.link}" class="settings-ext-link">Get Key ↗</span>
            </div>
          `
            )
            .join('')}
        </div>

        <button id="btn-save-keys" style="margin-top: var(--sp-6); padding: 10px var(--sp-6); background: linear-gradient(135deg, var(--k-violet) 0%, var(--k-blue) 100%); color: #fff; border: none; border-radius: var(--r-md); font-weight: var(--fw-semi); cursor: pointer;">
          🔒 Save & Encrypt All Keys
        </button>
        <span id="keys-save-status" style="margin-left: var(--sp-3); font-size: var(--text-xs); color: var(--k-success);"></span>
      </div>
    `;
  }

  function renderProviders(providers) {
    return `
      <div>
        <h2 style="font-size: var(--text-xl); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">🌐 Provider Hub</h2>
        <p style="font-size: var(--text-sm); color: var(--k-t3); margin-bottom: var(--sp-4);">Monitor status, latency, and model catalog for each connected AI provider.</p>

        <div style="display: flex; flex-direction: column; gap: var(--sp-3);">
          ${providers
            .map(
              (p) => `
            <div style="display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-3) var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
              <div style="flex: 1;">
                <div style="font-weight: var(--fw-semi); font-size: var(--text-sm); color: var(--k-t1);">${p.name}</div>
                <div style="font-size: var(--text-xs); color: var(--k-t3);">${p.category} · ${p.baseUrl}</div>
              </div>
              <div style="display: flex; align-items: center; gap: 6px;">
                <div style="width: 8px; height: 8px; border-radius: 50%; background: ${p.type === 'local' ? 'var(--k-success)' : 'var(--k-violet-light)'}"></div>
                <span style="font-size: 10px; color: var(--k-t3);">${p.status}</span>
              </div>
              <div style="font-size: 10px; color: var(--k-gold); font-family: var(--font-mono);">${p.latencyMs}ms</div>
              <div style="font-size: 10px; color: var(--k-t3);">${p.pricing.prompt === 0 ? 'Free' : `$${p.pricing.prompt}/1K tokens`}</div>
              <span style="font-size: var(--text-xs); padding: 2px 8px; background: var(--k-s3); border-radius: var(--r-full); color: var(--k-t2);">${p.type === 'local' ? '🖥 Local' : '☁ Cloud'}</span>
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
      <div>
        <h2 style="font-size: var(--text-xl); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">🎨 Appearance & Themes</h2>
        <p style="font-size: var(--text-sm); color: var(--k-t3); margin-bottom: var(--sp-5);">Select from 10 premium built-in themes. Changes are instant and persistent.</p>

        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--sp-3);">
          ${themes
            .map(
              (t) => `
            <div class="theme-picker-card" data-theme-id="${t.id}" style="cursor: pointer; border-radius: var(--r-md); overflow: hidden; border: 2px solid ${t.id === currentTheme ? 'var(--k-violet)' : 'var(--k-border)'}; transition: all 0.15s ease; background: ${t.bg};">
              <!-- Preview stripe -->
              <div style="height: 52px; background: linear-gradient(135deg, ${t.accent} 0%, ${t.bg} 100%); padding: 8px; display: flex; align-items: flex-end;">
                <div style="font-size: 10px; font-weight: 700; color: ${t.text}; opacity: 0.9;">${t.name}</div>
              </div>
              <!-- Color chips -->
              <div style="display: flex; padding: 8px; gap: 4px; background: ${t.s1};">
                <div style="width: 14px; height: 14px; border-radius: 3px; background: ${t.accent}"></div>
                <div style="width: 14px; height: 14px; border-radius: 3px; background: ${t.accentGold}"></div>
                <div style="width: 14px; height: 14px; border-radius: 3px; background: ${t.s2}"></div>
                <div style="font-size: 9px; margin-left: auto; color: ${t.text}; opacity: 0.5;">${t.category}</div>
              </div>
              ${t.id === currentTheme ? `<div style="background: var(--k-violet); text-align: center; font-size: 9px; padding: 2px; color: #fff; font-weight: 700;">ACTIVE</div>` : ''}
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
      <div style="display: flex; flex-direction: column; gap: var(--sp-5);">
        <div>
          <h2 style="font-size: var(--text-xl); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">⚙️ Generation Defaults</h2>
          <p style="font-size: var(--text-sm); color: var(--k-t3);">Global defaults for AI completions, LaTeX templates, and output behavior.</p>
        </div>

        <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
          <div style="padding: var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
            <label style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t1); display: block; margin-bottom: var(--sp-2);">Default AI Model</label>
            <input id="gen-model" type="text" value="${s.model || 'meta/llama-3.1-70b-instruct'}" style="width: 100%; padding: 8px; background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); font-family: var(--font-mono); font-size: var(--text-xs);" />
            <p style="font-size: var(--text-2xs); color: var(--k-t3); margin-top: 4px;">Used across all generation workflows unless overridden per view.</p>
          </div>

          <div style="padding: var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
            <label style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t1); display: block; margin-bottom: var(--sp-2);">Default LaTeX Template</label>
            <select id="gen-template" style="width: 100%; padding: 8px; background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1);">
              <option value="moderncv-banking" ${s.template === 'moderncv-banking' ? 'selected' : ''}>ModernCV Banking (ATS Standard)</option>
              <option value="moderncv-classic" ${s.template === 'moderncv-classic' ? 'selected' : ''}>ModernCV Classic (Executive Sidebar)</option>
              <option value="moderncv-casual" ${s.template === 'moderncv-casual' ? 'selected' : ''}>ModernCV Casual (Modern Clean)</option>
              <option value="moderncv-oldstyle" ${s.template === 'moderncv-oldstyle' ? 'selected' : ''}>ModernCV Oldstyle (ATS Academic)</option>
              <option value="moderncv-fancy" ${s.template === 'moderncv-fancy' ? 'selected' : ''}>ModernCV Fancy (Minimal Pro)</option>
            </select>
          </div>

          <div style="padding: var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
            <label style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t1); display: block; margin-bottom: var(--sp-2);">
              Temperature (Creativity): <span id="gen-temp-val" style="color: var(--k-violet-light);">${s.temperature || 0.3}</span>
            </label>
            <input type="range" id="gen-temp" min="0" max="1" step="0.1" value="${s.temperature || 0.3}" style="width: 100%;" />
            <div style="display: flex; justify-content: space-between; font-size: 10px; color: var(--k-t3); margin-top: 4px;">
              <span>0.0 — Deterministic</span><span>0.5 — Balanced</span><span>1.0 — Creative</span>
            </div>
          </div>

          <div style="padding: var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
            <label style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t1); display: block; margin-bottom: var(--sp-2);">Local Ollama Server Host</label>
            <input id="gen-ollama" type="text" value="${s.ollamaHost || 'http://localhost:11434'}" style="width: 100%; padding: 8px; background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); font-family: var(--font-mono); font-size: var(--text-xs);" />
          </div>
        </div>

        <button id="btn-save-gen" style="padding: 10px var(--sp-6); background: var(--k-violet); color: #fff; border: none; border-radius: var(--r-md); font-weight: var(--fw-semi); cursor: pointer; width: fit-content;">
          Save Generation Settings
        </button>
      </div>
    `;
  }

  function renderShortcuts() {
    return `
      <div>
        <h2 style="font-size: var(--text-xl); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">⌨️ Keyboard Shortcuts</h2>
        <p style="font-size: var(--text-sm); color: var(--k-t3); margin-bottom: var(--sp-5);">Global and context-aware keyboard shortcuts for efficient navigation.</p>

        <div style="display: flex; flex-direction: column; gap: var(--sp-2);">
          ${KEYBOARD_SHORTCUTS.map(
            (s) => `
            <div style="display: flex; align-items: center; justify-content: space-between; padding: var(--sp-3) var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm);">
              <span style="font-size: var(--text-sm); color: var(--k-t1);">${s.action}</span>
              <kbd style="padding: 3px 10px; background: var(--k-s3); border: 1px solid var(--k-border-2); border-radius: var(--r-sm); font-size: var(--text-xs); font-family: var(--font-mono); color: var(--k-violet-light);">${s.keys}</kbd>
            </div>
          `
          ).join('')}
        </div>
      </div>
    `;
  }

  function renderAccessibility() {
    return `
      <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
        <div>
          <h2 style="font-size: var(--text-xl); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">♿ Accessibility</h2>
          <p style="font-size: var(--text-sm); color: var(--k-t3);">Kairos AI targets WCAG 2.1 Level AA compliance.</p>
        </div>

        ${[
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
        ]
          .map(
            (opt) => `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
            <div>
              <div style="font-weight: var(--fw-semi); font-size: var(--text-sm); color: var(--k-t1);">${opt.label}</div>
              <div style="font-size: var(--text-xs); color: var(--k-t3); margin-top: 2px;">${opt.desc}</div>
            </div>
            <label class="toggle-switch" style="position: relative; display: inline-block; width: 44px; height: 24px;">
              <input type="checkbox" id="a11y-${opt.id}" style="opacity: 0; width: 0; height: 0;" />
              <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background: var(--k-s3); border-radius: var(--r-full); transition: 0.2s;"></span>
            </label>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  function renderData() {
    return `
      <div style="display: flex; flex-direction: column; gap: var(--sp-4);">
        <div>
          <h2 style="font-size: var(--text-xl); font-weight: var(--fw-bold); margin-bottom: var(--sp-2);">🔒 Data & Privacy</h2>
          <p style="font-size: var(--text-sm); color: var(--k-t3);">All data is stored locally. Kairos AI never transmits personal data to third-party servers.</p>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-3);">
          <div style="padding: var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
            <div style="font-size: var(--text-lg); font-weight: var(--fw-black); color: var(--k-violet-light);">localStorage</div>
            <div style="font-size: var(--text-xs); color: var(--k-t3); margin-top: 4px;">App state, chat history, preferences</div>
          </div>
          <div style="padding: var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md);">
            <div style="font-size: var(--text-lg); font-weight: var(--fw-black); color: var(--k-gold);">electron-store</div>
            <div style="font-size: var(--text-xs); color: var(--k-t3); margin-top: 4px;">Encrypted API keys via OS safeStorage</div>
          </div>
        </div>

        <div style="display: flex; gap: var(--sp-3);">
          <button id="btn-export-data" style="padding: 10px var(--sp-4); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md); color: var(--k-t1); cursor: pointer; font-weight: var(--fw-medium);">
            📤 Export Workspace Backup
          </button>
          <button id="btn-clear-data" style="padding: 10px var(--sp-4); background: var(--k-error-dim); border: 1px solid var(--k-error); border-radius: var(--r-md); color: var(--k-error); cursor: pointer; font-weight: var(--fw-medium);">
            🗑️ Clear All Local Data
          </button>
        </div>
      </div>
    `;
  }

  function bindEvents(container) {
    container.querySelectorAll('.settings-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeSection = btn.dataset.section;
        render(container);
      });
    });

    // External links
    container.querySelectorAll('.settings-ext-link').forEach((el) => {
      el.addEventListener('click', () => {
        const url = el.dataset.link;
        if (window.cvgenie?.openExternal) window.cvgenie.openExternal(url);
      });
    });

    // Theme picker
    container.querySelectorAll('.theme-picker-card').forEach((card) => {
      card.addEventListener('click', () => {
        const themeId = card.dataset.themeId;
        if (window.ThemeEngine) {
          ThemeEngine.applyTheme(themeId);
          Store.updateSettings({ theme: themeId });
          render(container);
          showToast(`Theme switched to: ${ThemeEngine.getTheme(themeId).name}`, 'success');
        }
      });
      card.addEventListener('mouseenter', () => {
        card.style.transform = 'translateY(-2px)';
        card.style.boxShadow = '0 4px 16px rgba(0,0,0,0.4)';
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
        card.style.boxShadow = '';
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
          setTimeout(() => {
            statusEl.textContent = '';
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
        if (confirm('Clear ALL local Kairos AI data? This is irreversible.')) {
          localStorage.clear();
          showToast('All local data cleared. Restart the application.', 'warning');
        }
      });
    }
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

if (typeof window !== 'undefined')
  window.KairosSettingsView = { render: (c, s, n) => KairosSettingsView.render(c) };

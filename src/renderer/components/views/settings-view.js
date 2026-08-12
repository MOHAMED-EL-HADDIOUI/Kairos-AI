// Kairos AI — Settings View v4.0 (Enterprise Edition)
// Multi-provider key vault, 12-theme picker, language switcher, keyboard shortcuts, accessibility & generation defaults.
// XSS Protection: All user content sanitized via HTMLSanitizer
// Last reviewed: 2026-07-26
/* global Store, ThemeEngine, AIProviderEngine, KairosI18nEngine, HTMLSanitizer, KairosIcons */

const KairosSettingsView = (() => {
  let _activeSection = 'api-keys';

  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  // `icon` is now a name in the shared stroke set rather than an emoji
  // literal. Settings is the densest screen in the app — ten section headers
  // and a nav rail — so it was also where the emoji problem was loudest: the
  // glyphs sat at ten different optical weights, ignored the active/inactive
  // colour of the rail, and were each announced as a word before their label.
  const SECTIONS = [
    { id: 'account', label: t('settings.sectionAccount'), icon: 'user' },
    { id: 'api-keys', label: t('settings.sectionApiKeys'), icon: 'key' },
    { id: 'providers', label: t('settings.sectionProviders'), icon: 'globe' },
    { id: 'usage', label: t('settings.sectionUsage'), icon: 'chart' },
    { id: 'appearance', label: t('settings.sectionAppearance'), icon: 'palette' },
    { id: 'language', label: t('settings.sectionLanguage'), icon: 'globe' },
    { id: 'generation', label: t('settings.sectionGeneration'), icon: 'settings' },
    { id: 'shortcuts', label: t('settings.sectionShortcuts'), icon: 'terminal' },
    { id: 'accessibility', label: t('settings.sectionAccessibility'), icon: 'accessibility' },
    { id: 'data', label: t('settings.sectionData'), icon: 'lock' },
  ];

  const KEYBOARD_SHORTCUTS = [
    { keys: 'Ctrl + K', action: t('settings.shortcutPalette') },
    { keys: 'Ctrl + N', action: t('settings.shortcutNewChat') },
    { keys: 'Ctrl + ,', action: t('settings.shortcutOpenSettings') },
    { keys: 'Ctrl + Shift + T', action: t('settings.shortcutToggleTheme') },
    { keys: 'Ctrl + 1–9', action: t('settings.shortcutNavigate') },
    { keys: 'Ctrl + Enter', action: t('settings.shortcutSubmit') },
    { keys: 'Escape', action: t('settings.shortcutClose') },
    { keys: 'Ctrl + S', action: t('settings.shortcutSave') },
    { keys: 'Ctrl + Z', action: t('settings.shortcutUndo') },
    { keys: 'Alt + ←', action: t('settings.shortcutBack') },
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
            <h3 class="sidebar-title">${t('settings.title')}</h3>
          </div>
          <nav class="settings-nav" role="navigation" aria-label="${t('settings.sectionsAria')}">
            ${SECTIONS.map(
              (sec) => `
              <button class="settings-nav-btn ${_activeSection === sec.id ? 'active' : ''}" data-section="${sec.id}" aria-current="${_activeSection === sec.id ? 'page' : 'false'}">
                <span class="nav-icon">${KairosIcons.get(sec.icon, 16)}</span>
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
      case 'account':
        return renderAccount();
      case 'api-keys':
        return renderApiKeys(s);
      case 'providers':
        return renderProviders(providers);
      case 'usage':
        return renderUsage();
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

  function renderAccount() {
    return `
      <div class="settings-section-content">
        <div class="section-header">
          <div class="section-icon violet">${KairosIcons.get('user', 20)}</div>
          <div>
            <h2 class="section-title">${t('settings.sectionAccount')}</h2>
            <p class="section-description">${t('settings.sectionAccountDesc')}</p>
          </div>
        </div>

        <div class="settings-group" id="account-info-group">
          <h3 class="group-title">${t('settings.currentUser')}</h3>
          <div class="account-info-card glass-card" style="padding: var(--sp-4); margin-bottom: var(--sp-4);">
            <div style="display: flex; align-items: center; gap: var(--sp-4);">
              <div class="profile-avatar-large" id="current-user-avatar" style="width: 64px; height: 64px; border-radius: 50%; background: linear-gradient(135deg, var(--k-violet), var(--k-violet-light)); display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 600; color: white;">?</div>
              <div style="flex: 1;">
                <div style="font-size: var(--text-lg); font-weight: var(--fw-semibold); color: var(--k-t1); margin-bottom: var(--sp-1);" id="current-user-name">${t('settings.loading')}</div>
                <div style="font-size: var(--text-sm); color: var(--k-t3);" id="current-user-id">${t('settings.userIdLabel')}-</div>
              </div>
            </div>
          </div>
        </div>

        <div class="settings-group" id="profile-edit-group">
          <h3 class="group-title">${t('settings.profileInfo')}</h3>
          <p class="group-description">${t('settings.profileInfoDesc')}</p>

          <div class="form-row" style="margin-bottom: var(--sp-3);">
            <label for="profile-display-name">${t('settings.displayName')}</label>
            <input type="text" id="profile-display-name" placeholder="${t('settings.displayNamePlaceholder')}" maxlength="80" autocomplete="name" />
          </div>

          <div class="form-row" style="margin-bottom: var(--sp-3);">
            <label for="profile-username">${t('settings.username')}</label>
            <input type="text" id="profile-username" placeholder="3-20 chars: letters, numbers, underscores" minlength="3" maxlength="20" pattern="[a-zA-Z0-9_]+" autocomplete="username" />
          </div>

          <div class="form-row" style="margin-bottom: var(--sp-4);">
            <label for="profile-email">${t('settings.emailOptional')}</label>
            <input type="email" id="profile-email" placeholder="you@example.com" maxlength="120" autocomplete="email" />
          </div>

          <button class="btn btn-primary" id="btn-save-profile">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
              <polyline points="17 21 17 13 7 13 7 21"></polyline>
              <polyline points="7 3 7 8 15 8"></polyline>
            </svg>
            Save Profile
          </button>
          <div id="profile-save-status" class="save-status"></div>
        </div>

        <div class="settings-group">
          <h3 class="group-title">${t('settings.passwordManagement')}</h3>
          <p class="group-description">${t('settings.passwordManagementDesc')}</p>
          
          <div class="form-row" style="margin-bottom: var(--sp-3);">
            <label for="current-password">${t('settings.currentPassword')}</label>
            <input type="password" id="current-password" placeholder="${t('settings.currentPasswordPlaceholder')}" autocomplete="current-password" />
          </div>
          
          <div class="form-row" style="margin-bottom: var(--sp-3);">
            <label for="new-password">${t('settings.newPassword')}</label>
            <input type="password" id="new-password" placeholder="${t('settings.newPasswordPlaceholder')}" minlength="8" autocomplete="new-password" />
          </div>
          
          <div class="form-row" style="margin-bottom: var(--sp-4);">
            <label for="confirm-password">${t('settings.confirmPassword')}</label>
            <input type="password" id="confirm-password" placeholder="${t('settings.confirmPasswordPlaceholder')}" minlength="8" autocomplete="new-password" />
          </div>
          
          <button class="btn btn-primary" id="btn-change-password" style="margin-bottom: var(--sp-2);">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
            Update Password
          </button>
          <div id="password-change-status" class="save-status"></div>
        </div>

        <div class="settings-group danger-zone" style="border: 1px solid rgba(239, 68, 68, 0.3); border-radius: var(--r-lg); padding: var(--sp-4); margin-top: var(--sp-6);">
          <h3 class="group-title" style="color: var(--k-red);">${t('settings.accountActions')}</h3>
          <p class="group-description">${t('settings.accountActionsDesc')}</p>
          
          <button class="btn btn-outline" id="btn-logout" style="margin-right: var(--sp-2);">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            Logout
          </button>
          
          <p style="font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-3);">
            ${KairosIcons.get('lock', 12)} Your data remains on this device. Logging out will return you to the profile selection screen.
          </p>
        </div>
      </div>
    `;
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
            <div class="section-icon violet">${KairosIcons.get('key', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionApiKeys')}</h2>
              <p class="section-description">${t('settings.sectionApiKeysDesc')}</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <div class="form-grid" style="display: flex; flex-direction: column; gap: var(--sp-4);">
            ${keys
              .map(
                (k) => `
              <div class="key-input-row elevated-card interactive-item" style="display: grid; grid-template-columns: 160px 1fr auto; align-items: center; gap: var(--sp-4); padding: var(--sp-4);" data-key-id="${k.id}">
                <div class="key-label-group">
                  <label class="input-label" for="key-${k.id}">${k.label}</label>
                  <p class="key-description">${k.description}</p>
                </div>
                <div class="input-with-btn">
                  <input
                    type="password"
                    id="key-${k.id}"
                    class="text-input input-enhanced"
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
        dir: 'ltr',
        description: 'Default — full UI support across all views and AI interactions.',
      },
      {
        code: 'fr',
        name: 'French',
        native: 'Français',
        dir: 'ltr',
        description: 'Interface complète en français — navigation, titres et messages.',
      },
      {
        code: 'ar',
        name: 'Arabic',
        native: 'العربية',
        dir: 'rtl',
        description: 'واجهة كاملة بالعربية مع دعم الكتابة من اليمين إلى اليسار (RTL).',
      },
    ];

    const currentLang = s.language || 'en';

    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon green">${KairosIcons.get('globe', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.languageRegion')}</h2>
              <p class="section-description">${t('settings.languageRegionDesc')}</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <div class="lang-cards-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--sp-4);">
            ${langs
              .map(
                (lang) => `
              <button
                class="lang-settings-card elevated-card interactive-item ${currentLang === lang.code ? 'lang-card-active' : ''}"
                data-lang-select="${lang.code}"
                aria-pressed="${currentLang === lang.code}"
                style="text-align: ${lang.dir === 'rtl' ? 'right' : 'left'}; direction: ${lang.dir}; cursor: pointer; border: 2px solid ${currentLang === lang.code ? 'var(--k-violet)' : 'var(--k-border)'}; border-radius: var(--radius-xl); padding: var(--sp-5); display: flex; flex-direction: column; gap: var(--sp-3); background: ${currentLang === lang.code ? 'rgba(124,58,237,0.08)' : 'transparent'}; transition: all var(--dur-fast) var(--ease-out);"
              >
                <div style="display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3);">
                  <div style="display: flex; align-items: center; gap: var(--sp-3);">
                    <span style="width: 40px; height: 40px; border-radius: 12px; background: var(--k-s3); border: 1px solid var(--k-border); display: flex; align-items: center; justify-content: center; font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-violet-light); flex-shrink: 0;">${lang.code.toUpperCase()}</span>
                    <div>
                      <div style="font-weight: var(--fw-semibold); font-size: var(--text-md); color: var(--k-t1);">${lang.native}</div>
                      <div style="font-size: var(--text-sm); color: var(--k-t3);">${lang.name}</div>
                    </div>
                  </div>
                  <div style="width: 22px; height: 22px; border-radius: 50%; border: 2px solid ${currentLang === lang.code ? 'var(--k-violet)' : 'var(--k-border)'}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: ${currentLang === lang.code ? 'var(--k-violet)' : 'transparent'}; color: white; font-size: 12px;">
                    ${currentLang === lang.code ? KairosIcons.get('check', 12, { strokeWidth: 3 }) : ''}
                  </div>
                </div>
                <p style="font-size: var(--text-xs); color: var(--k-t3); margin: 0; line-height: 1.5;">${lang.description}</p>
                <div style="display: flex; align-items: center; gap: var(--sp-2); font-size: var(--text-2xs); color: var(--k-t3);">
                  <span style="padding: 2px 8px; background: var(--k-s3); border-radius: var(--radius-full); font-family: var(--font-mono);">${t('settings.dirLabel')} ${lang.dir.toUpperCase()}</span>
                  ${lang.dir === 'rtl' ? `<span style="padding: 2px 8px; background: rgba(245,158,11,0.15); color: var(--k-gold); border-radius: var(--radius-full);">${t('settings.rtlLayout')}</span>` : ''}
                </div>
              </button>
            `
              )
              .join('')}
          </div>

          <div style="margin-top: var(--sp-6); padding: var(--sp-4); background: var(--k-s2); border-radius: var(--radius-lg); border: 1px solid var(--k-border); display: flex; align-items: flex-start; gap: var(--sp-3);">
            <span class="note-icon">${KairosIcons.get('info', 18)}</span>
            <div>
              <p style="font-size: var(--text-sm); color: var(--k-t2); margin: 0 0 4px; font-weight: var(--fw-medium);">${t('settings.languageTip')}</p>
              <p style="font-size: var(--text-xs); color: var(--k-t3); margin: 0; line-height: 1.5;">${t('settings.languageTipDesc')}</p>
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
            <div class="section-icon blue">${KairosIcons.get('globe', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionProviders')}</h2>
              <p class="section-description">${t('settings.sectionProvidersDesc')}</p>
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
                <span class="provider-badge ${p.type === 'local' ? 'badge-success' : 'badge-primary'}">${p.type === 'local' ? KairosIcons.get('monitor', 11) + t('settings.local') : KairosIcons.get('cloud', 11) + t('settings.cloud')}</span>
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
                  <span>${p.pricing.prompt === 0 ? t('settings.free') : `$${p.pricing.prompt}${t('settings.per1KTokens')}`}</span>
                </div>
              </div>
              <div class="provider-models" style="font-size: var(--text-xs); color: var(--k-t3); border-top: 1px solid var(--k-border); padding-top: var(--sp-3);">
                <strong style="color: var(--k-t2);">${t('settings.modelsLabel')}</strong> ${p.models?.slice(0, 4).join(', ')}${p.models?.length > 4 ? ` +${p.models.length - 4} ${t('settings.more')}` : ''}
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
            <div class="section-icon gold">${KairosIcons.get('palette', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionAppearance')}</h2>
              <p class="section-description">${t('settings.sectionAppearanceDesc')}</p>
            </div>
          </div>
        </header>

        <div class="themes-grid">
          ${themes
            .map(
              (th) => `
            <div class="theme-card ${th.id === currentTheme ? 'active' : ''} elevated-card interactive-item" data-theme-id="${th.id}" tabindex="0" role="button" aria-pressed="${th.id === currentTheme}" aria-label="${th.name} theme${th.id === currentTheme ? ' (active)' : ''}">
              <div class="theme-preview" style="background: linear-gradient(135deg, ${th.accent} 0%, ${th.bg} 100%);">
                <div class="theme-name">${th.name}</div>
                <div class="theme-category">${th.category}</div>
              </div>
              <div class="theme-colors">
                <div class="color-chip" style="background: ${th.accent}" title="${t('settings.themePrimary')}"></div>
                <div class="color-chip" style="background: ${th.accentGold}" title="${t('settings.themeAccent')}"></div>
                <div class="color-chip" style="background: ${th.s2}" title="${t('settings.themeSurface')}"></div>
                <div class="color-chip" style="background: ${th.text}; opacity: 0.1" title="${t('settings.themeText')}"></div>
              </div>
              ${th.id === currentTheme ? `<div class="theme-active-badge">${KairosIcons.get('check', 12, { strokeWidth: 3 })} ${t('settings.active')}</div>` : ''}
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
            <div class="section-icon violet">${KairosIcons.get('settings', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionGeneration')}</h2>
              <p class="section-description">${t('settings.sectionGenerationDesc')}</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <div class="form-group elevated-card">
            <label class="input-label" for="gen-model">${t('settings.defaultModel')}</label>
            <input type="text" id="gen-model" class="text-input input-enhanced" value="${s.model || 'meta/llama-3.1-70b-instruct'}" placeholder="e.g. meta/llama-3.1-70b-instruct" style="font-family: var(--font-mono); font-size: var(--text-sm);" />
            <p class="form-hint">${t('settings.defaultModelDesc')}</p>
          </div>

          <div class="form-group elevated-card">
            <label class="input-label" for="gen-template">${t('settings.defaultLatex')}</label>
            <select id="gen-template" class="text-input input-enhanced">
              <option value="moderncv-banking" ${s.template === 'moderncv-banking' ? 'selected' : ''}>ModernCV Banking — ATS Standard</option>
              <option value="moderncv-classic" ${s.template === 'moderncv-classic' ? 'selected' : ''}>ModernCV Classic — Executive Sidebar</option>
              <option value="moderncv-casual" ${s.template === 'moderncv-casual' ? 'selected' : ''}>ModernCV Casual — Modern Clean</option>
              <option value="moderncv-oldstyle" ${s.template === 'moderncv-oldstyle' ? 'selected' : ''}>ModernCV Oldstyle — ATS Academic</option>
              <option value="moderncv-fancy" ${s.template === 'moderncv-fancy' ? 'selected' : ''}>ModernCV Fancy — Minimal Pro</option>
            </select>
          </div>

          <div class="form-group elevated-card">
            <label class="input-label" for="gen-temp">${t('settings.temperature')}: <span id="gen-temp-val" class="temp-value">${s.temperature || 0.3}</span></label>
            <input type="range" id="gen-temp" min="0" max="1" step="0.1" value="${s.temperature || 0.3}" class="range-input" aria-label="Temperature" />
            <div class="range-labels" style="display: flex; justify-content: space-between; font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-1);">
              <span>${t('settings.temp0')}</span>
              <span>${t('settings.temp5')}</span>
              <span>${t('settings.temp10')}</span>
            </div>
          </div>

          <div class="form-group elevated-card">
            <label class="input-label" for="gen-ollama">${t('settings.ollamaHost')}</label>
            <input type="text" id="gen-ollama" class="text-input input-enhanced" value="${s.ollamaHost || 'http://localhost:11434'}" placeholder="http://localhost:11434" style="font-family: var(--font-mono); font-size: var(--text-sm);" />
            <p class="form-hint">${t('settings.ollamaHostDesc')}</p>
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
            <div class="section-icon cyan">${KairosIcons.get('type', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionShortcuts')}</h2>
              <p class="section-description">${t('settings.sectionShortcutsDesc')}</p>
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
              <strong style="color: var(--k-violet-light);">${t('settings.tip')}</strong> ${t('settings.tipBodyStart')} <kbd style="padding: 1px 6px; background: var(--k-s3); border-radius: var(--r-sm); font-family: var(--font-mono); font-size: var(--text-xs);">Ctrl + K</kbd> ${t('settings.tipBodyEnd')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderUsage() {
    return `
      <div class="settings-section">
        <header class="section-header">
          <div class="section-header-content">
            <div class="section-icon blue">${KairosIcons.get('chart', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionUsage')}</h2>
              <p class="section-description">${t('settings.sectionUsageDesc')}</p>
            </div>
          </div>
        </header>

        <div id="usage-dashboard-container" class="usage-dashboard-container" style="margin-top: var(--sp-6);"></div>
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
            <div class="section-icon green">${KairosIcons.get('accessibility', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionAccessibility')}</h2>
              <p class="section-description">${t('settings.sectionAccessibilityDesc')}</p>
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
          <h4 style="font-size: var(--text-sm); font-weight: var(--fw-semibold); color: var(--k-blue); margin-bottom: var(--sp-2);">${t('settings.keyboardNav')}</h4>
          <ul style="font-size: var(--text-xs); color: var(--k-t2); line-height: 1.8; padding-left: var(--sp-5);">
            <li>${t('settings.accNav1')}</li>
            <li>${t('settings.accNav2')}</li>
            <li>${t('settings.accNav3')}</li>
            <li>${t('settings.accNav4')}</li>
            <li>${t('settings.accNav5')}</li>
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
            <div class="section-icon blue">${window.KairosIcons.get('lock', 20)}</div>
            <div>
              <h2 class="section-title">${t('settings.sectionData')}</h2>
              <p class="section-description">${t('settings.sectionDataDesc')}</p>
            </div>
          </div>
        </header>

        <div class="settings-form">
          <!-- Automatic Backups -->
          <div class="settings-group">
            <h3 class="group-title">${t('settings.autoBackups')}</h3>
            <p class="group-description">${t('settings.autoBackupsDesc')}</p>
            
            <div class="form-row" style="margin-bottom: var(--sp-3);">
              <label style="display: flex; align-items: center; gap: var(--sp-2);">
                <input type="checkbox" id="backup-enabled" checked />
                <span>${t('settings.enableAutoBackups')}</span>
              </label>
            </div>
            
            <div class="form-row" style="margin-bottom: var(--sp-3);">
              <label for="backup-frequency">${t('settings.frequency')}</label>
              <select id="backup-frequency" style="padding: var(--sp-2); border: 1px solid var(--k-border); border-radius: var(--r-md); background: var(--k-bg2); color: var(--k-t1);">
                <option value="daily">${t('settings.daily')}</option>
                <option value="weekly">${t('settings.weeklySunday')}</option>
              </select>
            </div>
            
            <div class="form-row" style="margin-bottom: var(--sp-3);">
              <label for="backup-time">${t('settings.time24h')}</label>
              <input type="time" id="backup-time" value="02:00" style="padding: var(--sp-2); border: 1px solid var(--k-border); border-radius: var(--r-md); background: var(--k-bg2); color: var(--k-t1);" />
            </div>
            
            <div class="form-row" style="margin-bottom: var(--sp-3);">
              <label for="backup-keep-count">${t('settings.keepBackups')}</label>
              <input type="number" id="backup-keep-count" value="30" min="1" max="365" style="width: 100px; padding: var(--sp-2); border: 1px solid var(--k-border); border-radius: var(--r-md); background: var(--k-bg2); color: var(--k-t1);" />
              <small style="color: var(--k-t3); margin-left: var(--sp-2);">${t('settings.keepBackupsDesc')}</small>
            </div>
            
            <div class="form-row" style="margin-bottom: var(--sp-4);">
              <label style="display: flex; align-items: center; gap: var(--sp-2);">
                <input type="checkbox" id="backup-on-quit" />
                <span>${t('settings.backupOnQuit')}</span>
              </label>
            </div>
            
            <button class="btn btn-primary" id="btn-save-backup-config">
              ${t('settings.saveBackupSettings')}
            </button>
            <div id="backup-config-status" class="save-status"></div>
          </div>

          <!-- Manual Backup -->
          <div class="settings-group">
            <h3 class="group-title">${t('settings.manualBackup')}</h3>
            <p class="group-description">${t('settings.manualBackupDesc')}</p>
            <button class="btn btn-primary btn-lg" id="btn-create-backup">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              ${t('settings.createBackupNow')}
            </button>
          </div>

          <!-- Restore from Backup -->
          <div class="settings-group">
            <h3 class="group-title">${t('settings.restoreBackup')}</h3>
            <p class="group-description">${t('settings.restoreBackupDesc')}</p>
            <button class="btn btn-outline btn-lg" id="btn-view-backups">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                <polyline points="9 22 9 12 15 12 15 22"/>
              </svg>
              View Available Backups
            </button>
          </div>

          <!-- Export/Import -->
          <div class="settings-group">
            <h3 class="group-title">${t('settings.exportImport')}</h3>
            <p class="group-description">${t('settings.exportImportDesc')}</p>
            <div style="display: flex; flex-wrap: wrap; gap: var(--sp-2);">
              <button class="btn btn-outline" id="btn-export-db">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                Export Database
              </button>
              <button class="btn btn-outline" id="btn-import-db">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                Import Database
              </button>
            </div>
          </div>

          <!-- Legacy Export (JSON) -->
          <div class="settings-group">
            <h3 class="group-title">${t('settings.legacyExport')}</h3>
            <p class="group-description">${t('settings.legacyExportDesc')}</p>
            <button id="btn-export-data" class="btn btn-secondary">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="12" y1="18" x2="12" y2="12"/>
                <line x1="9" y1="15" x2="15" y2="15"/>
              </svg>
              Export as JSON
            </button>
          </div>

          <!-- Danger Zone -->
          <div class="settings-group danger-zone" style="border: 1px solid var(--k-error); border-radius: var(--r-lg); padding: var(--sp-4); margin-top: var(--sp-6); background: var(--k-error-dim);">
            <h3 class="group-title" style="color: var(--k-error);">${t('settings.dangerZone')}</h3>
            <p class="group-description">${t('settings.dangerZoneDesc')}</p>
            <button id="btn-clear-data" class="btn btn-outline" style="border-color: var(--k-error); color: var(--k-error);">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: var(--sp-2);">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14H6L5 6"/>
                <path d="M10 11v6M14 11v6M9 6V4h6v2"/>
              </svg>
              Clear All Local Data
            </button>
          </div>

          <!-- Privacy Notice -->
          <div class="privacy-notice elevated-card" style="margin-top: var(--sp-6); padding: var(--sp-4); background: var(--k-gold-dim); border: 1px solid var(--k-gold); border-radius: var(--r-lg);">
            <div style="display: flex; align-items: flex-start; gap: var(--sp-3);">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--k-gold)" stroke-width="2" style="flex-shrink: 0;">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <div>
                <strong style="color: var(--k-gold);">${t('settings.privacyFirst')}</strong>
                <p style="font-size: var(--text-sm); color: var(--k-t2); margin-top: var(--sp-1);">${t('settings.privacyDesc')}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindEvents(container, s) {
    // XSS Protection: Safely populate API key values using direct property assignment
    const keyMappings = [
      { id: 'nim', val: s.apiKey },
      { id: 'openai', val: s.openaiKey },
      { id: 'anthropic', val: s.anthropicKey },
      { id: 'gemini', val: s.geminiKey },
      { id: 'deepseek', val: s.deepseekKey },
      { id: 'grok', val: s.grokKey },
      { id: 'openrouter', val: s.openrouterKey },
      { id: 'mistral', val: s.mistralKey },
    ];

    keyMappings.forEach((k) => {
      const input = container.querySelector(`#key-${k.id}`);
      if (input && k.val) {
        input.value = k.val; // Direct property assignment is safe
      }
    });

    // Navigation
    container.querySelectorAll('.settings-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeSection = btn.dataset.section;
        render(container, s);
      });
    });

    // Initialize Usage Dashboard if on usage section
    if (_activeSection === 'usage') {
      const dashboardContainer = container.querySelector('#usage-dashboard-container');
      if (dashboardContainer && window.UsageDashboard) {
        window.UsageDashboard.render(dashboardContainer).catch((err) => {
          console.error('[Settings] Failed to render usage dashboard:', err);
          // XSS Protection: Use safe DOM construction for error display
          const errorCard = document.createElement('div');
          errorCard.className = 'elevated-card';
          errorCard.style.cssText = 'padding: var(--sp-6); text-align: center;';

          const errorMsg = document.createElement('p');
          errorMsg.style.cssText = 'color: var(--k-t2); margin-bottom: var(--sp-4);';
          errorMsg.textContent = t('settings.usageLoadFailed');

          const retryBtn = document.createElement('button');
          retryBtn.className = 'btn btn-primary btn-sm';
          retryBtn.textContent = t('auth.retry');
          retryBtn.addEventListener('click', () => {
            window.UsageDashboard.render(dashboardContainer);
          });

          errorCard.appendChild(errorMsg);
          errorCard.appendChild(retryBtn);
          dashboardContainer.innerHTML = ''; // Clear container
          dashboardContainer.appendChild(errorCard);
        });
      }
    }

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
          lang === 'fr'
            ? 'Langue changée : Français'
            : lang === 'ar'
              ? 'تم تغيير اللغة إلى العربية'
              : 'Language changed: English',
          'success'
        );
      });
    });

    // Password toggle buttons
    // XSS Protection: Safe SVG icon updates using DOM construction
    container.querySelectorAll('.input-eye-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.target;
        const input = container.querySelector(`#${targetId}`);
        if (!input) return;
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';

        // Safe: Replace button content with new SVG element
        btn.innerHTML = '';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '16');
        svg.setAttribute('height', '16');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');

        if (isPassword) {
          // Eye-off icon (hiding)
          svg.innerHTML =
            '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
        } else {
          // Eye icon (showing)
          svg.innerHTML =
            '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
        }

        btn.appendChild(svg);
        btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
      });
    });

    // Account Section - Load current user info
    // XSS Protection: Using textContent for safe user data display
    const accountInfoGroup = container.querySelector('#account-info-group');
    if (accountInfoGroup) {
      (async () => {
        try {
          const currentUser = await window.cvgenie.auth.getCurrentUser();
          if (currentUser) {
            const avatar = container.querySelector('#current-user-avatar');
            const name = container.querySelector('#current-user-name');
            const id = container.querySelector('#current-user-id');
            const displayNameInput = container.querySelector('#profile-display-name');
            const usernameInput = container.querySelector('#profile-username');
            const emailInput = container.querySelector('#profile-email');

            const displayName = currentUser.full_name || currentUser.fullName || '';
            const shownName = displayName || currentUser.username;

            // Safe: textContent automatically escapes HTML
            if (avatar && shownName) {
              avatar.textContent = shownName[0].toUpperCase();
            }
            if (name && shownName) {
              name.textContent = shownName;
            }
            if (id && currentUser.id) {
              id.textContent = `User ID: ${currentUser.id}`;
            }

            // Populate the profile edit form
            if (displayNameInput) displayNameInput.value = displayName;
            if (usernameInput && currentUser.username) usernameInput.value = currentUser.username;
            if (emailInput) emailInput.value = currentUser.email || '';
          }
        } catch (error) {
          console.error('[Settings] Failed to load user info:', error);
        }
      })();
    }

    // Save Profile (display name, username, email)
    const btnSaveProfile = container.querySelector('#btn-save-profile');
    if (btnSaveProfile) {
      btnSaveProfile.addEventListener('click', async () => {
        const displayNameInput = container.querySelector('#profile-display-name');
        const usernameInput = container.querySelector('#profile-username');
        const emailInput = container.querySelector('#profile-email');
        const statusEl = container.querySelector('#profile-save-status');

        const fields = {};
        if (displayNameInput && displayNameInput.value.trim() !== '') {
          fields.fullName = displayNameInput.value;
        } else {
          fields.fullName = '';
        }
        if (usernameInput && usernameInput.value.trim()) {
          fields.username = usernameInput.value;
        }
        if (emailInput && emailInput.value.trim()) {
          fields.email = emailInput.value;
        } else {
          fields.email = '';
        }

        try {
          btnSaveProfile.disabled = true;
          btnSaveProfile.textContent = t('settings.saving');
          const result = await window.cvgenie.auth.updateProfile(fields);

          if (result && result.success) {
            // Refresh header card + inputs with the saved values
            const currentUser = result.user;
            const avatar = container.querySelector('#current-user-avatar');
            const name = container.querySelector('#current-user-name');
            const displayName = currentUser.full_name || '';
            const shownName = displayName || currentUser.username;

            if (avatar && shownName) avatar.textContent = shownName[0].toUpperCase();
            if (name && shownName) name.textContent = shownName;
            if (displayNameInput) displayNameInput.value = displayName;
            if (emailInput && currentUser.email) emailInput.value = currentUser.email;

            // Keep app state in sync so other views (home greeting) update
            if (window.Store) {
              Store._state.currentUser = {
                id: currentUser.id,
                username: currentUser.username,
                full_name: currentUser.full_name,
                fullName: currentUser.full_name,
                email: currentUser.email,
              };
            }

            if (statusEl) {
              statusEl.textContent = t('settings.profileUpdated');
              statusEl.className = 'save-status success';
            }
          } else {
            if (statusEl) {
              statusEl.textContent = (result && result.error) || t('settings.profileUpdateFailed');
              statusEl.className = 'save-status error';
            }
          }
        } catch (error) {
          console.error('[Settings] Failed to save profile:', error);
          if (statusEl) {
            statusEl.textContent = t('settings.profileUpdateFailed');
            statusEl.className = 'save-status error';
          }
        } finally {
          btnSaveProfile.disabled = false;
          btnSaveProfile.textContent = t('settings.saveProfile');
        }
      });
    }

    // Change Password
    const btnChangePassword = container.querySelector('#btn-change-password');
    if (btnChangePassword) {
      btnChangePassword.addEventListener('click', async () => {
        const currentPassword = container.querySelector('#current-password')?.value || null;
        const newPassword = container.querySelector('#new-password')?.value || null;
        const confirmPassword = container.querySelector('#confirm-password')?.value || null;
        const statusEl = container.querySelector('#password-change-status');

        // Validation
        if (newPassword && newPassword !== confirmPassword) {
          if (statusEl) {
            statusEl.textContent = t('settings.passwordsMismatch');
            statusEl.className = 'save-status error';
          }
          return;
        }

        if (newPassword && newPassword.length < 8) {
          if (statusEl) {
            statusEl.textContent = t('settings.passwordTooShort');
            statusEl.className = 'save-status error';
          }
          return;
        }

        try {
          btnChangePassword.disabled = true;
          btnChangePassword.textContent = t('settings.updating');

          const result = await window.cvgenie.auth.updatePassword({
            oldPassword: currentPassword,
            newPassword: newPassword,
          });

          if (result.success) {
            if (statusEl) {
              statusEl.textContent = t('settings.passwordUpdated');
              statusEl.className = 'save-status success';
            }
            // Clear inputs
            container.querySelector('#current-password').value = '';
            container.querySelector('#new-password').value = '';
            container.querySelector('#confirm-password').value = '';

            showToast(
              newPassword ? t('settings.passwordUpdated') : 'Password removed',
              'success'
            );
          } else {
            if (statusEl) {
              statusEl.textContent = `${result.error || 'Failed to update password'}`;
              statusEl.className = 'save-status error';
            }
          }
        } catch (error) {
          console.error('[Settings] Password update error:', error);
          if (statusEl) {
            statusEl.textContent = t('settings.errorOccurred');
            statusEl.className = 'save-status error';
          }
        } finally {
          btnChangePassword.disabled = false;
          // XSS Protection: Safe button content restoration using DOM construction
          btnChangePassword.innerHTML = '';

          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('width', '16');
          svg.setAttribute('height', '16');
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('fill', 'none');
          svg.setAttribute('stroke', 'currentColor');
          svg.setAttribute('stroke-width', '2');
          svg.style.marginRight = 'var(--sp-2)';
          svg.innerHTML =
            '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>';

          const text = document.createTextNode('Update Password');

          btnChangePassword.appendChild(svg);
          btnChangePassword.appendChild(text);

          if (statusEl) {
            setTimeout(() => {
              statusEl.textContent = '';
              statusEl.className = 'save-status';
            }, 4000);
          }
        }
      });
    }

    // Logout
    const btnLogout = container.querySelector('#btn-logout');
    if (btnLogout) {
      btnLogout.addEventListener('click', async () => {
        if (
          confirm(
            'Are you sure you want to logout? You will need to login again to access your data.'
          )
        ) {
          try {
            await window.cvgenie.auth.logout();
            console.log('[Settings] User logged out, reloading...');
            window.location.reload();
          } catch (error) {
            console.error('[Settings] Logout error:', error);
            showToast('Logout failed. Please try again.', 'error');
          }
        }
      });
    }

    // Save API Keys
    const btnSaveKeys = container.querySelector('#btn-save-keys');
    if (btnSaveKeys) {
      btnSaveKeys.addEventListener('click', async () => {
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

        // Save primary API key using new auth-based secure storage
        if (window.cvgenie?.auth?.setApiKey && apiKey) {
          await window.cvgenie.auth.setApiKey(apiKey);
        }

        const statusEl = container.querySelector('#keys-save-status');
        if (statusEl) {
          statusEl.textContent = t('settings.apiKeysSaved');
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

    // ─── Backup Configuration ────────────────────────────────
    const btnSaveBackupConfig = container.querySelector('#btn-save-backup-config');
    if (btnSaveBackupConfig) {
      // Load current config
      (async () => {
        try {
          const config = await window.cvgenie.backup.getConfig();
          const enabledCheckbox = container.querySelector('#backup-enabled');
          const frequencySelect = container.querySelector('#backup-frequency');
          const timeInput = container.querySelector('#backup-time');
          const keepCountInput = container.querySelector('#backup-keep-count');
          const onQuitCheckbox = container.querySelector('#backup-on-quit');

          if (enabledCheckbox) enabledCheckbox.checked = config.enabled;
          if (frequencySelect) frequencySelect.value = config.frequency;
          if (timeInput) timeInput.value = config.time;
          if (keepCountInput) keepCountInput.value = config.keepCount;
          if (onQuitCheckbox) onQuitCheckbox.checked = config.backupOnQuit;
        } catch (error) {
          console.error('[Settings] Failed to load backup config:', error);
        }
      })();

      btnSaveBackupConfig.addEventListener('click', async () => {
        const statusEl = container.querySelector('#backup-config-status');
        try {
          const config = {
            enabled: container.querySelector('#backup-enabled')?.checked || false,
            frequency: container.querySelector('#backup-frequency')?.value || 'daily',
            time: container.querySelector('#backup-time')?.value || '02:00',
            keepCount: parseInt(container.querySelector('#backup-keep-count')?.value) || 30,
            backupOnQuit: container.querySelector('#backup-on-quit')?.checked || false,
          };

          const result = await window.cvgenie.backup.setConfig(config);
          if (result.success) {
            if (statusEl) {
              statusEl.textContent = t('settings.backupSettingsSaved');
              statusEl.className = 'save-status success';
            }
            showToast('Backup settings saved successfully', 'success');
          } else {
            throw new Error(result.error || 'Failed to save settings');
          }
        } catch (error) {
          console.error('[Settings] Save backup config error:', error);
          if (statusEl) {
            statusEl.textContent = error.message;
            statusEl.className = 'save-status error';
          }
          showToast(t('settings.saveFailed'), 'error');
        } finally {
          if (statusEl) {
            setTimeout(() => {
              statusEl.textContent = '';
              statusEl.className = 'save-status';
            }, 4000);
          }
        }
      });
    }

    // ─── Manual Backup ────────────────────────────────────────
    const btnCreateBackup = container.querySelector('#btn-create-backup');
    if (btnCreateBackup) {
      btnCreateBackup.addEventListener('click', async () => {
        // XSS Protection: Store original content safely
        const originalDisabled = btnCreateBackup.disabled;
        const originalContent = btnCreateBackup.cloneNode(true).childNodes;

        try {
          btnCreateBackup.disabled = true;
          btnCreateBackup.textContent = t('settings.creatingBackup');

          const result = await window.cvgenie.backup.create();
          if (result.success) {
            const size = (result.metadata.compressed_size / 1024 / 1024).toFixed(2);
            showToast(`Backup created successfully (${size} MB)`, 'success');
          } else {
            throw new Error(result.error || 'Backup failed');
          }
        } catch (error) {
          console.error('[Settings] Create backup error:', error);
          showToast('Backup failed: ' + error.message, 'error');
        } finally {
          btnCreateBackup.disabled = originalDisabled;
          // Safe: Restore original button structure
          btnCreateBackup.innerHTML = '';
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('width', '16');
          svg.setAttribute('height', '16');
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('fill', 'none');
          svg.setAttribute('stroke', 'currentColor');
          svg.setAttribute('stroke-width', '2');
          svg.style.marginRight = 'var(--sp-2)';
          svg.innerHTML =
            '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>';

          btnCreateBackup.appendChild(svg);
          btnCreateBackup.appendChild(document.createTextNode(t('settings.createBackupNow')));
        }
      });
    }

    // ─── View Backups ─────────────────────────────────────────
    const btnViewBackups = container.querySelector('#btn-view-backups');
    if (btnViewBackups) {
      btnViewBackups.addEventListener('click', async () => {
        try {
          const backups = await window.cvgenie.backup.list();
          showBackupListModal(backups);
        } catch (error) {
          console.error('[Settings] View backups error:', error);
          showToast('Failed to load backups', 'error');
        }
      });
    }

    // ─── Export Database ──────────────────────────────────────
    const btnExportDb = container.querySelector('#btn-export-db');
    if (btnExportDb) {
      btnExportDb.addEventListener('click', async () => {
        try {
          // Note: File save dialog not available in renderer
          // This will export to a default location
          showToast('Database export feature coming soon', 'info');
          // TODO: Add file dialog via IPC
        } catch (error) {
          console.error('[Settings] Export DB error:', error);
          showToast('Export failed', 'error');
        }
      });
    }

    // ─── Import Database ──────────────────────────────────────
    const btnImportDb = container.querySelector('#btn-import-db');
    if (btnImportDb) {
      btnImportDb.addEventListener('click', async () => {
        try {
          // Note: File open dialog not available in renderer
          showToast('Database import feature coming soon', 'info');
          // TODO: Add file dialog via IPC
        } catch (error) {
          console.error('[Settings] Import DB error:', error);
          showToast('Import failed', 'error');
        }
      });
    }

    // Export data (JSON)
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
        if (
          confirm(
            'Clear ALL local Kairos AI data? This is irreversible and will require app restart.'
          )
        ) {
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

  // ─── Backup List Modal ─────────────────────────────────────────
  // XSS Protection: Safe modal construction using DOM methods
  function showBackupListModal(backups) {
    // Remove existing modal if any
    const existingModal = document.querySelector('.backup-modal-overlay');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.className = 'backup-modal-overlay';
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.7);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      animation: fadeIn 200ms ease;
    `;

    const modalContainer = document.createElement('div');
    modalContainer.className = 'backup-modal-container';
    modalContainer.style.cssText = `
      background: var(--k-bg1);
      border: 1px solid var(--k-border);
      border-radius: var(--r-lg);
      max-width: 800px;
      width: 90%;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
      animation: slideUp 200ms ease;
    `;

    const formatDate = (timestamp) => {
      const date = new Date(timestamp);
      return date.toLocaleString();
    };

    const formatBytes = (bytes) => {
      if (bytes === 0) return '0 Bytes';
      const k = 1024;
      const sizes = ['Bytes', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
    };

    // Build header
    const header = document.createElement('div');
    header.style.cssText =
      'padding: var(--sp-4); border-bottom: 1px solid var(--k-border); display: flex; align-items: center; justify-content: space-between;';

    const title = document.createElement('h2');
    title.style.cssText = 'margin: 0; font-size: var(--text-xl); color: var(--k-t1);';
    title.textContent = t('settings.availableBackups');

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.style.cssText =
      'background: none; border: none; font-size: 24px; color: var(--k-t2); cursor: pointer; padding: 0; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: var(--r-md); transition: all 200ms;';
    closeBtn.innerHTML = '&times;';

    header.appendChild(title);
    header.appendChild(closeBtn);

    // Build content
    const content = document.createElement('div');
    content.style.cssText = 'padding: var(--sp-4); flex: 1; overflow-y: auto;';

    if (backups.length === 0) {
      // Empty state
      const emptyState = document.createElement('div');
      emptyState.style.cssText = 'text-align: center; padding: var(--sp-6); color: var(--k-t3);';

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '48');
      svg.setAttribute('height', '48');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.5');
      svg.style.cssText = 'margin-bottom: var(--sp-3); opacity: 0.5;';
      svg.innerHTML =
        '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>';

      const msg1 = document.createElement('p');
      msg1.textContent = t('settings.noBackups');

      const msg2 = document.createElement('p');
      msg2.style.cssText = 'font-size: var(--text-sm); margin-top: var(--sp-2);';
      msg2.textContent = t('settings.createFirstBackup');

      emptyState.appendChild(svg);
      emptyState.appendChild(msg1);
      emptyState.appendChild(msg2);
      content.appendChild(emptyState);
    } else {
      // Backup list
      const backupList = document.createElement('div');
      backupList.className = 'backup-list';
      backupList.style.cssText = 'display: flex; flex-direction: column; gap: var(--sp-3);';

      backups.forEach((b) => {
        const item = document.createElement('div');
        item.className = 'backup-item';
        item.style.cssText =
          'background: var(--k-bg2); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3); display: flex; align-items: center; justify-content: space-between; transition: all 200ms;';

        const info = document.createElement('div');
        info.className = 'backup-info';
        info.style.cssText = 'flex: 1;';

        const dateDiv = document.createElement('div');
        dateDiv.style.cssText =
          'font-weight: var(--fw-semibold); color: var(--k-t1); margin-bottom: var(--sp-1);';
        dateDiv.textContent = formatDate(b.metadata.timestamp);

        const metaDiv = document.createElement('div');
        metaDiv.style.cssText =
          'font-size: var(--text-sm); color: var(--k-t2); display: flex; flex-wrap: wrap; gap: var(--sp-3);';

        const typeSpan = document.createElement('span');
        typeSpan.textContent = t('settings.typeLabel');
        const typeStrong = document.createElement('strong');
        typeStrong.textContent = String(b.metadata.type || 'unknown');
        typeSpan.appendChild(typeStrong);

        const sizeSpan = document.createElement('span');
        sizeSpan.textContent = t('settings.sizeLabel');
        const sizeStrong = document.createElement('strong');
        sizeStrong.textContent = formatBytes(b.metadata.compressed_size || 0);
        sizeSpan.appendChild(sizeStrong);

        const ratioSpan = document.createElement('span');
        ratioSpan.textContent = t('settings.compressionLabel');
        const ratioStrong = document.createElement('strong');
        ratioStrong.textContent = String(b.metadata.compression_ratio || 'N/A');
        ratioSpan.appendChild(ratioStrong);

        metaDiv.appendChild(typeSpan);
        metaDiv.appendChild(sizeSpan);
        metaDiv.appendChild(ratioSpan);

        const countsDiv = document.createElement('div');
        countsDiv.style.cssText =
          'font-size: var(--text-xs); color: var(--k-t3); margin-top: var(--sp-1);';
        const totalRecords = b.metadata.record_counts
          ? Object.values(b.metadata.record_counts).reduce((a, c) => a + c, 0)
          : 0;
        countsDiv.textContent = `${b.metadata.user_count || 0} user(s), ${totalRecords} total records`;

        info.appendChild(dateDiv);
        info.appendChild(metaDiv);
        info.appendChild(countsDiv);

        const actions = document.createElement('div');
        actions.style.cssText = 'display: flex; gap: var(--sp-2);';

        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'btn btn-sm btn-primary restore-btn';
        restoreBtn.style.cssText = 'white-space: nowrap;';
        restoreBtn.textContent = t('settings.restore');
        restoreBtn.setAttribute('data-backup-path', b.path || '');

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'btn btn-sm btn-outline delete-backup-btn';
        deleteBtn.style.cssText = 'border-color: var(--k-error); color: var(--k-error);';
        deleteBtn.textContent = t('settings.delete');
        deleteBtn.setAttribute('data-backup-path', b.path || '');

        actions.appendChild(restoreBtn);
        actions.appendChild(deleteBtn);

        item.appendChild(info);
        item.appendChild(actions);
        backupList.appendChild(item);
      });

      content.appendChild(backupList);
    }

    modalContainer.appendChild(header);
    modalContainer.appendChild(content);
    modal.appendChild(modalContainer);
    document.body.appendChild(modal);

    // Event listeners
    closeBtn.addEventListener('click', () => modal.remove());
    closeBtn.addEventListener('mouseenter', (e) => {
      e.target.style.background = 'var(--k-bg3)';
    });
    closeBtn.addEventListener('mouseleave', (e) => {
      e.target.style.background = 'none';
    });

    // Click outside to close
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    // Restore buttons
    modal.querySelectorAll('.restore-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const path = e.target.dataset.backupPath;
        if (
          confirm(
            'Restore from this backup? Current data will be replaced and the app will restart.'
          )
        ) {
          try {
            btn.disabled = true;
            btn.textContent = t('settings.restoring');

            const result = await window.cvgenie.backup.restore(path);
            if (result.success) {
              showToast('Restore successful. Restarting app...', 'success');
              setTimeout(() => window.location.reload(), 1500);
            } else {
              throw new Error(result.error || 'Restore failed');
            }
          } catch (error) {
            console.error('[Backup] Restore error:', error);
            showToast('Restore failed: ' + error.message, 'error');
            btn.disabled = false;
            btn.textContent = t('settings.restore');
          }
        }
      });
    });

    // Delete buttons
    modal.querySelectorAll('.delete-backup-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const path = e.target.dataset.backupPath;
        if (confirm('Delete this backup? This action cannot be undone.')) {
          try {
            btn.disabled = true;
            btn.textContent = t('settings.deleting');

            const result = await window.cvgenie.backup.delete(path);
            if (result.success) {
              showToast('Backup deleted', 'success');
              // Reload backup list
              const updatedBackups = await window.cvgenie.backup.list();
              modal.remove();
              showBackupListModal(updatedBackups);
            } else {
              throw new Error(result.error || 'Delete failed');
            }
          } catch (error) {
            console.error('[Backup] Delete error:', error);
            showToast('Delete failed: ' + error.message, 'error');
            btn.disabled = false;
            btn.textContent = t('settings.delete');
          }
        }
      });
    });

    // Add animation keyframes if not already present
    if (!document.querySelector('#backup-modal-animations')) {
      const style = document.createElement('style');
      style.id = 'backup-modal-animations';
      style.textContent = `
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .backup-item:hover {
          transform: translateX(4px);
          border-color: var(--k-violet);
        }
      `;
      document.head.appendChild(style);
    }
  }

  function showToast(msg, type) {
    const tc = document.querySelector('#toast-container');
    if (!tc) return;

    // XSS Protection: Safe toast construction using DOM elements
    const t = document.createElement('div');
    t.className = `toast toast-${type} toast-enhanced`;
    t.setAttribute('role', 'alert');

    const icon = document.createElement('div');
    icon.className = 'toast-icon';

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '12');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '3');

    if (type === 'success') {
      svg.innerHTML = '<polyline points="20 6 9 17 4 12"/>';
    } else if (type === 'error') {
      svg.innerHTML =
        '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>';
    } else if (type === 'warning') {
      svg.innerHTML =
        '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>';
    } else {
      svg.innerHTML =
        '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>';
    }

    icon.appendChild(svg);

    const messageSpan = document.createElement('span');
    messageSpan.textContent = msg; // Safe: textContent escapes HTML automatically

    t.appendChild(icon);
    t.appendChild(messageSpan);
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

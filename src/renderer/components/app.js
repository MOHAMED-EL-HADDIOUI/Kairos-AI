// Kairos AI — Controller v2.0 (Phase 2 Platform Engine)
(function () {
  'use strict';

  // Store.load() is async, so this used to bind `state` to a *Promise* for the
  // whole session: `state.activeView`, `state.settings` and `state.chatConversations`
  // were all undefined, and every view that reads its `state` argument was handed
  // a Promise. The visible symptoms were the last-open view never being restored
  // (switchTab always fell through to 'home') and the chat thread list painting
  // empty on first render regardless of what was in the database.
  //
  // Store._state is the live object the loader fills in place, so holding it
  // directly gives views real data once init() below awaits Store.load().
  const state = Store._state;
  let currentPdfPath = null;
  let photoBase64 = null; // base64-encoded profile photo (jpeg/png)

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    btnCopyLatex: $('#btn-copy-latex'),
    btnSaveTex: $('#btn-save-tex'),
    btnCompile: $('#btn-compile'),
    btnDownloadPdf: $('#btn-download-pdf'),

    cvUploadZone: $('#cv-upload-zone'),
    cvStatus: $('#cv-status'),
    cvFilename: $('#cv-filename'),
    btnRemoveCV: $('#btn-remove-cv'),
    cvPreview: $('#cv-preview'),

    jobTitle: $('#job-title'),
    jobDescription: $('#job-description'),
    btnGenerate: $('#btn-generate'),
    genProgress: $('#gen-progress'),
    genProgressText: $('#gen-progress-text'),

    nimApiKey: $('#nim-api-key'),
    btnToggleKey: $('#btn-toggle-key'),
    nimModel: $('#nim-model'),
    btnRefreshModels: $('#btn-refresh-models'),
    modelsStatus: $('#models-status'),
    latexTemplate: $('#latex-template'),
    cvLanguage: $('#cv-language'),
    temperature: $('#temperature'),
    temperatureValue: $('#temperature-value'),
    linkNvidia: $('#link-nvidia'),

    userProfileName: $('#user-profile-name'),

    photoFileInput: $('#photo-file-input'),
    btnUploadPhoto: $('#btn-upload-photo'),
    btnRemovePhoto: $('#btn-remove-photo'),
    photoStatus: $('#photo-status'),

    latexEditor: $('#latex-editor'),
    latexStatus: $('#latex-status'),
    latexLinecol: $('#latex-linecol'),

    pdfPreviewContainer: $('#pdf-preview-container'),
    previewPlaceholder: $('#preview-placeholder'),
    previewError: $('#preview-error'),
    previewErrorTitle: $('#preview-error-title'),
    previewErrorText: $('#preview-error-text'),
    pdfIframe: $('#pdf-iframe'),

    historyList: $('#history-list'),
    historyEmpty: $('#history-empty'),

    statusMessage: $('#status-message'),
    statusTokens: $('#status-tokens'),
    statusCost: $('#status-cost'),

    onboardingBanner: $('#onboarding-banner'),
    btnDismissOnboarding: $('#btn-dismiss-onboarding'),
    toastContainer: $('#toast-container'),

    // Kairos AI new UI
    titlebarClose: $('#titlebar-close'),
    titlebarMin: $('#titlebar-min'),
    titlebarMax: $('#titlebar-max'),
    btnOpenCmd: $('#btn-open-cmd'),
    btnOpenNotif: $('#btn-open-notif'),
    btnOpenProfile: $('#btn-open-profile'),
    cmdOverlay: $('#cmd-overlay'),
    cmdInput: $('#cmd-input'),
    cmdResults: $('#cmd-results'),
    titlebarDocTitle: $('#titlebar-doc-title'),
    mainViewport: $('#kairos-main-viewport'),
    btnLangToggle: $('#btn-lang-toggle'),
    langDropdown: $('#lang-dropdown'),
    langFlag: $('#lang-flag'),
    langCode: $('#lang-code'),
  };

  // ─── i18n Helpers ────────────────────────────────────
  const LANG_META = {
    en: { code: 'EN' },
    fr: { code: 'FR' },
    ar: { code: 'AR' },
  };

  // Map view name → i18n key
  const VIEW_I18N_KEY = {
    home: 'nav.home',
    chat: 'nav.chat',
    agents: 'nav.agents',
    'career-hub': 'nav.careerHub',
    cv: 'nav.cv',
    'cover-letter': 'nav.coverLetter',
    portfolio: 'nav.portfolio',
    'doc-studio': 'nav.docStudio',
    productivity: 'nav.productivity',
    'job-tracker': 'nav.jobTracker',
    projects: 'nav.projects',
    documents: 'nav.documents',
    tasks: 'nav.tasks',
    'file-manager': 'nav.fileManager',
    team: 'nav.team',
    prompts: 'nav.prompts',
    knowledge: 'nav.knowledge',
    models: 'nav.models',
    analytics: 'nav.analytics',
    reports: 'nav.reports',
    marketplace: 'nav.marketplace',
    settings: 'nav.settings',
    help: 'nav.help',
  };

  function applyI18n() {
    if (!window.KairosI18nEngine) return;
    const t = (k) => window.KairosI18nEngine.t(k);

    // Update sidebar tooltips
    $$('.sidebar-nav-item[data-tab]').forEach((item) => {
      const key = VIEW_I18N_KEY[item.dataset.tab];
      if (!key) return;
      const tooltip = item.querySelector('.sidebar-tooltip');
      if (tooltip) tooltip.textContent = t(key);
      item.title = t(key);
    });

    // Update titlebar doc title for current view
    if (dom.titlebarDocTitle) {
      const currentKey = VIEW_I18N_KEY[state.activeView];
      dom.titlebarDocTitle.textContent = currentKey ? t(currentKey) : t('app.workspace');
    }

    // Update nav group labels
    const groupLabels = $$('.nav-group-label');
    const lang = window.KairosI18nEngine.getLanguage();
    const groupMap = {
      en: ['AI', 'Career', 'Work', 'System'],
      fr: ['IA', 'Carrière', 'Travail', 'Système'],
      ar: ['الذكاء الاصطناعي', 'المهنة', 'العمل', 'النظام'],
    };
    const labels = groupMap[lang] || groupMap.en;
    groupLabels.forEach((el, i) => {
      if (labels[i]) el.textContent = labels[i];
    });
  }

  function setLanguage(lang) {
    if (!window.KairosI18nEngine) return;
    window.KairosI18nEngine.setLanguage(lang);
    Store.updateSettings({ language: lang });

    // Update titlebar switcher UI
    const meta = LANG_META[lang] || LANG_META.en;
    if (dom.langCode) dom.langCode.textContent = meta.code;

    // Update active class on dropdown options
    $$('.lang-option').forEach((opt) => {
      opt.classList.toggle('active', opt.dataset.lang === lang);
    });

    applyI18n();

    // Re-render current view so all dynamic text updates
    switchTab(state.activeView || 'home');

    showToast(
      lang === 'fr'
        ? 'Langue changée : Français'
        : lang === 'ar'
          ? 'تم تغيير اللغة إلى العربية'
          : 'Language changed: English',
      'success'
    );
  }

  // ─── Init ─────────────────────────────────────────
  async function init() {
    // Initialize Error Boundary FIRST (before anything else can fail)
    if (window.ErrorBoundary) {
      window.ErrorBoundary.init();
      console.log('[App] Error boundary initialized');
    }

    // Check authentication first
    const currentUser = await window.cvgenie.auth.getCurrentUser();

    if (!currentUser) {
      // Not authenticated, show auth view
      console.log('[App] No authenticated user, showing login screen');
      dom.mainViewport.innerHTML = '<div id="auth-root"></div>';
      await window.AuthView.render(document.getElementById('auth-root'));
      if (window.KairosSplash) window.KairosSplash.hide();
      return;
    }

    // User is authenticated, set current user in store and proceed
    console.log('[App] User authenticated:', currentUser.username);
    Store.setCurrentUser(currentUser.id);
    if (dom.userProfileName) dom.userProfileName.textContent = currentUser.username;
    // Views need the identity, not just the id — the home dashboard was
    // hardcoded to greet "Alex" because the signed-in user was never put
    // anywhere a view could read it.
    Store._state.currentUser = currentUser;

    // Load store data for this user
    await Store.load();
    const state = Store.getState(); // Get the loaded state

    // Initialize Auto-Save Manager
    if (window.AutoSaveManager) {
      const autoSaveManager = new window.AutoSaveManager(Store);
      await autoSaveManager.init();
      window.autoSaveManager = autoSaveManager; // Make globally accessible
      console.log('[App] Auto-save manager initialized');

      // Add auto-save indicator to UI
      const indicator = document.createElement('div');
      indicator.id = 'autosave-indicator';
      indicator.className = 'autosave-indicator';
      indicator.textContent = 'Auto-saving...';
      document.body.appendChild(indicator);
    }

    setupUpdateNotifications();

    await loadSecureApiKey();
    if (window.ThemeEngine) {
      window.ThemeEngine.applyTheme(state.settings.theme || 'kairos-dark');
    }

    // Init i18n engine from stored preference
    if (window.KairosI18nEngine) {
      const savedLang = state.settings.language || 'en';
      window.KairosI18nEngine.init(savedLang);
      const meta = LANG_META[savedLang] || LANG_META.en;
      if (dom.langCode) dom.langCode.textContent = meta.code;
      $$('.lang-option').forEach((opt) => {
        opt.classList.toggle('active', opt.dataset.lang === savedLang);
      });
    }

    bindEvents();
    if (window.KairosNotificationsProfile) {
      window.KairosNotificationsProfile.renderDrawers(document.body, state);
    }
    if (!state.settings.onboardingDone && window.KairosOnboardingView) {
      // First run: onboarding takes over the viewport before any workspace
      // view. Finishing calls switchTab('home'), which restores normal UI.
      document.body.classList.add('onboarding-mode');
      window.KairosOnboardingView.render(dom.mainViewport, state, (view) => {
        document.body.classList.remove('onboarding-mode');
        switchTab(view);
        applyI18n();
        updateStatusBar();
      });
    } else {
      switchTab(state.activeView || 'home');
      applyI18n();
      updateStatusBar();
    }
    if (window.KairosSplash) window.KairosSplash.hide();
  }

  async function loadSecureApiKey() {
    try {
      // Use new auth-based API key retrieval
      if (window.cvgenie?.auth?.getApiKey) {
        const key = await window.cvgenie.auth.getApiKey();
        if (key) {
          state.settings.apiKey = key;
        }
      }
    } catch (e) {
      console.warn('Could not load secure API key:', e);
    }
  }

  // ─── Routing & View Renderer ─────────────────────────
  function switchTab(viewName) {
    state.activeView = viewName;
    Store.set('activeView', viewName);

    // Update Sidebar Navigation Active States
    $$('.sidebar-nav-item').forEach((item) => {
      const active = item.dataset.tab === viewName;
      item.classList.toggle('active', active);
    });

    // Update Titlebar Doc Title
    if (dom.titlebarDocTitle) {
      const titleMap = {
        home: 'Home Dashboard',
        chat: 'AI Chat Workspace',
        agents: 'AI Agents Roster',
        'career-hub': 'Career Hub (CRM)',
        cv: 'Resume Builder',
        'cover-letter': 'Cover Letter Studio',
        portfolio: 'Portfolio Builder',
        'doc-studio': 'Document Studio Suite',
        productivity: 'Productivity Suite',
        'job-tracker': 'Job Application Pipeline',
        projects: 'Projects',
        documents: 'Documents Repository',
        tasks: 'Tasks & Todos',
        'file-manager': 'File Explorer',
        team: 'Team Collaboration',
        prompts: 'Prompt Studio',
        knowledge: 'Knowledge Base (RAG)',
        models: 'AI Models Hub',
        analytics: 'Analytics & Insights',
        reports: 'Insights & Reports',
        marketplace: 'Extensions Marketplace',
        settings: 'Settings & Themes',
        help: 'Help & Documentation',
      };
      dom.titlebarDocTitle.textContent = titleMap[viewName] || 'Kairos AI Enterprise Workspace';
    }

    // Ensure main viewport takes full workspace width cleanly
    const appEl = $('#app');
    if (appEl) {
      appEl.classList.add('no-panel');
    }

    if (!dom.mainViewport) return;

    // Apply View Entrance Transition
    dom.mainViewport.classList.remove('kairos-view-enter');
    void dom.mainViewport.offsetWidth; // Force reflow
    dom.mainViewport.classList.add('kairos-view-enter');

    // Render Target View Module into Main Viewport
    switch (viewName) {
      case 'home':
        if (window.KairosHomeView) window.KairosHomeView.render(dom.mainViewport, state, switchTab);
        break;
      case 'chat':
        if (window.KairosChatView) window.KairosChatView.render(dom.mainViewport, state, switchTab);
        break;
      case 'agents':
        if (window.AgentsView) window.AgentsView.render(dom.mainViewport);
        break;
      case 'career-hub':
        if (window.CareerHubView) window.CareerHubView.render(dom.mainViewport);
        break;
      case 'cv':
        if (window.KairosCvBuilderView) {
          window.KairosCvBuilderView.render(dom.mainViewport, state, switchTab);
          bindCvBuilderViewEvents();
        }
        break;
      case 'cover-letter':
        if (window.CoverLetterView) window.CoverLetterView.render(dom.mainViewport);
        break;
      case 'portfolio':
        if (window.PortfolioView) window.PortfolioView.render(dom.mainViewport);
        break;
      case 'doc-studio':
        if (window.DocumentStudioView) window.DocumentStudioView.render(dom.mainViewport);
        break;
      case 'productivity':
        if (window.ProductivityView) window.ProductivityView.render(dom.mainViewport);
        break;
      case 'job-tracker':
        if (window.KairosJobTrackerView)
          window.KairosJobTrackerView.render(dom.mainViewport, state, switchTab);
        break;
      case 'projects':
        if (window.KairosProjectsView)
          window.KairosProjectsView.render(dom.mainViewport, state, switchTab);
        break;
      case 'documents':
        if (window.KairosDocumentsView)
          window.KairosDocumentsView.render(dom.mainViewport, state, switchTab);
        break;
      case 'tasks':
        if (window.TasksView) window.TasksView.render(dom.mainViewport);
        break;
      case 'file-manager':
        if (window.FileManagerView) window.FileManagerView.render(dom.mainViewport);
        break;
      case 'team':
        if (window.TeamView) window.TeamView.render(dom.mainViewport);
        break;
      case 'prompts':
        if (window.KairosPromptLibraryView)
          window.KairosPromptLibraryView.render(dom.mainViewport, state, switchTab);
        break;
      case 'knowledge':
        if (window.KairosKnowledgeView)
          window.KairosKnowledgeView.render(dom.mainViewport, state, switchTab);
        break;
      case 'models':
        if (window.KairosModelsView)
          window.KairosModelsView.render(dom.mainViewport, state, switchTab);
        break;
      case 'analytics':
        if (window.KairosAnalyticsView)
          window.KairosAnalyticsView.render(dom.mainViewport, state, switchTab);
        break;
      case 'reports':
        if (window.ReportsView) window.ReportsView.render(dom.mainViewport);
        break;
      case 'marketplace':
        if (window.KairosMarketplaceView)
          window.KairosMarketplaceView.render(dom.mainViewport, state, switchTab);
        break;
      case 'settings':
        if (window.KairosSettingsView)
          window.KairosSettingsView.render(dom.mainViewport, state, switchTab);
        break;
      case 'help':
        if (window.KairosHelpAboutView)
          window.KairosHelpAboutView.render(dom.mainViewport, state, switchTab);
        break;
      default:
        if (window.KairosHomeView) window.KairosHomeView.render(dom.mainViewport, state, switchTab);
    }
  }

  // ─── Bind CV Builder Interactive Logic ───────────────────
  function bindCvBuilderViewEvents() {
    const vp = dom.mainViewport;
    if (!vp) return;

    // CV File Upload Zone
    const uploadZone = vp.querySelector('#builder-upload-zone');
    if (uploadZone) {
      uploadZone.addEventListener('click', handleCVUpload);
      uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('drag-over');
      });
      uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
      uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('drag-over');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleCVFile(e.dataTransfer.files[0]);
        }
      });
    }

    // Buttons
    vp.querySelector('#btn-builder-generate')?.addEventListener('click', handleGenerate);
    vp.querySelector('#btn-builder-compile')?.addEventListener('click', handleCompile);
    vp.querySelector('#btn-builder-copy')?.addEventListener('click', handleCopyLatex);
    vp.querySelector('#btn-builder-save')?.addEventListener('click', handleSaveTex);
    vp.querySelector('#btn-builder-download')?.addEventListener('click', handleDownloadPdf);

    // Photo input
    const photoInput = vp.querySelector('#builder-photo-input');
    const photoBtn = vp.querySelector('#btn-builder-photo');
    const photoStatus = vp.querySelector('#builder-photo-status');

    photoBtn?.addEventListener('click', () => photoInput?.click());
    photoInput?.addEventListener('change', () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        photoBase64 = e.target.result.split(',')[1];
        if (photoStatus) photoStatus.textContent = file.name;
        showToast('Photo uploaded: ' + file.name, 'success');
      };
      reader.readAsDataURL(file);
    });
  }

  // ─── Global Event Bindings ──────────────────────────
  function bindEvents() {
    // Sidebar items
    $$('.sidebar-nav-item').forEach((item) => {
      item.addEventListener('click', () => switchTab(item.dataset.tab));
    });

    // Sidebar collapse. The rail carries 22 destinations, so labels are on by
    // default — this lets someone who has learned the icons reclaim the width.
    // Persisted to localStorage rather than the store: it is a per-machine
    // window-chrome preference, not user data worth syncing.
    const sidebarToggle = $('#btn-sidebar-collapse');
    const appRoot = $('#app');
    const applySidebarState = (collapsed) => {
      appRoot?.classList.toggle('sidebar-collapsed', collapsed);
      if (sidebarToggle) {
        sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
        const label = collapsed ? 'Expand navigation' : 'Collapse navigation';
        sidebarToggle.setAttribute('aria-label', label);
        sidebarToggle.setAttribute('title', label);
      }
    };
    try {
      applySidebarState(localStorage.getItem('kairos:sidebarCollapsed') === '1');
    } catch {
      /* localStorage unavailable — start expanded, which is the safe default. */
    }
    sidebarToggle?.addEventListener('click', () => {
      const collapsed = !appRoot?.classList.contains('sidebar-collapsed');
      applySidebarState(collapsed);
      try {
        localStorage.setItem('kairos:sidebarCollapsed', collapsed ? '1' : '0');
      } catch {
        /* Preference is cosmetic; failing to persist it must not break nav. */
      }
    });

    // Language Switcher Dropdown
    if (dom.btnLangToggle && dom.langDropdown) {
      dom.btnLangToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = dom.langDropdown.classList.toggle('open');
        dom.btnLangToggle.setAttribute('aria-expanded', String(isOpen));
      });

      dom.langDropdown.querySelectorAll('.lang-option').forEach((opt) => {
        opt.addEventListener('click', () => {
          setLanguage(opt.dataset.lang);
          dom.langDropdown.classList.remove('open');
          dom.btnLangToggle.setAttribute('aria-expanded', 'false');
        });
      });

      // Close on outside click
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#lang-switcher')) {
          dom.langDropdown.classList.remove('open');
          dom.btnLangToggle.setAttribute('aria-expanded', 'false');
        }
      });

      // Keyboard: Escape closes
      dom.langDropdown.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          dom.langDropdown.classList.remove('open');
          dom.btnLangToggle.setAttribute('aria-expanded', 'false');
          dom.btnLangToggle.focus();
        }
      });
    }

    // Listen for language changes dispatched by settings panel
    window.addEventListener('kairos:setLanguage', (e) => {
      const lang = e.detail && e.detail.lang;
      if (!lang) return;
      const meta = LANG_META[lang] || LANG_META.en;
      if (dom.langCode) dom.langCode.textContent = meta.code;
      $$('.lang-option').forEach((opt) => {
        opt.classList.toggle('active', opt.dataset.lang === lang);
      });
      applyI18n();
    });

    // Window controls
    if (dom.titlebarClose)
      dom.titlebarClose.addEventListener('click', () => window.cvgenie?.windowClose?.());
    if (dom.titlebarMin)
      dom.titlebarMin.addEventListener('click', () => window.cvgenie?.windowMinimize?.());
    if (dom.titlebarMax)
      dom.titlebarMax.addEventListener('click', () => window.cvgenie?.windowMaximize?.());

    // Command palette
    if (dom.btnOpenCmd) dom.btnOpenCmd.addEventListener('click', openCmdPalette);
    if (dom.cmdOverlay)
      dom.cmdOverlay.addEventListener('click', (e) => {
        if (e.target === dom.cmdOverlay) closeCmdPalette();
      });
    if (dom.cmdInput) dom.cmdInput.addEventListener('input', filterCmdResults);
    if (dom.cmdInput) dom.cmdInput.addEventListener('keydown', handleCmdKeydown);

    // Notifications & Profile triggers
    if (dom.btnOpenNotif) {
      dom.btnOpenNotif.addEventListener('click', () => {
        if (window.KairosNotificationsProfile)
          window.KairosNotificationsProfile.toggleNotifications();
      });
    }
    if (dom.btnOpenProfile) {
      dom.btnOpenProfile.addEventListener('click', () => {
        if (window.KairosNotificationsProfile) window.KairosNotificationsProfile.toggleProfile();
      });
    }

    // Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSaveTex();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleCompile();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        openCmdPalette();
      }
      if (e.key === 'Escape') {
        closeCmdPalette();
      }
    });
  }

  // ─── File Upload Logic ─────────────────────────────
  async function handleCVUpload() {
    try {
      if (window.cvgenie?.openCV) {
        const file = await window.cvgenie.openCV();
        if (file) await processCVFile(file);
      }
    } catch (e) {
      showToast('Error opening file dialog: ' + e.message, 'error');
    }
  }

  async function handleCVFile(file) {
    const reader = new FileReader();
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    reader.onload = async (e) => {
      const buffer = e.target.result;
      const fileData = ['.pdf', '.docx'].includes(ext)
        ? btoa(String.fromCharCode(...new Uint8Array(buffer)))
        : new TextDecoder().decode(buffer);
      await processCVFile({ path: file.path || file.name, name: file.name, ext, data: fileData });
    };
    if (['.pdf', '.docx'].includes(ext)) reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
  }

  async function processCVFile(file) {
    setStatus('Parsing CV file…');
    try {
      const cvText = await CVParser.parse(file);
      Store.set('cvFile', { path: file.path, name: file.name, ext: file.ext });
      Store.set('cvText', cvText);
      showToast(`CV loaded: ${file.name}`, 'success');
      setStatus(`CV loaded (${cvText.length.toLocaleString()} characters)`);
      if (state.activeView === 'cv') switchTab('cv');
    } catch (e) {
      showToast('Failed to parse CV: ' + e.message, 'error');
      setStatus('Failed to parse CV', 'error');
    }
  }

  // ─── Generate Resume Action ──────────────────────────
  async function handleGenerate() {
    const cvText = Store.get('cvText');
    const jobTitle = Store.get('jobTitle') || '';
    const jobDescription = Store.get('jobDescription') || '';
    const settings = Store.get('settings');

    if (!cvText) {
      showToast('Upload your CV first.', 'error');
      switchTab('cv');
      return;
    }
    if (!jobDescription) {
      showToast('Paste the target job description.', 'error');
      switchTab('cv');
      return;
    }

    showToast('Generating tailored resume with NVIDIA NIM…', 'info');
    setStatus('Generating resume with AI…');

    try {
      // Use NIMClientWrapper for rate limiting and cost control
      const result = await NIMClientWrapper.generate(cvText, jobTitle, jobDescription, {
        ...settings,
        hasPhoto: !!photoBase64,
      });

      const latex = LaTeXTemplates.fixCommonIssues(result.latex, { hasPhoto: !!photoBase64 });
      Store.set('latexCode', latex);

      // Use actual cost from wrapper if available
      const actualCost = result.costInfo?.actual || result.cost || 0.0001;
      const actualTokens = result.costInfo?.tokens || result.tokens || 140;
      Store.addUsage(actualTokens, actualCost);

      showToast('Resume generated successfully!', 'success');
      setStatus('LaTeX generation complete');
      updateStatusBar();
      switchTab('cv');
    } catch (e) {
      // Check if user cancelled the operation
      if (e.message === 'Operation cancelled by user') {
        showToast('Resume generation cancelled', 'info');
        setStatus('Generation cancelled');
        return;
      }

      // For rate limit and budget errors, the wrapper already showed a toast
      // Just update status and log
      if (e.message.includes('Rate limit') || e.message.includes('Budget')) {
        console.log('[CV Builder] Generation blocked:', e.message);
        setStatus('Generation blocked', 'error');
        return;
      }

      // Other errors
      showToast('Generation failed: ' + e.message, 'error');
      setStatus('Generation failed', 'error');
    }
  }

  // ─── Compile LaTeX to PDF ────────────────────────────
  async function handleCompile() {
    const editor = dom.mainViewport?.querySelector('#builder-latex-editor');
    let latexCode = Store.get('latexCode') || (editor ? editor.value : '');

    if (!latexCode) {
      showToast('No LaTeX source code to compile.', 'error');
      return;
    }

    // Always sanitize before compiling — fixes \linkedin/\github (deprecated moderncv v1 API),
    // duplicate fontawesome packages, and the pdfTeX font-expansion fatal error.
    latexCode = LaTeXTemplates.fixCommonIssues(latexCode, { hasPhoto: !!photoBase64 });

    // Sync sanitized code back so the user sees the corrected version
    if (editor && editor.value !== latexCode) editor.value = latexCode;
    Store.set('latexCode', latexCode);

    showToast('Compiling LaTeX to PDF…', 'info');
    setStatus('Compiling LaTeX PDF…');

    try {
      const tempDir = await window.cvgenie.getTempDir();
      await window.cvgenie.mkdir(tempDir);

      if (photoBase64) {
        const photoPath = tempDir + '\\profile_photo.jpg';
        await window.cvgenie.writeFile(photoPath, photoBase64, 'base64');
      }

      const texPath = tempDir + '\\kairos-output.tex';
      await window.cvgenie.writeFile(texPath, latexCode);
      const result = await window.cvgenie.compileLatex(texPath);

      if (result.success && result.pdfPath) {
        currentPdfPath = result.pdfPath;
        const base64 = await window.cvgenie.getPdfBase64(result.pdfPath);
        if (base64) {
          const pdfDataUrl = 'data:application/pdf;base64,' + base64;
          Store.set('pdfData', pdfDataUrl);
          showToast('PDF compiled successfully!', 'success');
          setStatus('PDF ready');

          const iframe = dom.mainViewport?.querySelector('#builder-pdf-iframe');
          const placeholder = dom.mainViewport?.querySelector('#builder-pdf-placeholder');
          if (iframe && placeholder) {
            iframe.src = pdfDataUrl;
            iframe.classList.remove('hidden');
            placeholder.classList.add('hidden');
          }
        }
      } else {
        showToast('LaTeX Compilation error: ' + (result.error || 'Check syntax'), 'error');
        setStatus('Compilation error', 'error');
      }
    } catch (e) {
      showToast('Compilation exception: ' + e.message, 'error');
      setStatus('Compilation failed', 'error');
    }
  }

  // ─── Save & Export Actions ──────────────────────────
  async function handleSaveTex() {
    const latexCode = Store.get('latexCode');
    if (!latexCode) return;
    try {
      // The save dialog and the file write both happen in main: the renderer
      // supplies content only, never a destination path.
      const path = await window.cvgenie?.saveTex?.('kairos-resume.tex', latexCode);
      if (path) {
        showToast('LaTeX saved to ' + path, 'success');
      }
    } catch (e) {
      showToast('Failed to save file: ' + e.message, 'error');
    }
  }

  async function handleDownloadPdf() {
    if (!currentPdfPath) {
      showToast('Compile your PDF first.', 'error');
      return;
    }
    try {
      // Main reads the compiled PDF and writes it to the user-chosen location.
      const dest = await window.cvgenie?.savePDF?.('kairos-resume.pdf', currentPdfPath);
      if (dest) {
        showToast('PDF downloaded to ' + dest, 'success');
      }
    } catch (e) {
      showToast('Failed to download PDF: ' + e.message, 'error');
    }
  }

  function handleCopyLatex() {
    const code = Store.get('latexCode');
    if (!code) return;
    navigator.clipboard.writeText(code).then(
      () => showToast('LaTeX copied to clipboard', 'success'),
      () => showToast('Failed to copy code', 'error')
    );
  }

  // ─── Status & Toast Helpers ──────────────────────────
  function setupUpdateNotifications() {
    if (!window.cvgenie || !window.cvgenie.updates) return;
    window.cvgenie.updates.onEvent((e) => {
      if (!e || !e.type) return;
      if (e.type === 'update-available') {
        showToast(
          'Update v' + (e.version || '') + ' available - downloading automatically',
          'info'
        );
        window.cvgenie.updates.download().catch(() => {});
      } else if (e.type === 'update-downloaded') {
        showToast(
          'Update v' + (e.version || '') + ' downloaded - restart to install',
          'success'
        );
        if (window.cvgenie.showNotification) {
          window.cvgenie
            .showNotification('Kairos AI Update', 'v' + (e.version || '') + ' ready to install')
            .catch(() => {});
        }
      } else if (e.type === 'error') {
        showToast('Update check failed', 'error');
      }
    });
    window.cvgenie.updates.check(false).catch(() => {});
  }

  function showToast(message, type) {
    if (!dom.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = 'toast' + (type ? ' toast-' + type : ' toast-info');
    toast.setAttribute('role', 'alert');

    const icon = document.createElement('div');
    icon.className = 'toast-icon';
    icon.innerHTML =
      type === 'success'
        ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>'
        : type === 'error'
          ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
          : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    toast.appendChild(icon);

    const text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(text);

    setTimeout(() => {
      toast.classList.add('toast-exit');
      setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, 200);
    }, 4000);

    dom.toastContainer.appendChild(toast);
  }

  function setStatus(message, type) {
    if (!dom.statusMessage) return;
    dom.statusMessage.textContent = message;
    if (type === 'error') {
      dom.statusMessage.style.color = 'var(--k-error)';
    } else {
      dom.statusMessage.style.color = '';
    }
  }

  function updateStatusBar() {
    if (dom.statusTokens && state.totalTokens !== undefined) {
      dom.statusTokens.textContent = `${state.totalTokens.toLocaleString()} tokens`;
    }
    if (dom.statusCost && state.totalCost !== undefined) {
      dom.statusCost.textContent = `$${state.totalCost.toFixed(4)}`;
    }
  }

  // ─── Command Palette ──────────────────────────────
  function openCmdPalette() {
    if (!dom.cmdOverlay) return;
    dom.cmdOverlay.classList.remove('hidden');
    dom.cmdInput.value = '';
    filterCmdResults();
    dom.cmdInput.focus();
  }

  function closeCmdPalette() {
    if (!dom.cmdOverlay) return;
    dom.cmdOverlay.classList.add('hidden');
  }

  function filterCmdResults() {
    if (!dom.cmdResults || !dom.cmdInput) return;
    const query = dom.cmdInput.value.toLowerCase().trim();
    const items = dom.cmdResults.querySelectorAll('.cmd-item');
    let first = true;
    items.forEach((item) => {
      const text = item.textContent.toLowerCase();
      const match = !query || text.includes(query);
      item.style.display = match ? 'flex' : 'none';
      if (match && first) {
        item.classList.add('selected');
        first = false;
      } else {
        item.classList.remove('selected');
      }
    });
  }

  function handleCmdKeydown(e) {
    if (!dom.cmdResults) return;
    const visible = Array.from(dom.cmdResults.querySelectorAll('.cmd-item')).filter(
      (i) => i.style.display !== 'none'
    );
    if (visible.length === 0) return;
    const currentIndex = visible.findIndex((i) => i.classList.contains('selected'));

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % visible.length;
      visible.forEach((i) => i.classList.remove('selected'));
      visible[nextIndex].classList.add('selected');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = (currentIndex - 1 + visible.length) % visible.length;
      visible.forEach((i) => i.classList.remove('selected'));
      visible[prevIndex].classList.add('selected');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const sel = visible[currentIndex >= 0 ? currentIndex : 0];
      if (sel) executeCmdAction(sel.dataset.action);
    }
  }

  function executeCmdAction(action) {
    closeCmdPalette();
    switchTab(action);
  }

  // ─── Start Platform ────────────────────────────────
  init();
})();

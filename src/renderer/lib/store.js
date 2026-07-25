/* global window, localStorage, crypto, module */
// Kairos AI — Store v3.0 (Phase 3 Enterprise Edition)
const STORE_KEY = 'kairos_state_v3';

const Store = {
  _state: {
    // ── CV Builder ────────────────────────────────────────────
    cvFile: null,
    cvText: '',
    jobTitle: '',
    jobDescription: '',
    latexCode: '',
    pdfData: null,

    // ── Settings ──────────────────────────────────────────────
    settings: {
      apiKey: '',
      model: 'meta/llama-3.1-70b-instruct',
      template: 'moderncv-banking',
      language: 'en',
      temperature: 0.3,
      theme: 'kairos-dark',
      accentColor: 'violet',
      autoSave: true,
      ollamaHost: 'http://localhost:11434',
      animationsEnabled: true,
      fontSize: 'medium',
      sidebarCollapsed: false,
      notificationsEnabled: true,
      keyboardShortcutsEnabled: true,
      highContrastMode: false,
      reducedMotion: false,
      compactMode: false,
    },

    // ── Onboarding ────────────────────────────────────────────
    onboardingDismissed: false,

    // ── Usage Tracking ────────────────────────────────────────
    history: [],
    totalTokens: 0,
    totalCost: 0,

    // ── Navigation ────────────────────────────────────────────
    activeView: 'home',
    activeSidebarSection: null,

    // ── Phase 2 Collections ──────────────────────────────────
    jobApplications: [],
    chatConversations: [],
    models: [],
    prompts: [],
    projects: [],
    documents: [],
    knowledgeBase: [],
    notifications: [],

    // ── Phase 3 Collections ──────────────────────────────────
    agents: [],
    agentConversations: {},
    careerContacts: [],
    careerInterviews: [],
    salaryBenchmarks: [],
    tasks: [],
    marketplace: [],
    analytics: null,
    searchHistory: [],
  },

  _saveTimer: null,

  // ─── INIT ──────────────────────────────────────────────────────────────────
  load() {
    try {
      const raw =
        localStorage.getItem(STORE_KEY) ||
        localStorage.getItem('kairos_state_v2') ||
        localStorage.getItem('cvgenie_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        this._state = { ...this._state, ...parsed };
        // Deep-merge settings
        if (parsed.settings) {
          this._state.settings = { ...this._state.settings, ...parsed.settings };
        }
      }
    } catch (e) {
      console.warn('[Store] Failed to load:', e);
    }

    // Seed initial data if collections are empty
    if (typeof window !== 'undefined' && window.KairosInitialState) {
      const seed = window.KairosInitialState;
      const seedIfEmpty = (key) => {
        if (!this._state[key] || this._state[key].length === 0) {
          this._state[key] = seed[key] || [];
        }
      };
      [
        'jobApplications',
        'chatConversations',
        'models',
        'prompts',
        'projects',
        'documents',
        'knowledgeBase',
        'notifications',
        'agents',
        'careerContacts',
        'careerInterviews',
        'salaryBenchmarks',
        'tasks',
        'marketplace',
      ].forEach(seedIfEmpty);

      if (!this._state.analytics && seed.analytics) {
        this._state.analytics = seed.analytics;
      }
      if (!this._state.activeView && seed.activeView) {
        this._state.activeView = seed.activeView;
      }
    }

    // Trigger local SQLite database migration & synchronization
    if (typeof window !== 'undefined' && window.KairosMigrationService) {
      window.KairosMigrationService.migrateLocalStorageToSQLite().catch((e) => {
        console.warn('SQLite auto-migration warning:', e);
      });
    }

    return this._state;
  },

  // ─── PERSISTENCE ──────────────────────────────────────────────────────────
  save() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      try {
        if (typeof window !== 'undefined' && window.KairosDatabase) {
          window.KairosDatabase.setMemory(STORE_KEY, this._state);
        }

        localStorage.setItem(STORE_KEY, JSON.stringify(this._state));
      } catch (e) {
        console.warn('[Store] Failed to save:', e);
      }
    }, 300);
  },

  flush() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this._state));
    } catch (e) {
      console.warn('[Store] Failed to flush:', e);
    }
  },

  reset() {
    localStorage.removeItem(STORE_KEY);
    localStorage.removeItem('kairos_state_v2');
  },

  // ─── PRIMITIVES ──────────────────────────────────────────────────────────
  get(key) {
    return this._state[key];
  },

  set(key, value) {
    this._state[key] = value;
    this.save();
  },

  updateSettings(partial) {
    this._state.settings = { ...this._state.settings, ...partial };
    this.save();
  },

  getSettings() {
    return { ...this._state.settings };
  },

  // ─── USAGE ────────────────────────────────────────────────────────────────
  addHistory(entry) {
    this._state.history.unshift({
      ...entry,
      timestamp: Date.now(),
      id: crypto?.randomUUID?.() ?? Date.now().toString(36),
    });
    if (this._state.history.length > 20) {
      this._state.history = this._state.history.slice(0, 20);
    }
    this.flush();
  },

  addUsage(tokens, cost) {
    this._state.totalTokens += tokens;
    this._state.totalCost += cost;
    this.flush();
  },

  clearCV() {
    this._state.cvFile = null;
    this._state.cvText = '';
    this.flush();
    return this._state;
  },

  // ─── JOB APPLICATIONS ────────────────────────────────────────────────────
  addJobApplication(job) {
    const newJob = {
      id: 'job-' + Date.now(),
      date: new Date().toISOString().split('T')[0],
      matchScore: 90,
      stage: 'wishlist',
      tags: [],
      ...job,
    };
    this._state.jobApplications.unshift(newJob);
    this.save();
    return newJob;
  },

  updateJobStage(id, stage) {
    const job = this._state.jobApplications.find((j) => j.id === id);
    if (job) {
      job.stage = stage;
      this.save();
    }
  },

  updateJob(id, partial) {
    const idx = this._state.jobApplications.findIndex((j) => j.id === id);
    if (idx !== -1) {
      this._state.jobApplications[idx] = { ...this._state.jobApplications[idx], ...partial };
      this.save();
    }
  },

  deleteJobApplication(id) {
    this._state.jobApplications = this._state.jobApplications.filter((j) => j.id !== id);
    this.save();
  },

  // ─── CHAT CONVERSATIONS ───────────────────────────────────────────────────
  addChatConversation(title = 'New Conversation') {
    const chat = {
      id: 'chat-' + Date.now(),
      title,
      updatedAt: 'Just now',
      pinned: false,
      messages: [{ role: 'assistant', content: 'Hello! How can I help you today?' }],
    };
    this._state.chatConversations.unshift(chat);
    this.save();
    return chat;
  },

  addChatMessage(chatId, message) {
    const chat = this._state.chatConversations.find((c) => c.id === chatId);
    if (chat) {
      chat.messages.push(message);
      chat.updatedAt = 'Just now';
      this.save();
    }
  },

  deleteChatConversation(id) {
    this._state.chatConversations = this._state.chatConversations.filter((c) => c.id !== id);
    this.save();
  },

  // ─── PROMPTS ──────────────────────────────────────────────────────────────
  addPrompt(prompt) {
    const newP = { id: 'p-' + Date.now(), tags: ['Custom'], ...prompt };
    this._state.prompts.unshift(newP);
    this.save();
    return newP;
  },

  deletePrompt(id) {
    this._state.prompts = this._state.prompts.filter((p) => p.id !== id);
    this.save();
  },

  // ─── AGENTS ──────────────────────────────────────────────────────────────
  getAgent(id) {
    return this._state.agents.find((a) => a.id === id) || null;
  },

  updateAgent(id, partial) {
    const idx = this._state.agents.findIndex((a) => a.id === id);
    if (idx !== -1) {
      this._state.agents[idx] = { ...this._state.agents[idx], ...partial };
      this.save();
    }
  },

  addAgentMessage(agentId, message) {
    const agent = this._state.agents.find((a) => a.id === agentId);
    if (agent) {
      agent.history = agent.history || [];
      agent.history.push(message);
      this.save();
    }
  },

  clearAgentHistory(agentId) {
    const agent = this._state.agents.find((a) => a.id === agentId);
    if (agent) {
      agent.history = [];
      this.save();
    }
  },

  // ─── CAREER CONTACTS ──────────────────────────────────────────────────────
  addCareerContact(contact) {
    const c = { id: 'cc-' + Date.now(), ...contact };
    this._state.careerContacts.unshift(c);
    this.save();
    return c;
  },

  updateCareerContact(id, partial) {
    const idx = this._state.careerContacts.findIndex((c) => c.id === id);
    if (idx !== -1) {
      this._state.careerContacts[idx] = { ...this._state.careerContacts[idx], ...partial };
      this.save();
    }
  },

  deleteCareerContact(id) {
    this._state.careerContacts = this._state.careerContacts.filter((c) => c.id !== id);
    this.save();
  },

  // ─── CAREER INTERVIEWS ────────────────────────────────────────────────────
  addInterview(interview) {
    const i = { id: 'int-' + Date.now(), status: 'Upcoming', ...interview };
    this._state.careerInterviews.unshift(i);
    this.save();
    return i;
  },

  updateInterview(id, partial) {
    const idx = this._state.careerInterviews.findIndex((i) => i.id === id);
    if (idx !== -1) {
      this._state.careerInterviews[idx] = { ...this._state.careerInterviews[idx], ...partial };
      this.save();
    }
  },

  deleteInterview(id) {
    this._state.careerInterviews = this._state.careerInterviews.filter((i) => i.id !== id);
    this.save();
  },

  // ─── SALARY BENCHMARKS ────────────────────────────────────────────────────
  addSalaryBenchmark(benchmark) {
    const b = { id: 'sal-' + Date.now(), year: new Date().getFullYear(), ...benchmark };
    this._state.salaryBenchmarks.push(b);
    this.save();
    return b;
  },

  // ─── TASKS ───────────────────────────────────────────────────────────────
  addTask(task) {
    const t = { id: 'task-' + Date.now(), done: false, priority: 'Medium', ...task };
    this._state.tasks.unshift(t);
    this.save();
    return t;
  },

  toggleTask(id) {
    const task = this._state.tasks.find((t) => t.id === id);
    if (task) {
      task.done = !task.done;
      this.save();
    }
  },

  deleteTask(id) {
    this._state.tasks = this._state.tasks.filter((t) => t.id !== id);
    this.save();
  },

  // ─── NOTIFICATIONS ────────────────────────────────────────────────────────
  addNotification(notif) {
    const n = {
      id: 'n-' + Date.now(),
      time: 'Just now',
      unread: true,
      type: 'info',
      ...notif,
    };
    this._state.notifications.unshift(n);
    if (this._state.notifications.length > 50) {
      this._state.notifications = this._state.notifications.slice(0, 50);
    }
    this.save();
    return n;
  },

  markNotificationsRead() {
    this._state.notifications.forEach((n) => {
      n.unread = false;
    });
    this.save();
  },

  clearNotifications() {
    this._state.notifications = [];
    this.save();
  },

  getUnreadNotifCount() {
    return this._state.notifications.filter((n) => n.unread).length;
  },

  // ─── SEARCH INDEX ─────────────────────────────────────────────────────────
  buildSearchIndex() {
    const results = [];
    const s = this._state;
    const push = (type, icon, title, subtitle, action) =>
      results.push({ type, icon, title, subtitle, action });

    (s.chatConversations || []).forEach((c) =>
      push('Chat', '💬', c.title, 'Chat Workspace', { view: 'chat', id: c.id })
    );
    (s.agents || [])
      .filter((a) => a.pinned)
      .forEach((a) => push('Agent', a.avatar, a.name, a.category, { view: 'agents', id: a.id }));
    (s.jobApplications || []).forEach((j) =>
      push('Job', '🏢', `${j.role} — ${j.company}`, `Stage: ${j.stage}`, {
        view: 'job-tracker',
        id: j.id,
      })
    );
    (s.documents || []).forEach((d) =>
      push('Document', '📄', d.title, d.type, { view: 'documents', id: d.id })
    );
    (s.prompts || []).forEach((p) =>
      push('Prompt', '⚡', p.title, p.category, { view: 'prompt-library', id: p.id })
    );
    (s.careerContacts || []).forEach((c) =>
      push('Contact', '👤', c.name, `${c.title} @ ${c.company}`, {
        view: 'career-hub',
        tab: 'contacts',
        id: c.id,
      })
    );
    (s.tasks || [])
      .filter((t) => !t.done)
      .forEach((t) =>
        push('Task', '✅', t.title, `Due: ${t.due || 'No date'}`, { view: 'tasks', id: t.id })
      );

    return results;
  },

  addSearchHistory(query) {
    if (!query.trim()) return;
    this._state.searchHistory = [
      query,
      ...(this._state.searchHistory || []).filter((q) => q !== query),
    ].slice(0, 10);
    this.save();
  },

  // ─── BACKUP / EXPORT ──────────────────────────────────────────────────────
  getAll() {
    return { ...this._state };
  },
};

if (typeof module !== 'undefined') {
  module.exports = Store;
}

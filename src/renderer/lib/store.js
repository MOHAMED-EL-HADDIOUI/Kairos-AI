/* global window, crypto */
// Kairos AI — Store v3.1 (SQLite Edition)
// Hybrid store: in-memory cache + SQLite persistence via IPC
// Maintains backward compatible API

let CURRENT_USER_ID = 1; // Will be set from authenticated session

const Store = {
  _state: {
    // ── Transient State (not persisted) ──────────────────────
    cvFile: null,
    cvText: '',
    jobTitle: '',
    jobDescription: '',
    latexCode: '',
    pdfData: null,
    activeView: 'home',
    activeSidebarSection: null,
    onboardingDismissed: false,
    currentUser: null, // set by app.js init() from the authenticated session

    // ── Collections (loaded from SQLite) ──────────────────────
    jobApplications: [],
    chatConversations: [],
    models: [],
    prompts: [],
    projects: [],
    documents: [],
    knowledgeBase: [],
    notifications: [],
    agents: [],
    careerContacts: [],
    careerInterviews: [],
    salaryBenchmarks: [],
    tasks: [],
    marketplace: [],

    // ── Settings (loaded from user_settings table) ───────────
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

    // ── Usage Tracking ────────────────────────────────────────
    history: [],
    totalTokens: 0,
    totalCost: 0,
    analytics: null,
    searchHistory: [],
  },

  _initialized: false,
  _loadPromise: null,

  // ─── AUTHENTICATION ───────────────────────────────────────────────────────
  setCurrentUser(userId) {
    CURRENT_USER_ID = userId;
    console.log(`[Store] Current user set to: ${userId}`);
  },

  getCurrentUserId() {
    return CURRENT_USER_ID;
  },

  // ─── STATE ACCESS ─────────────────────────────────────────────────────────
  getState() {
    return this._state;
  },

  // ─── INITIALIZATION ───────────────────────────────────────────────────────
  async load() {
    if (this._loadPromise) return this._loadPromise;

    this._loadPromise = this._loadFromDatabase();
    await this._loadPromise;
    return this._state;
  },

  async _loadFromDatabase() {
    if (this._initialized) return;

    try {
      console.log('[Store] Loading from SQLite database...');

      // Check if IPC is available
      if (!window.cvgenie || !window.cvgenie.dbQuery) {
        console.warn('[Store] Database IPC not available, using in-memory state');
        this._loadFromLocalStorage(); // Fallback during migration
        this._initialized = true;
        return;
      }

      // Load user settings
      const settingsResult = await window.cvgenie.dbQuery(
        'SELECT * FROM user_settings WHERE user_id = ?',
        [CURRENT_USER_ID]
      );

      if (settingsResult.success && settingsResult.rows.length > 0) {
        const dbSettings = settingsResult.rows[0];
        this._state.settings = {
          ...this._state.settings,
          model: dbSettings.model || this._state.settings.model,
          template: dbSettings.template || this._state.settings.template,
          language: dbSettings.language || this._state.settings.language,
          temperature: dbSettings.temperature ?? this._state.settings.temperature,
          theme: dbSettings.theme || this._state.settings.theme,

          accentColor: dbSettings.accent_color || this._state.settings.accentColor,
          autoSave: dbSettings.auto_save === 1,
          ollamaHost: dbSettings.ollama_host || this._state.settings.ollamaHost,
          animationsEnabled: dbSettings.animations_enabled === 1,
          notificationsEnabled: dbSettings.notifications_enabled === 1,
        };
      }

      // Load token/cost usage totals persisted in api_usage
      try {
        const usageResult = await window.cvgenie.dbQuery(
          'SELECT COALESCE(SUM(tokens_total), 0) as tokens, COALESCE(SUM(cost), 0) as cost FROM api_usage WHERE user_id = ?',
          [CURRENT_USER_ID]
        );
        if (usageResult.success && usageResult.rows.length > 0) {
          this._state.totalTokens = usageResult.rows[0].tokens || 0;
          this._state.totalCost = usageResult.rows[0].cost || 0;
        }
      } catch (usageError) {
        console.error('[Store] Failed to load usage totals:', usageError);
      }

      // Load job applications
      const jobsResult = await window.cvgenie.dbQuery(
        'SELECT * FROM job_applications WHERE user_id = ? ORDER BY created_at DESC',
        [CURRENT_USER_ID]
      );
      if (jobsResult.success) {
        this._state.jobApplications = jobsResult.rows.map((row) => ({
          id: row.id,
          role: row.role,
          company: row.company,
          stage: row.stage,
          salary: row.salary,
          location: row.location,
          matchScore: row.match_score,
          tags: row.tags ? JSON.parse(row.tags) : [],
          notes: row.notes,
          date: new Date(row.created_at * 1000).toISOString().split('T')[0],
        }));
      }

      // Load chat conversations with messages (optimized - single JOIN query instead of N+1)
      const chatsResult = await window.cvgenie.dbQuery(
        `SELECT
          c.id as conv_id,
          c.title,
          c.pinned,
          c.updated_at,
          m.id as msg_id,
          m.role,
          m.content,
          m.tokens,
          m.created_at as msg_created_at
        FROM chat_conversations c
        LEFT JOIN chat_messages m ON c.id = m.conversation_id
        WHERE c.user_id = ? AND c.deleted_at IS NULL AND (m.deleted_at IS NULL OR m.id IS NULL)
        ORDER BY c.updated_at DESC, m.created_at ASC`,
        [CURRENT_USER_ID]
      );

      if (chatsResult.success) {
        // Group messages by conversation
        const conversationsMap = new Map();

        for (const row of chatsResult.rows) {
          if (!conversationsMap.has(row.conv_id)) {
            conversationsMap.set(row.conv_id, {
              id: row.conv_id,
              title: row.title,
              pinned: row.pinned === 1,
              updatedAt: 'Recently',
              messages: [],
            });
          }

          // Add message if it exists (LEFT JOIN may have null messages for empty conversations)
          if (row.msg_id) {
            conversationsMap.get(row.conv_id).messages.push({
              role: row.role,
              content: row.content,
              tokens: row.tokens,
            });
          }
        }

        this._state.chatConversations = Array.from(conversationsMap.values());
      }

      // Load prompts
      const promptsResult = await window.cvgenie.dbQuery(
        'SELECT * FROM prompts WHERE user_id = ? ORDER BY created_at DESC',
        [CURRENT_USER_ID]
      );
      if (promptsResult.success) {
        this._state.prompts = promptsResult.rows.map((row) => ({
          id: row.id,
          title: row.title,
          category: row.category,
          template: row.template,
          description: row.description,
          tags: row.tags ? JSON.parse(row.tags) : [],
        }));
      }

      // Load projects
      const projectsResult = await window.cvgenie.dbQuery(
        'SELECT * FROM projects WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC',
        [CURRENT_USER_ID]
      );
      if (projectsResult.success) {
        this._state.projects = projectsResult.rows.map((row) => ({
          id: row.id,
          title: row.name,
          category: 'Workspace',
          status: row.status,
          progress: 0,
          itemsCount: 0,
          members: [],
          updatedAt: new Date(row.updated_at * 1000).toLocaleDateString(),
        }));
      }

      // Load agents
      const agentsResult = await window.cvgenie.dbQuery(
        'SELECT * FROM agents WHERE user_id = ? ORDER BY created_at DESC',
        [CURRENT_USER_ID]
      );
      if (agentsResult.success) {
        this._state.agents = agentsResult.rows.map((row) => ({
          id: row.id,
          name: row.name,
          category: row.category,
          avatar: row.avatar,
          description: row.description,
          systemPrompt: row.system_prompt,
          pinned: row.pinned === 1,
          history: row.history ? JSON.parse(row.history) : [],
        }));
      }

      // Load tasks
      const tasksResult = await window.cvgenie.dbQuery(
        'SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC',
        [CURRENT_USER_ID]
      );
      if (tasksResult.success) {
        this._state.tasks = tasksResult.rows.map((row) => ({
          id: row.id,
          title: row.title,
          description: row.description,
          priority: row.priority,
          due: row.due_date,
          done: row.done === 1,
        }));
      }

      // NOTE: No demo/seed data is injected. State is loaded exclusively from
      // the SQLite database — empty collections render honest empty states.

      console.log('[Store] Loaded from database successfully');
      this._initialized = true;
    } catch (error) {
      console.error('[Store] Failed to load from database:', error);
      this._loadFromLocalStorage(); // Fallback
      this._initialized = true;
    }
  },

  _loadFromLocalStorage() {
    // Fallback to localStorage during migration or if DB unavailable
    try {
      const STORE_KEY = 'kairos_state_v3';
      const raw =
        localStorage.getItem(STORE_KEY) ||
        localStorage.getItem('kairos_state_v2') ||
        localStorage.getItem('cvgenie_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        // Mutate in place rather than rebinding. Every other path in this file
        // assigns to properties of `this._state`, and app.js holds a direct
        // reference to that object — swapping it here would leave the running
        // UI pointed at the pre-load copy for the rest of the session.
        // Sanitize: only merge known top-level state keys to prevent mass assignment
        const ALLOWED_STATE_KEYS = [
          'chatConversations', 'jobApplications', 'prompts', 'agents',
          'documents', 'tasks', 'careerContacts', 'careerInterviews',
          'settings', 'notifications', 'projects', 'knowledgeBase',
          'models', 'marketplace', 'budget', 'usage'
        ];
        for (const key of ALLOWED_STATE_KEYS) {
          if (Object.prototype.hasOwnProperty.call(parsed, key)) {
            this._state[key] = parsed[key];
          }
        }
        if (parsed.settings) {
          this._state.settings = { ...this._state.settings, ...parsed.settings };
        }
      }
    } catch (e) {
      console.warn('[Store] Failed to load from localStorage:', e);
    }
  },

  // ─── PERSISTENCE (now async) ──────────────────────────────────────────────
  save() {
    // Debounced save - kept for compatibility but does nothing in new version
    // All mutations now save immediately via IPC
  },

  flush() {
    // Immediate save - no-op in new version
  },

  reset() {
    // Clear old localStorage
    localStorage.removeItem('kairos_state_v3');
    localStorage.removeItem('kairos_state_v2');
  },

  // ─── PRIMITIVES ───────────────────────────────────────────────────────────
  get(key) {
    return this._state[key];
  },

  set(key, value) {
    this._state[key] = value;
    // Transient state not persisted to DB
  },

  async updateSettings(partial) {
    this._state.settings = { ...this._state.settings, ...partial };

    // Persist to database
    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `UPDATE user_settings SET 
            model = ?, template = ?, language = ?, temperature = ?, 
            theme = ?, accent_color = ?, auto_save = ?, ollama_host = ?, 
            animations_enabled = ?, notifications_enabled = ?
           WHERE user_id = ?`,
          [
            this._state.settings.model,
            this._state.settings.template,
            this._state.settings.language,
            this._state.settings.temperature,
            this._state.settings.theme,
            this._state.settings.accentColor,
            this._state.settings.autoSave ? 1 : 0,
            this._state.settings.ollamaHost,
            this._state.settings.animationsEnabled ? 1 : 0,
            this._state.settings.notificationsEnabled ? 1 : 0,
            CURRENT_USER_ID,
          ]
        );
      } catch (error) {
        console.error('[Store] Failed to update settings:', error);
      }
    }
  },

  getSettings() {
    return { ...this._state.settings };
  },

  // ─── USAGE ────────────────────────────────────────────────────────────────
  async addHistory(entry) {
    this._state.history.unshift({
      ...entry,
      timestamp: Date.now(),
      id: crypto?.randomUUID?.() ?? Date.now().toString(36),
    });
    if (this._state.history.length > 20) {
      this._state.history = this._state.history.slice(0, 20);
    }
    // Could persist to api_usage table if needed
  },

  async addUsage(tokens, cost) {
    this._state.totalTokens += tokens;
    this._state.totalCost += cost;

    // Persist to api_usage table
    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `INSERT INTO api_usage 
           (user_id, provider, model, operation, tokens_total, cost)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [CURRENT_USER_ID, 'nvidia', this._state.settings.model, 'generate', tokens, cost]
        );
      } catch (error) {
        console.error('[Store] Failed to log usage:', error);
      }
    }
  },

  clearCV() {
    this._state.cvFile = null;
    this._state.cvText = '';
    return this._state;
  },

  // ─── JOB APPLICATIONS ─────────────────────────────────────────────────────
  async addJobApplication(job) {
    const newJob = {
      id: 'job-' + Date.now(),
      date: new Date().toISOString().split('T')[0],
      matchScore: 90,
      stage: 'wishlist',
      tags: [],
      ...job,
    };

    // Add to local state
    this._state.jobApplications.unshift(newJob);

    // Persist to database
    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `INSERT INTO job_applications 
           (id, user_id, role, company, stage, salary, location, match_score, tags, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newJob.id,
            CURRENT_USER_ID,
            newJob.role || '',
            newJob.company || '',
            newJob.stage,
            newJob.salary || null,
            newJob.location || null,
            newJob.matchScore || null,
            JSON.stringify(newJob.tags || []),
            newJob.notes || null,
          ]
        );
      } catch (error) {
        console.error('[Store] Failed to add job application:', error);
      }
    }

    return newJob;
  },

  async updateJobStage(id, stage) {
    const job = this._state.jobApplications.find((j) => j.id === id);
    if (job) {
      job.stage = stage;

      if (window.cvgenie && window.cvgenie.dbRun) {
        try {
          await window.cvgenie.dbRun(
            'UPDATE job_applications SET stage = ?, updated_at = ? WHERE id = ?',
            [stage, Math.floor(Date.now() / 1000), id]
          );
        } catch (error) {
          console.error('[Store] Failed to update job stage:', error);
        }
      }
    }
  },

  async updateJob(id, partial) {
    const idx = this._state.jobApplications.findIndex((j) => j.id === id);
    if (idx !== -1) {
      this._state.jobApplications[idx] = { ...this._state.jobApplications[idx], ...partial };

      if (window.cvgenie && window.cvgenie.dbRun) {
        const job = this._state.jobApplications[idx];
        try {
          await window.cvgenie.dbRun(
            `UPDATE job_applications SET 
              role = ?, company = ?, stage = ?, salary = ?, location = ?, 
              match_score = ?, tags = ?, notes = ?, updated_at = ?
             WHERE id = ?`,
            [
              job.role,
              job.company,
              job.stage,
              job.salary,
              job.location,
              job.matchScore,
              JSON.stringify(job.tags || []),
              job.notes,
              Math.floor(Date.now() / 1000),
              id,
            ]
          );
        } catch (error) {
          console.error('[Store] Failed to update job:', error);
        }
      }
    }
  },

  async deleteJobApplication(id) {
    this._state.jobApplications = this._state.jobApplications.filter((j) => j.id !== id);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('DELETE FROM job_applications WHERE id = ?', [id]);
      } catch (error) {
        console.error('[Store] Failed to delete job:', error);
      }
    }
  },

  // ─── PROJECTS ─────────────────────────────────────────────────────────────
  async addProject(project) {
    const newProject = {
      id: 'proj-' + Date.now(),
      title: project.name || 'Untitled Project',
      category: 'Workspace',
      status: 'Active',
      progress: 0,
      itemsCount: 0,
      members: [],
      updatedAt: new Date().toLocaleDateString(),
    };

    this._state.projects = this._state.projects || [];
    this._state.projects.unshift(newProject);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          'INSERT INTO projects (id, user_id, name, status) VALUES (?, ?, ?, ?)',
          [newProject.id, CURRENT_USER_ID, newProject.title, newProject.status]
        );
      } catch (error) {
        console.error('[Store] Failed to add project:', error);
      }
    }

    return newProject;
  },

  // ─── CHAT CONVERSATIONS ───────────────────────────────────────────────────
  async addChatConversation(title = 'New Conversation') {
    const chat = {
      id: 'chat-' + Date.now(),
      title,
      updatedAt: 'Just now',
      pinned: false,
      messages: [{ role: 'assistant', content: 'Hello! How can I help you today?' }],
    };

    this._state.chatConversations.unshift(chat);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          'INSERT INTO chat_conversations (id, user_id, title, pinned) VALUES (?, ?, ?, ?)',
          [chat.id, CURRENT_USER_ID, title, 0]
        );

        // Add initial message
        await window.cvgenie.dbRun(
          'INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)',
          [chat.id, 'assistant', 'Hello! How can I help you today?']
        );
      } catch (error) {
        console.error('[Store] Failed to add chat:', error);
      }
    }

    return chat;
  },

  async addChatMessage(chatId, message) {
    const chat = this._state.chatConversations.find((c) => c.id === chatId);
    if (chat) {
      chat.messages.push(message);
      chat.updatedAt = 'Just now';

      if (window.cvgenie && window.cvgenie.dbRun) {
        try {
          await window.cvgenie.dbRun(
            'INSERT INTO chat_messages (conversation_id, role, content, tokens) VALUES (?, ?, ?, ?)',
            [chatId, message.role, message.content, message.tokens || null]
          );
          await window.cvgenie.dbRun('UPDATE chat_conversations SET updated_at = ? WHERE id = ?', [
            Math.floor(Date.now() / 1000),
            chatId,
          ]);
        } catch (error) {
          console.error('[Store] Failed to add message:', error);
        }
      }
    }
  },

  async deleteChatConversation(id) {
    this._state.chatConversations = this._state.chatConversations.filter((c) => c.id !== id);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        // CASCADE will delete associated messages
        await window.cvgenie.dbRun('DELETE FROM chat_conversations WHERE id = ?', [id]);
      } catch (error) {
        console.error('[Store] Failed to delete chat:', error);
      }
    }
  },

  async clearChatMessages(chatId) {
    const chat = this._state.chatConversations.find((c) => c.id === chatId);
    if (chat) {
      chat.messages = [];
    }

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('DELETE FROM chat_messages WHERE conversation_id = ?', [chatId]);
        await window.cvgenie.dbRun('UPDATE chat_conversations SET updated_at = ? WHERE id = ?', [
          Math.floor(Date.now() / 1000),
          chatId,
        ]);
      } catch (error) {
        console.error('[Store] Failed to clear chat messages:', error);
      }
    }
  },

  // ─── PROMPTS ──────────────────────────────────────────────────────────────
  async addPrompt(prompt) {
    const newP = { id: 'p-' + Date.now(), tags: ['Custom'], ...prompt };
    this._state.prompts.unshift(newP);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `INSERT INTO prompts (id, user_id, title, category, template, description, tags)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            newP.id,
            CURRENT_USER_ID,
            newP.title,
            newP.category,
            newP.template,
            newP.description || null,
            JSON.stringify(newP.tags),
          ]
        );
      } catch (error) {
        console.error('[Store] Failed to add prompt:', error);
      }
    }

    return newP;
  },

  async deletePrompt(id) {
    this._state.prompts = this._state.prompts.filter((p) => p.id !== id);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('DELETE FROM prompts WHERE id = ?', [id]);
      } catch (error) {
        console.error('[Store] Failed to delete prompt:', error);
      }
    }
  },

  // ─── AGENTS ───────────────────────────────────────────────────────────────
  getAgent(id) {
    return this._state.agents.find((a) => a.id === id) || null;
  },

  async updateAgent(id, partial) {
    const idx = this._state.agents.findIndex((a) => a.id === id);
    if (idx !== -1) {
      this._state.agents[idx] = { ...this._state.agents[idx], ...partial };

      if (window.cvgenie && window.cvgenie.dbRun) {
        const agent = this._state.agents[idx];
        try {
          await window.cvgenie.dbRun(
            `UPDATE agents SET name = ?, category = ?, description = ?, 
             system_prompt = ?, pinned = ?, history = ? WHERE id = ?`,
            [
              agent.name,
              agent.category,
              agent.description,
              agent.systemPrompt,
              agent.pinned ? 1 : 0,
              JSON.stringify(agent.history || []),
              id,
            ]
          );
        } catch (error) {
          console.error('[Store] Failed to update agent:', error);
        }
      }
    }
  },

  async addAgentMessage(agentId, message) {
    const agent = this._state.agents.find((a) => a.id === agentId);
    if (agent) {
      agent.history = agent.history || [];
      agent.history.push(message);

      if (window.cvgenie && window.cvgenie.dbRun) {
        try {
          await window.cvgenie.dbRun('UPDATE agents SET history = ? WHERE id = ?', [
            JSON.stringify(agent.history),
            agentId,
          ]);
        } catch (error) {
          console.error('[Store] Failed to add agent message:', error);
        }
      }
    }
  },

  async clearAgentHistory(agentId) {
    const agent = this._state.agents.find((a) => a.id === agentId);
    if (agent) {
      agent.history = [];

      if (window.cvgenie && window.cvgenie.dbRun) {
        try {
          await window.cvgenie.dbRun('UPDATE agents SET history = ? WHERE id = ?', ['[]', agentId]);
        } catch (error) {
          console.error('[Store] Failed to clear agent history:', error);
        }
      }
    }
  },

  // ─── CAREER CONTACTS ──────────────────────────────────────────────────────
  async addCareerContact(contact) {
    const c = { id: 'cc-' + Date.now(), ...contact };
    this._state.careerContacts.unshift(c);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `INSERT INTO career_contacts 
           (id, user_id, name, title, company, email, phone, linkedin, notes, tags)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            c.id,
            CURRENT_USER_ID,
            c.name,
            c.title || null,
            c.company || null,
            c.email || null,
            c.phone || null,
            c.linkedin || null,
            c.notes || null,
            JSON.stringify(c.tags || []),
          ]
        );
      } catch (error) {
        console.error('[Store] Failed to add contact:', error);
      }
    }

    return c;
  },

  async updateCareerContact(id, partial) {
    const idx = this._state.careerContacts.findIndex((c) => c.id === id);
    if (idx !== -1) {
      this._state.careerContacts[idx] = { ...this._state.careerContacts[idx], ...partial };

      if (window.cvgenie && window.cvgenie.dbRun) {
        const contact = this._state.careerContacts[idx];
        try {
          await window.cvgenie.dbRun(
            `UPDATE career_contacts SET name = ?, title = ?, company = ?, 
             email = ?, phone = ?, linkedin = ?, notes = ?, tags = ? WHERE id = ?`,
            [
              contact.name,
              contact.title,
              contact.company,
              contact.email,
              contact.phone,
              contact.linkedin,
              contact.notes,
              JSON.stringify(contact.tags || []),
              id,
            ]
          );
        } catch (error) {
          console.error('[Store] Failed to update contact:', error);
        }
      }
    }
  },

  async deleteCareerContact(id) {
    this._state.careerContacts = this._state.careerContacts.filter((c) => c.id !== id);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('DELETE FROM career_contacts WHERE id = ?', [id]);
      } catch (error) {
        console.error('[Store] Failed to delete contact:', error);
      }
    }
  },

  // ─── CAREER INTERVIEWS ────────────────────────────────────────────────────
  async addInterview(interview) {
    const i = { id: 'int-' + Date.now(), status: 'Upcoming', ...interview };
    this._state.careerInterviews.unshift(i);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `INSERT INTO career_interviews 
           (id, user_id, job_application_id, type, date, time, interviewer, notes, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            i.id,
            CURRENT_USER_ID,
            i.job_application_id || null,
            i.type,
            i.date,
            i.time || null,
            i.interviewer || null,
            i.notes || null,
            i.status,
          ]
        );
      } catch (error) {
        console.error('[Store] Failed to add interview:', error);
      }
    }

    return i;
  },

  async updateInterview(id, partial) {
    const idx = this._state.careerInterviews.findIndex((i) => i.id === id);
    if (idx !== -1) {
      this._state.careerInterviews[idx] = { ...this._state.careerInterviews[idx], ...partial };

      if (window.cvgenie && window.cvgenie.dbRun) {
        const interview = this._state.careerInterviews[idx];
        try {
          await window.cvgenie.dbRun(
            `UPDATE career_interviews SET type = ?, date = ?, time = ?, 
             interviewer = ?, notes = ?, status = ? WHERE id = ?`,
            [
              interview.type,
              interview.date,
              interview.time,
              interview.interviewer,
              interview.notes,
              interview.status,
              id,
            ]
          );
        } catch (error) {
          console.error('[Store] Failed to update interview:', error);
        }
      }
    }
  },

  async deleteInterview(id) {
    this._state.careerInterviews = this._state.careerInterviews.filter((i) => i.id !== id);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('DELETE FROM career_interviews WHERE id = ?', [id]);
      } catch (error) {
        console.error('[Store] Failed to delete interview:', error);
      }
    }
  },

  // ─── SALARY BENCHMARKS ────────────────────────────────────────────────────
  async addSalaryBenchmark(benchmark) {
    const b = { id: 'sal-' + Date.now(), year: new Date().getFullYear(), ...benchmark };
    this._state.salaryBenchmarks.push(b);
    return b;
  },

  // ─── TASKS ────────────────────────────────────────────────────────────────
  async addTask(task) {
    const t = { id: 'task-' + Date.now(), done: false, priority: 'Medium', ...task };
    this._state.tasks.unshift(t);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `INSERT INTO tasks (id, user_id, title, description, priority, due_date, done)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            t.id,
            CURRENT_USER_ID,
            t.title,
            t.description || null,
            t.priority,
            t.due || null,
            t.done ? 1 : 0,
          ]
        );
      } catch (error) {
        console.error('[Store] Failed to add task:', error);
      }
    }

    return t;
  },

  async toggleTask(id) {
    const task = this._state.tasks.find((t) => t.id === id);
    if (task) {
      task.done = !task.done;

      if (window.cvgenie && window.cvgenie.dbRun) {
        try {
          await window.cvgenie.dbRun('UPDATE tasks SET done = ? WHERE id = ?', [
            task.done ? 1 : 0,
            id,
          ]);
        } catch (error) {
          console.error('[Store] Failed to toggle task:', error);
        }
      }
    }
  },

  async deleteTask(id) {
    this._state.tasks = this._state.tasks.filter((t) => t.id !== id);

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('DELETE FROM tasks WHERE id = ?', [id]);
      } catch (error) {
        console.error('[Store] Failed to delete task:', error);
      }
    }
  },

  // ─── NOTIFICATIONS ────────────────────────────────────────────────────────
  async addNotification(notif) {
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

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun(
          `INSERT INTO notifications (id, user_id, title, message, type, unread)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [n.id, CURRENT_USER_ID, n.title, n.message || null, n.type, 1]
        );
      } catch (error) {
        console.error('[Store] Failed to add notification:', error);
      }
    }

    return n;
  },

  async markNotificationsRead() {
    this._state.notifications.forEach((n) => {
      n.unread = false;
    });

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('UPDATE notifications SET unread = 0 WHERE user_id = ?', [
          CURRENT_USER_ID,
        ]);
      } catch (error) {
        console.error('[Store] Failed to mark notifications read:', error);
      }
    }
  },

  async clearNotifications() {
    this._state.notifications = [];

    if (window.cvgenie && window.cvgenie.dbRun) {
      try {
        await window.cvgenie.dbRun('DELETE FROM notifications WHERE user_id = ?', [
          CURRENT_USER_ID,
        ]);
      } catch (error) {
        console.error('[Store] Failed to clear notifications:', error);
      }
    }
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
  },

  // ─── BACKUP / EXPORT ──────────────────────────────────────────────────────
  getAll() {
    return { ...this._state };
  },
};

// `const Store` above is a script-scoped lexical binding, not a property of the
// global object. Other <script> tags can reference the bare `Store` identifier,
// which is why the views work — but `window.Store` stayed undefined, and a
// surprising amount of code reaches for it that way:
//
//   nim-client-wrapper.js   `window.Store?.getCurrentUserId() || 1`
//   usage-dashboard.js      same
//   prompt-guard-client.js  `if (!context.userId && window.Store)`
//   keyboard-navigation.js  `if (jobId && newStage && window.Store)`
//
// Every one of those silently took its fallback path: spend and rate limits
// were booked against user 1 no matter who was signed in, `addUsage` never ran
// so usage totals never moved, and keyboard drag-and-drop did nothing. The
// optional chaining meant none of it threw, so it never surfaced as an error.
// Publishing the same object under both names keeps existing callers working.
if (typeof window !== 'undefined') {
  window.Store = Store;
}

// Export for use in other modules
if (typeof module !== 'undefined') {
  module.exports = Store;
}

// Kairos AI v4.0 — English Translation Dictionary
const KairosI18nEN = {
  app: {
    title: 'Kairos AI',
    workspace: 'Kairos AI Enterprise Workspace',
    searchPlaceholder: 'Global Search (Ctrl+K)',
  },
  nav: {
    home: 'Home',
    chat: 'AI Chat Workspace',
    agents: 'AI Agents Roster',
    prompts: 'Prompt Studio',
    models: 'Model Hub',
    knowledge: 'Knowledge Base (RAG)',
    cv: 'Resume Builder',
    coverLetter: 'Cover Letter Studio',
    portfolio: 'Portfolio Builder',
    documents: 'Documents Library',
    docStudio: 'Document Studio Suite',
    jobTracker: 'Job Application Pipeline',
    careerHub: 'Career Hub (CRM)',
    projects: 'Projects',
    tasks: 'Tasks & Todos',
    fileManager: 'File Explorer',
    team: 'Team Collaboration',
    productivity: 'Productivity Suite',
    analytics: 'Analytics & Insights',
    reports: 'Insights & Reports',
    marketplace: 'Extension Marketplace',
    settings: 'Settings & Themes',
    help: 'Help & Documentation',
  },
  home: {
    welcome: 'Welcome back',
    subtitle: 'Your AI career assistant is active.',
    tailorResume: 'Tailor Resume',
    openChat: 'Open AI Chat',
    jobPipeline: 'Job Pipeline',
    resumesTailored: 'Resumes Tailored',
    atsAvg: 'Avg ATS Match Rate',
    appsTracked: 'Applications Tracked',
    offersReceived: 'Offers Received',
    continueWorking: 'Continue Working',
    recentActivity: 'Recent Activity',
  },
  chat: {
    newChat: 'New Chat Thread',
    searchConversations: 'Search conversations…',
    activeModel: 'Active Model',
    typePlaceholder: 'Ask Kairos AI anything about resumes, job descriptions, interview prep…',
    send: 'Send',
  },
  jobTracker: {
    title: 'Job Application Pipeline',
    subtitle:
      'Track applications, match scores, interview stages, and compensation across target tech companies.',
    addApplication: 'Add Application',
    board: 'Board',
    table: 'Table',
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    selectLanguage: 'Select Application Language',
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosI18nEN;
} else if (typeof window !== 'undefined') {
  window.KairosI18nEN = KairosI18nEN;
}

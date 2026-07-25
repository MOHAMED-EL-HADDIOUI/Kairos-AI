// Kairos AI v4.0 — French Translation Dictionary
const KairosI18nFR = {
  app: {
    title: 'Kairos AI',
    workspace: 'Espace de Travail Kairos AI Enterprise',
    searchPlaceholder: 'Recherche Globale (Ctrl+K)',
  },
  nav: {
    home: 'Accueil',
    chat: 'Espace AI Chat',
    agents: 'Roster d\'Agents IA',
    prompts: 'Studio de Prompts',
    models: 'Hub de Modèles',
    knowledge: 'Base de Connaissances (RAG)',
    cv: 'Générateur de CV',
    coverLetter: 'Studio Lettres de Motivation',
    portfolio: 'Créateur de Portfolio',
    documents: 'Bibliothèque de Documents',
    docStudio: 'Suite Document Studio',
    jobTracker: 'Pipeline de Candidatures',
    careerHub: 'Hub Carrière (CRM)',
    projects: 'Projets',
    tasks: 'Tâches & Tâches à Faire',
    fileManager: 'Explorateur de Fichiers',
    team: 'Collaboration d\'Équipe',
    productivity: 'Suite de Productivité',
    analytics: 'Analyses & Insights',
    reports: 'Rapports & Synthèses',
    marketplace: 'Marketplace d\'Extensions',
    settings: 'Paramètres & Thèmes',
    help: 'Aide & Documentation',
  },
  home: {
    welcome: 'Bon retour',
    subtitle: 'Votre assistant carrière IA est actif.',
    tailorResume: 'Adapter le CV',
    openChat: 'Ouvrir le Chat IA',
    jobPipeline: 'Pipeline d\'Emplois',
    resumesTailored: 'CVs Adaptés',
    atsAvg: 'Taux ATS Moyen',
    appsTracked: 'Candidatures Suivies',
    offersReceived: 'Offres Reçues',
    continueWorking: 'Poursuivre le Travail',
    recentActivity: 'Activité Récente',
  },
  chat: {
    newChat: 'Nouvelle Discussion',
    searchConversations: 'Rechercher conversations…',
    activeModel: 'Modèle Actif',
    typePlaceholder: 'Posez n\'importe quelle question sur vos CVs, offres d\'emploi ou prépa d\'entretien…',
    send: 'Envoyer',
  },
  jobTracker: {
    title: 'Pipeline de Candidatures',
    subtitle: 'Suivez vos candidatures, scores de correspondance, entretiens et offres.',
    addApplication: 'Ajouter Candidature',
    board: 'Tableau',
    table: 'Liste',
  },
  settings: {
    title: 'Paramètres',
    language: 'Langue',
    selectLanguage: 'Sélectionner la Langue de l\'Application',
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosI18nFR;
} else if (typeof window !== 'undefined') {
  window.KairosI18nFR = KairosI18nFR;
}

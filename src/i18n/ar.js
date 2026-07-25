// Kairos AI v4.0 — Arabic Translation Dictionary (RTL)
const KairosI18nAR = {
  app: {
    title: 'كايروس ذكاء اصطناعي',
    workspace: 'منصة كايروس للذكاء الاصطناعي للمؤسسات',
    searchPlaceholder: 'البحث الشامل (Ctrl+K)',
  },
  nav: {
    home: 'الرئيسية',
    chat: 'مساحة المحادثة الذكية',
    agents: 'قائمة وكلاء الذكاء الاصطناعي',
    prompts: 'استوديو الأوامر',
    models: 'مركز النماذج',
    knowledge: 'قاعدة المعرفة (RAG)',
    cv: 'منشئ السيرة الذاتية',
    coverLetter: 'استوديو خطابات التغطية',
    portfolio: 'بناء معرض الأعمال',
    documents: 'مكتبة المستندات',
    docStudio: 'جناح استوديو المستندات',
    jobTracker: 'مسار طلبات التوظيف',
    careerHub: 'مركز الوظائف (CRM)',
    projects: 'المشاريع',
    tasks: 'المهام والإنجازات',
    fileManager: 'مستكشف الملفات',
    team: 'التعاون الجماعي',
    productivity: 'مجموعة الإنتاجية',
    analytics: 'التحليلات والرؤى',
    reports: 'التقارير والرؤى',
    marketplace: 'سوق الإضافات',
    settings: 'الإعدادات والسمات',
    help: 'المساعدة والتوثيق',
  },
  home: {
    welcome: 'مرحباً بعودتك',
    subtitle: 'مساعدك المهني بالذكاء الاصطناعي نشط حالياً.',
    tailorResume: 'تخصيص السيرة الذاتية',
    openChat: 'فتح المحادثة الذكية',
    jobPipeline: 'مسار الوظائف',
    resumesTailored: 'سير ذاتية مخصصة',
    atsAvg: 'متوسط درجة ATS',
    appsTracked: 'طلبات متابعة',
    offersReceived: 'عروض مستلمة',
    continueWorking: 'متابعة العمل',
    recentActivity: 'النشاط الأخير',
  },
  chat: {
    newChat: 'محادثة جديدة',
    searchConversations: 'البحث في المحادثات…',
    activeModel: 'النموذج النشط',
    typePlaceholder: 'اسأل كايروس عن السير الذاتية، التوصيف الوظيفي، أو التحضير للمقابلات…',
    send: 'إرسال',
  },
  jobTracker: {
    title: 'مسار طلبات التوظيف',
    subtitle: 'تتبع طلباتك، درجات التوافق، مراحل المقابلات والعروض المتاحة.',
    addApplication: 'إضافة طلب وظيفي',
    board: 'اللوحة',
    table: 'الجدول',
  },
  settings: {
    title: 'الإعدادات',
    language: 'اللغة',
    selectLanguage: 'اختر لغة التطبيق',
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosI18nAR;
} else if (typeof window !== 'undefined') {
  window.KairosI18nAR = KairosI18nAR;
}

// Kairos AI v4.0 — Multi-Language & i18n Engine (EN / FR / AR + RTL Support)
/* global window, module, KairosI18nEN, KairosI18nFR, KairosI18nAR */

const KairosI18nEngine = (() => {
  let _currentLang = 'en';

  const DICTIONARIES = {
    en: typeof KairosI18nEN !== 'undefined' ? KairosI18nEN : {},
    fr: typeof KairosI18nFR !== 'undefined' ? KairosI18nFR : {},
    ar: typeof KairosI18nAR !== 'undefined' ? KairosI18nAR : {},
  };

  return {
    init(lang = 'en') {
      this.setLanguage(lang);
    },

    setLanguage(lang) {
      if (!DICTIONARIES[lang]) {
        console.warn(`[i18n] Language '${lang}' not found, falling back to 'en'`);
        lang = 'en';
      }

      _currentLang = lang;

      if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.setAttribute('lang', lang);

        // Apply RTL for Arabic
        if (lang === 'ar') {
          root.setAttribute('dir', 'rtl');
        } else {
          root.setAttribute('dir', 'ltr');
        }
      }

      // Persist in Store if available
      if (typeof window !== 'undefined' && window.Store && window.Store.updateSettings) {
        window.Store.updateSettings({ language: lang });
      }

      // Dispatch custom language change event
      if (typeof window !== 'undefined' && window.dispatchEvent) {
        window.dispatchEvent(new CustomEvent('kairos:languageChange', { detail: { lang } }));
      }

      return _currentLang;
    },

    getLanguage() {
      return _currentLang;
    },

    t(keyPath, fallback = '') {
      const keys = keyPath.split('.');
      const dict = DICTIONARIES[_currentLang] || DICTIONARIES.en;
      let val = dict;

      for (const k of keys) {
        if (val && typeof val === 'object' && k in val) {
          val = val[k];
        } else {
          // Fallback to English dictionary
          let fallbackDict = DICTIONARIES.en;
          for (const fk of keys) {
            if (fallbackDict && typeof fallbackDict === 'object' && fk in fallbackDict) {
              fallbackDict = fallbackDict[fk];
            } else {
              return fallback || keyPath;
            }
          }
          return fallbackDict || fallback || keyPath;
        }
      }

      return typeof val === 'string' ? val : fallback || keyPath;
    },
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosI18nEngine;
} else if (typeof window !== 'undefined') {
  window.KairosI18nEngine = KairosI18nEngine;
}

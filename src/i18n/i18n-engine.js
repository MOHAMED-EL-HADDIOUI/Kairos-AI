// Kairos AI v4.0 — Multi-Language & i18n Engine (EN / FR / AR + RTL Support)
/* global window, module, KairosI18nEN, KairosI18nFR, KairosI18nAR */

const KairosI18nEngine = (() => {
  let _currentLang = 'en';

  // Use Object.create(null) to prevent prototype pollution
  const DICTIONARIES = Object.create(null);
  DICTIONARIES.en = typeof KairosI18nEN !== 'undefined' ? KairosI18nEN : Object.create(null);
  DICTIONARIES.fr = typeof KairosI18nFR !== 'undefined' ? KairosI18nFR : Object.create(null);
  DICTIONARIES.ar = typeof KairosI18nAR !== 'undefined' ? KairosI18nAR : Object.create(null);

  /**
   * Read an own property of an object, or return undefined.
   *
   * Guard against prototype pollution: the key can never resolve to an
   * inherited property (__proto__, constructor, hasOwnProperty, ...) because
   * it is only honored when it is an own property of the object itself.
   *
   * @param {unknown} obj - Object to read from (dictionaries are Object.create(null)).
   * @param {string} key - Own property key to look up.
   * @returns {unknown} The own-property value, or undefined when absent.
   */
  function getOwnProperty(obj, key) {
    if (obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key)) {
      return obj[key];
    }
    return undefined;
  }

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

      // Own-property traversal only (see getOwnProperty): translation keys can
      // never resolve to inherited/prototype properties, and the dictionaries
      // themselves are Object.create(null), so prototype pollution is not
      // possible.
      for (let i = 0; i < keys.length; i++) {
        const next = getOwnProperty(val, keys[i]);
        if (next === undefined) {
          // Fallback to the English dictionary for the whole path
          let fallbackDict = DICTIONARIES.en;
          for (let j = 0; j < keys.length; j++) {
            const fb = getOwnProperty(fallbackDict, keys[j]);
            if (fb === undefined) {
              return fallback || keyPath;
            }
            fallbackDict = fb;
          }
          return fallbackDict || fallback || keyPath;
        }
        val = next;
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

// Kairos AI — First-Run Onboarding View
//
// Shown once, after the first sign-in, before any workspace view. Three short
// steps: language, theme, then launch. Nothing is invented — language and
// theme are persisted through the same settings path the rest of the app
// uses, and finishing writes `onboardingDone` into user_settings.settings_json
// so this screen never appears again for that user.
window.KairosOnboardingView = {
  render(container, state, onNavigate) {
    const escapeHtml = (str) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

    const LANGUAGES = [
      { id: 'en', label: 'English', code: 'EN' },
      { id: 'fr', label: 'Français', code: 'FR' },
      { id: 'ar', label: 'العربية', code: 'AR' },
    ];

    const themes = (window.ThemeEngine && window.ThemeEngine.getThemes()) || [];
    const initialLang = (state.settings && state.settings.language) || 'en';
    const initialTheme = (state.settings && state.settings.theme) || 'kairos-dark';

    let step = 1;
    let chosenLang = initialLang;
    let chosenTheme = initialTheme;
    let completing = false;

    const pickLang = (lang) => {
      chosenLang = lang;
      if (window.KairosI18nEngine) {
        window.KairosI18nEngine.init(lang);
      }
      if (window.Store && window.Store.updateSettings) {
        window.Store.updateSettings({ language: lang }).catch(() => {});
      }
      render();
    };

    const pickTheme = (id) => {
      chosenTheme = id;
      if (window.ThemeEngine) {
        window.ThemeEngine.applyTheme(id);
      }
      render();
    };

    const finish = async () => {
      if (completing) return;
      completing = true;
      try {
        if (window.Store) {
          window.Store._state.settings = {
            ...window.Store._state.settings,
            language: chosenLang,
            theme: chosenTheme,
            onboardingDone: true,
          };
          await window.Store.updateSettings({ language: chosenLang, theme: chosenTheme });
          const userId = window.Store.getCurrentUserId();
          if (window.cvgenie && window.cvgenie.dbRun && userId) {
            await window.cvgenie.dbRun(
              'UPDATE user_settings SET settings_json = ? WHERE user_id = ?',
              [JSON.stringify({ onboardingDone: true }), userId]
            );
          }
        }
      } catch (error) {
        console.error('[Onboarding] Failed to persist preferences:', error);
      }
      if (onNavigate) onNavigate('home');
    };

    const skip = async () => {
      if (completing) return;
      completing = true;
      try {
        const userId = window.Store && window.Store.getCurrentUserId();
        if (window.cvgenie && window.cvgenie.dbRun && userId) {
          await window.cvgenie.dbRun(
            'UPDATE user_settings SET settings_json = ? WHERE user_id = ?',
            [JSON.stringify({ onboardingDone: true }), userId]
          );
        }
        if (window.Store) window.Store._state.settings.onboardingDone = true;
      } catch (error) {
        console.error('[Onboarding] Failed to persist skip:', error);
      }
      if (onNavigate) onNavigate('home');
    };

    const stepBody = () => {
      if (step === 1) {
        return `
          <div class="ob-grid">
            ${LANGUAGES.map(
              (l) => `
              <button type="button" class="ob-choice btn ${l.id === chosenLang ? 'btn-gold' : 'btn-ghost'} ${
                l.id === chosenLang ? 'ob-selected' : ''
              }" data-lang="${l.id}">
                <span class="ob-choice-code">${l.code}</span>
                <span class="ob-choice-label">${l.id === 'ar' ? 'العربية' : escapeHtml(l.label)}</span>
              </button>
            `
            ).join('')}
          </div>
          <div class="ob-hint">${escapeHtml(
            chosenLang === 'fr'
              ? "L'interface s'affichera en Français."
              : chosenLang === 'ar'
                ? 'ستظهر الواجهة باللغة العربية.'
                : 'The interface will be displayed in English.'
          )}</div>
        `;
      }
      if (step === 2) {
        return `
          <div class="themes-grid ob-themes">
            ${themes
              .map(
                (t) => `
                <div class="theme-card ${t.id === chosenTheme ? 'active' : ''} elevated-card interactive-item" data-theme-id="${escapeHtml(t.id)}" tabindex="0" role="button" aria-pressed="${t.id === chosenTheme}" aria-label="${escapeHtml(t.name)} ${t('onboarding.themeAria')}">
                  <div class="theme-preview" style="background: linear-gradient(135deg, ${t.accent} 0%, ${t.bg} 100%);">
                    <div class="theme-name">${escapeHtml(t.name)}</div>
                    <div class="theme-category">${escapeHtml(t.category || '')}</div>
                  </div>
                  <div class="theme-colors">
                    <div class="color-chip" style="background: ${t.accent}" title="${t('onboarding.colorPrimary')}"></div>
                    <div class="color-chip" style="background: ${t.accentGold}" title="${t('onboarding.colorAccent')}"></div>
                    <div class="color-chip" style="background: ${t.s2}" title="${t('onboarding.colorSurface')}"></div>
                  </div>
                </div>
              `
              )
              .join('')}
          </div>
        `;
      }
      return `
        <div class="ob-summary">
          <div class="ob-summary-row"><span class="ob-summary-key">${t('onboarding.language')}</span><span class="ob-summary-value">${
            LANGUAGES.find((l) => l.id === chosenLang)?.label || chosenLang
          }</span></div>
          <div class="ob-summary-row"><span class="ob-summary-key">${t('onboarding.theme')}</span><span class="ob-summary-value">${
            themes.find((t) => t.id === chosenTheme)?.name || chosenTheme
          }</span></div>
        </div>
        <p class="ob-hint">${t('onboarding.ready')}</p>
      `;
    };

    const render = () => {
      const TITLES = [t('onboarding.title1'), t('onboarding.title2'), t('onboarding.title3')];
      const SUBTITLES = [
        t('onboarding.subtitle1'),
        t('onboarding.subtitle2'),
        t('onboarding.subtitle3'),
      ];
      container.innerHTML = `
        <div class="onboarding">
          <div class="onboarding-card card">
            <div class="ob-steps" aria-label="${t('onboarding.progressAria')}">
              ${[1, 2, 3]
                .map(
                  (n) => `
                  <div class="ob-step ${n === step ? 'ob-step-active' : n < step ? 'ob-step-done' : ''}">
                    <span class="ob-step-dot">${n < step ? '✓' : n}</span>
                    <span class="ob-step-label">${n === 1 ? t('onboarding.language') : n === 2 ? t('onboarding.theme') : t('onboarding.launch')}</span>
                  </div>
                `
                )
                .join('')}
            </div>
            <h1 class="ob-title">${escapeHtml(TITLES[step - 1])}</h1>
            <p class="ob-subtitle">${escapeHtml(SUBTITLES[step - 1])}</p>
            <div class="ob-body">${stepBody()}</div>
            <div class="ob-actions">
              <button type="button" class="btn btn-ghost" id="ob-skip">${t('onboarding.skip')}</button>
              <div class="ob-actions-right">
                ${step > 1 ? `<button type="button" class="btn btn-ghost" id="ob-prev">${t('onboarding.back')}</button>` : ''}
                <button type="button" class="btn btn-gold btn-lg" id="ob-next">${step === 3 ? t('onboarding.launch') : t('onboarding.next')}</button>
              </div>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#ob-next')?.addEventListener('click', () => {
        if (step < 3) {
          step += 1;
          render();
        } else {
          finish();
        }
      });
      container.querySelector('#ob-prev')?.addEventListener('click', () => {
        if (step > 1) {
          step -= 1;
          render();
        }
      });
      container.querySelector('#ob-skip')?.addEventListener('click', skip);
      container.querySelectorAll('[data-lang]').forEach((b) => {
        b.addEventListener('click', () => pickLang(b.dataset.lang));
      });
      container.querySelectorAll('[data-theme-id]').forEach((c) => {
        c.addEventListener('click', () => pickTheme(c.dataset.themeId));
        c.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pickTheme(c.dataset.themeId);
          }
        });
      });
    };

    render();
  },
};
// Kairos AI — Help & About View
// XSS Protection: Static content only, no user input
// Last reviewed: 2026-07-26
/* global KairosIcons */
window.KairosHelpAboutView = {
  _t(key, fallback) {
    return window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key;
  },
  render(container) {
    container.innerHTML = `
      <div class="view-container help-view">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h2 class="view-title">${this._t('help.about')}</h2>
              <p class="view-subtitle">${this._t('help.subtitle')}</p>
            </div>
          </div>
        </div>

        <div class="view-body">
          <div class="card-grid card-grid-2">
            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('type', 20)}</span>
                <span class="card-title">${this._t('help.shortcuts')}</span>
              </div>
              <div class="list" style="border: none; padding: 0;">
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘K</span>
                  <span class="list-item-content">${this._t('help.cmdPalette')}</span>
                </div>
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘S</span>
                  <span class="list-item-content">${this._t('help.saveLatex')}</span>
                </div>
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘↵</span>
                  <span class="list-item-content">${this._t('help.compileLatex')}</span>
                </div>
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘P</span>
                  <span class="list-item-content">${this._t('help.printPdf')}</span>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('rocket', 20)}</span>
                <span class="card-title">${this._t('help.whatsNew')}</span>
              </div>
              <ul style="list-style: none; padding: 0; margin: 0;">
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2);">
                  ${this._t('help.phase3')}
                </li>
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2);">
                  ${this._t('help.latexPipeline')}
                </li>
                <li style="padding: var(--sp-2) 0; font-size: var(--text-sm); color: var(--k-t2);">
                  ${this._t('help.multiProvider')}
                </li>
              </ul>
            </div>

            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('shield', 20)}</span>
                <span class="card-title">${this._t('help.security')}</span>
              </div>
              <ul style="list-style: none; padding: 0; margin: 0;">
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  ${this._t('help.ctxIsolation')}
                </li>
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  ${this._t('help.nodejsDisabled')}
                </li>
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  ${this._t('help.apiKeysEncrypted')}
                </li>
                <li style="padding: var(--sp-2) 0; font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  ${this._t('help.csp')}
                </li>
              </ul>
            </div>

            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('info', 20)}</span>
                <span class="card-title">${this._t('help.aboutTitle')}</span>
              </div>
              <div style="font-size: var(--text-sm); color: var(--k-t2); line-height: var(--lh-relaxed);">
                <p style="margin-bottom: var(--sp-2);"><strong style="color: var(--k-t1);">${this._t('help.version')}:</strong> 3.0.0</p>
                <p style="margin-bottom: var(--sp-2);"><strong style="color: var(--k-t1);">${this._t('help.builtFor')}:</strong> ${this._t('help.builtForValue')}</p>
                <p><strong style="color: var(--k-t1);">${this._t('help.engine')}:</strong> ${this._t('help.engineValue')}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};

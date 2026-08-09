// Kairos AI v4.0 Centralized Design System Aggregator
/* global KairosColorTokens, KairosTypographyTokens, KairosSpacingTokens, KairosRadiusTokens, KairosElevationTokens, KairosMotionTokens, KairosThemes */

/**
 * Publishes the design tokens to the document as CSS custom properties.
 *
 * This module aggregated six token families but only ever emitted five brand
 * colours, which left the typography, spacing, radius, elevation and motion
 * modules as decorative dead weight: editing them changed nothing on screen,
 * so they silently drifted away from the values main.css actually shipped.
 *
 * Emitting them naively was not safe — three of the drifted values would have
 * caused visible regressions the moment they were applied (14px body text
 * instead of 16px, #64748b muted text that fails WCAG AA, heavier shadow
 * alphas). Those were reconciled in the token modules first, against main.css,
 * which is the audited source. Emission is therefore a no-op on a default
 * launch *by construction*, and the value of doing it is that the JS modules
 * become live: change a token here and the running app changes with it.
 *
 * main.css keeps the same values as static fallbacks so that first paint —
 * which happens before this script runs — is already correct.
 */
const KairosDesignSystem = {
  colors: typeof KairosColorTokens !== 'undefined' ? KairosColorTokens : {},
  typography: typeof KairosTypographyTokens !== 'undefined' ? KairosTypographyTokens : {},
  spacing: typeof KairosSpacingTokens !== 'undefined' ? KairosSpacingTokens : {},
  radius: typeof KairosRadiusTokens !== 'undefined' ? KairosRadiusTokens : {},
  elevation: typeof KairosElevationTokens !== 'undefined' ? KairosElevationTokens : {},
  motion: typeof KairosMotionTokens !== 'undefined' ? KairosMotionTokens : {},
  themes: typeof KairosThemes !== 'undefined' ? KairosThemes : [],

  init() {
    this.applyCSSVariables();
  },

  applyCSSVariables() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    /** Skip undefined/null so a partially-loaded token module cannot blank a
     *  property that main.css had defined correctly. */
    const set = (name, value) => {
      if (value === undefined || value === null || value === '') return;
      root.style.setProperty(name, String(value));
    };

    const { brand, surfaces, borders, text, status } = this.colors;

    if (brand) {
      set('--k-violet', brand.violet);
      set('--k-violet-light', brand.violetLight);
      set('--k-violet-dim', brand.violetDim);
      set('--k-violet-glow', brand.violetGlow);
      set('--k-gold', brand.gold);
      set('--k-gold-light', brand.goldLight);
      set('--k-gold-dim', brand.goldDim);
      set('--k-gold-glow', brand.goldGlow);
      set('--k-blue', brand.blue);
      set('--k-blue-dim', brand.blueDim);
      set('--k-cyan', brand.cyan);
    }

    if (surfaces) {
      set('--k-bg', surfaces.bg);
      set('--k-s1', surfaces.s1);
      set('--k-s2', surfaces.s2);
      set('--k-s3', surfaces.s3);
      set('--k-s4', surfaces.s4);
      set('--k-s5', surfaces.s5);
      set('--k-glass', surfaces.glass);
      set('--k-glass-strong', surfaces.glassStrong);
    }

    if (borders) {
      set('--k-border', borders.default);
      set('--k-border-2', borders.subtle);
      set('--k-border-3', borders.accent);
      set('--k-border-focus', borders.focus);
    }

    if (text) {
      set('--k-t1', text.primary);
      set('--k-t2', text.secondary);
      set('--k-t3', text.muted);
      set('--k-t4', text.dim);
    }

    if (status) {
      set('--k-success', status.success);
      set('--k-success-dim', status.successDim);
      set('--k-error', status.error);
      set('--k-error-dim', status.errorDim);
      set('--k-warn', status.warning);
      set('--k-warn-dim', status.warningDim);
    }

    // ── Typography ──
    const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing } = this.typography;
    if (fontFamily) {
      set('--font-sans', fontFamily.sans);
      set('--font-mono', fontFamily.mono);
    }
    for (const [key, value] of Object.entries(fontSize || {})) set(`--text-${key}`, value);
    for (const [key, value] of Object.entries(fontWeight || {})) set(`--fw-${key}`, value);
    for (const [key, value] of Object.entries(lineHeight || {})) set(`--lh-${key}`, value);
    for (const [key, value] of Object.entries(letterSpacing || {})) set(`--tracking-${key}`, value);

    // ── Spacing / radius ──
    // Keys containing '.' are skipped: a dot is not valid in a CSS
    // custom-property identifier, so setProperty() would silently drop them.
    for (const [key, value] of Object.entries(this.spacing || {})) {
      if (!key.includes('.')) set(`--sp-${key}`, value);
    }
    for (const [key, value] of Object.entries(this.radius || {})) set(`--r-${key}`, value);

    // ── Elevation ──
    for (const [key, value] of Object.entries(this.elevation || {})) {
      if (key === 'glowViolet') set('--shadow-violet', value);
      else if (key === 'glowGold') set('--shadow-gold', value);
      else set(`--shadow-${key}`, value);
    }

    // ── Motion ──
    const motionNames = {
      durInstant: '--dur-instant',
      durFast: '--dur-fast',
      durNormal: '--dur-normal',
      durSlow: '--dur-slow',
      durEnter: '--dur-enter',
      easeOut: '--ease-out',
      easeInOut: '--ease-in-out',
      easeSpring: '--ease-spring',
    };
    for (const [key, value] of Object.entries(this.motion || {})) {
      if (motionNames[key]) set(motionNames[key], value);
    }
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosDesignSystem;
} else if (typeof window !== 'undefined') {
  window.KairosDesignSystem = KairosDesignSystem;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => KairosDesignSystem.init());
  } else {
    KairosDesignSystem.init();
  }
}

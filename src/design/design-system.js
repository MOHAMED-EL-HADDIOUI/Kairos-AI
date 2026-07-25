// Kairos AI v4.0 Centralized Design System Aggregator
/* global KairosColorTokens, KairosTypographyTokens, KairosSpacingTokens, KairosRadiusTokens, KairosElevationTokens, KairosMotionTokens, KairosThemes */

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

    // Apply Brand Colors
    if (this.colors.brand) {
      root.style.setProperty('--k-violet', this.colors.brand.violet);
      root.style.setProperty('--k-violet-light', this.colors.brand.violetLight);
      root.style.setProperty('--k-gold', this.colors.brand.gold);
      root.style.setProperty('--k-gold-light', this.colors.brand.goldLight);
      root.style.setProperty('--k-blue', this.colors.brand.blue);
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

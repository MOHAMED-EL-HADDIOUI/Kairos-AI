// Kairos AI v4.0 Design System — Typography Tokens
//
// Mirrors the scale declared in styles/main.css. Two corrections were needed
// before these could safely be emitted to :root:
//
//   1. The scale was in px and started at base = 14px, while the shipped CSS
//      uses rem and base = 1rem (16px). Emitting the old values would have
//      shrunk body text across all 23 views. rem also means a user who raises
//      their OS text size actually gets larger text; a px scale ignores that.
//   2. The sans stack named only 'Inter var' — see fontFamily below.
const KairosTypographyTokens = {
  fontFamily: {
    // The family the app loads from Google Fonts is published as 'Inter'; this
    // stack asked only for 'Inter var'. The names never matched, so every
    // install fell through to Segoe UI and the product has never actually
    // rendered in its own typeface. Both names are kept: 'Inter var' for anyone
    // with the variable build installed locally, 'Inter' for the web font.
    sans: "'Inter var', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', ui-monospace, 'Consolas', monospace",
  },
  fontSize: {
    '2xs': '0.625rem', // 10px — badges, keyboard hints
    xs: '0.75rem', // 12px — captions, metadata
    sm: '0.875rem', // 14px — dense UI text
    base: '1rem', // 16px — body
    md: '1.125rem', // 18px
    lg: '1.25rem', // 20px
    xl: '1.5rem', // 24px
    '2xl': '1.875rem', // 30px
    '3xl': '2.25rem', // 36px
    '4xl': '2.5rem', // 40px
    '5xl': '3rem', // 48px
    '6xl': '3.75rem', // 60px
  },
  fontWeight: {
    light: 300,
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
    black: 900,
  },
  lineHeight: {
    // Display sizes need tighter leading than body text or they read as unset;
    // body stays at 1.5–1.6 for comfortable multi-line reading.
    tight: 1.2,
    snug: 1.3,
    normal: 1.5,
    relaxed: 1.6,
    loose: 2,
  },
  letterSpacing: {
    tighter: '-0.05em',
    tight: '-0.025em',
    normal: '0',
    wide: '0.025em',
    wider: '0.05em',
    widest: '0.1em',
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosTypographyTokens;
} else if (typeof window !== 'undefined') {
  window.KairosTypographyTokens = KairosTypographyTokens;
}

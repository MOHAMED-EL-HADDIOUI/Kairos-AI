// Kairos AI v4.0 Design System — Typography Tokens
const KairosTypographyTokens = {
  fontFamily: {
    sans: "'Inter var', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Consolas', monospace",
  },
  fontSize: {
    '3xs': '9px',
    '2xs': '10px',
    xs: '11px',
    sm: '12px',
    base: '14px',
    md: '16px',
    lg: '18px',
    xl: '20px',
    '2xl': '24px',
    '3xl': '30px',
    '4xl': '36px',
    '5xl': '48px',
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
    none: 1,
    tight: 1.2,
    snug: 1.35,
    normal: 1.5,
    relaxed: 1.625,
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosTypographyTokens;
} else if (typeof window !== 'undefined') {
  window.KairosTypographyTokens = KairosTypographyTokens;
}

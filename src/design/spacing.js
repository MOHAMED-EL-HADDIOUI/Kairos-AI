// Kairos AI v4.0 Design System — Spacing Tokens
//
// 4px base scale, mirroring styles/main.css. Only whole-number steps are
// declared here: main.css also carries half steps (--sp-0.5, --sp-1.5, …), but
// '.' is not a valid character in a CSS custom-property identifier, so
// setProperty() cannot emit those names. The half steps stay available from the
// stylesheet for anything already using them; new work should use whole steps.
const KairosSpacingTokens = {
  0: '0px',
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  7: '28px',
  8: '32px',
  9: '36px',
  10: '40px',
  11: '44px',
  12: '48px',
  16: '64px',
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosSpacingTokens;
} else if (typeof window !== 'undefined') {
  window.KairosSpacingTokens = KairosSpacingTokens;
}

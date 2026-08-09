// Kairos AI v4.0 Design System — Color Tokens
//
// These values are emitted to :root by design-system.js and are the source of
// truth for the palette. They are kept byte-identical to the fallbacks declared
// in styles/main.css so that emission is a no-op on first paint — the CSS is
// what renders before this script runs, and a mismatch would show as a flash of
// the wrong colour.
const KairosColorTokens = {
  brand: {
    violet: '#7c3aed',
    violetLight: '#a78bfa',
    violetDim: 'rgba(124, 58, 237, 0.15)',
    violetGlow: 'rgba(124, 58, 237, 0.3)',
    gold: '#f59e0b',
    goldLight: '#fbbf24',
    goldDim: 'rgba(245, 158, 11, 0.12)',
    goldGlow: 'rgba(245, 158, 11, 0.35)',
    blue: '#3b82f6',
    blueLight: '#60a5fa',
    blueDim: 'rgba(59, 130, 246, 0.12)',
    cyan: '#06b6d4',
  },
  surfaces: {
    bg: '#0a0a0f',
    s1: '#0f0f18',
    s2: '#13131e',
    s3: '#18182a',
    s4: '#1e1e32',
    s5: '#252538',
    glass: 'rgba(255, 255, 255, 0.03)',
    glassStrong: 'rgba(255, 255, 255, 0.06)',
  },
  borders: {
    default: 'rgba(255, 255, 255, 0.06)',
    subtle: 'rgba(255, 255, 255, 0.1)',
    accent: 'rgba(124, 58, 237, 0.25)',
    focus: 'rgba(124, 58, 237, 0.6)',
  },
  // Four steps, contrast-checked against --k-bg (#0a0a0f). `muted` was #64748b
  // here while main.css had already been corrected to #a0aec0 for WCAG AA
  // (4.6:1, up from 3.8:1). Emitting the old value would have quietly undone
  // that fix on every launch, so the audited value wins.
  text: {
    primary: '#f1f5f9', // 17.9:1
    secondary: '#cbd5e1', // 12.4:1
    muted: '#a0aec0', // 4.6:1 — AA for body text
    dim: '#64748b', // decorative / disabled only, never body copy
  },
  status: {
    success: '#22c55e',
    successDim: 'rgba(34, 197, 94, 0.12)',
    error: '#ef4444',
    errorDim: 'rgba(239, 68, 68, 0.12)',
    warning: '#f59e0b',
    warningDim: 'rgba(245, 158, 11, 0.12)',
    info: '#3b82f6',
    infoDim: 'rgba(59, 130, 246, 0.12)',
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosColorTokens;
} else if (typeof window !== 'undefined') {
  window.KairosColorTokens = KairosColorTokens;
}

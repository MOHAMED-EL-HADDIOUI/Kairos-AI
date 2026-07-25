// Kairos AI v4.0 Design System — Color Tokens
const KairosColorTokens = {
  brand: {
    violet: '#7c3aed',
    violetLight: '#a78bfa',
    violetDim: 'rgba(124, 58, 237, 0.15)',
    violetGlow: 'rgba(124, 58, 237, 0.35)',
    gold: '#f59e0b',
    goldLight: '#fbbf24',
    goldDim: 'rgba(245, 158, 11, 0.15)',
    goldGlow: 'rgba(245, 158, 11, 0.35)',
    blue: '#3b82f6',
    blueLight: '#60a5fa',
    blueDim: 'rgba(59, 130, 246, 0.15)',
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
  text: {
    primary: '#f1f5f9',
    secondary: '#94a3b8',
    muted: '#64748b',
    dim: '#334155',
  },
  status: {
    success: '#22c55e',
    successDim: 'rgba(34, 197, 94, 0.15)',
    error: '#ef4444',
    errorDim: 'rgba(239, 68, 68, 0.15)',
    warning: '#f59e0b',
    warningDim: 'rgba(245, 158, 11, 0.15)',
    info: '#3b82f6',
    infoDim: 'rgba(59, 130, 246, 0.15)',
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosColorTokens;
} else if (typeof window !== 'undefined') {
  window.KairosColorTokens = KairosColorTokens;
}

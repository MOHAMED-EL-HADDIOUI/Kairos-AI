// Kairos AI v4.0 Design System — Radius, Elevation & Motion Tokens
const KairosRadiusTokens = {
  sm: '4px',
  md: '8px',
  lg: '12px',
  xl: '16px',
  '2xl': '20px',
  full: '9999px',
};

const KairosElevationTokens = {
  xs: '0 1px 2px rgba(0, 0, 0, 0.05)',
  sm: '0 1px 3px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.06)',
  md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
  lg: '0 10px 15px -3px rgba(0, 0, 0, 0.15), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
  xl: '0 20px 25px -5px rgba(0, 0, 0, 0.25), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
  glowViolet: '0 0 28px rgba(124, 58, 237, 0.35)',
  glowGold: '0 0 24px rgba(245, 158, 11, 0.35)',
};

const KairosMotionTokens = {
  durInstant: '0ms',
  durFast: '120ms',
  durNormal: '200ms',
  durSlow: '300ms',
  durEnter: '250ms',
  easeOut: 'cubic-bezier(0, 0, 0.2, 1)',
  easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
  easeSpring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { KairosRadiusTokens, KairosElevationTokens, KairosMotionTokens };
} else if (typeof window !== 'undefined') {
  window.KairosRadiusTokens = KairosRadiusTokens;
  window.KairosElevationTokens = KairosElevationTokens;
  window.KairosMotionTokens = KairosMotionTokens;
}

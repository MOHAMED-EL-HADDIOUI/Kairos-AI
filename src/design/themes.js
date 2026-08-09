// Kairos AI v4.0 — 12 Enterprise Theme Palette Presets
const KairosThemes = [
  {
    id: 'cyberpunk-violet',
    label: 'Cyberpunk Violet',
    primary: '#7c3aed',
    accent: '#f59e0b',
    bg: '#0a0a0f',
    surface: '#13131e',
  },
  {
    id: 'obsidian-gold',
    label: 'Obsidian Gold',
    primary: '#f59e0b',
    accent: '#3b82f6',
    bg: '#0d0d0d',
    surface: '#171717',
  },
  {
    id: 'emerald-tech',
    label: 'Emerald Tech',
    primary: '#10b981',
    accent: '#3b82f6',
    bg: '#061712',
    surface: '#0d2820',
  },
  {
    id: 'midnight-blue',
    label: 'Midnight Blue',
    primary: '#3b82f6',
    accent: '#8b5cf6',
    bg: '#080d1a',
    surface: '#0f172a',
  },
  {
    id: 'solarized-dark',
    label: 'Solarized Dark',
    primary: '#2aa198',
    accent: '#b58900',
    bg: '#002b36',
    surface: '#073642',
  },
  {
    id: 'nordic-frost',
    label: 'Nordic Frost',
    primary: '#88c0d0',
    accent: '#ebcb8b',
    bg: '#2e3440',
    surface: '#3b4252',
  },
  {
    id: 'monochrome-pro',
    label: 'Monochrome Pro',
    primary: '#e2e8f0',
    accent: '#94a3b8',
    bg: '#0f172a',
    surface: '#1e293b',
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    primary: '#7aa2f7',
    accent: '#bb9af7',
    bg: '#1a1b26',
    surface: '#24283b',
  },
  {
    id: 'dracula-neo',
    label: 'Dracula Neo',
    primary: '#bd93f9',
    accent: '#ff79c6',
    bg: '#282a36',
    surface: '#343746',
  },
  {
    id: 'rose-pine',
    label: 'Rosé Pine',
    primary: '#c4a7e7',
    accent: '#ebbcba',
    bg: '#191724',
    surface: '#1f1d2e',
  },
  {
    id: 'synthwave-84',
    label: 'Synthwave 84',
    primary: '#ff7edb',
    accent: '#36f9f6',
    bg: '#261447',
    surface: '#2f1b54',
  },
  {
    id: 'high-contrast',
    label: 'High Contrast (WCAG)',
    primary: '#ffffff',
    accent: '#fbbf24',
    bg: '#000000',
    surface: '#121212',
  },
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosThemes;
} else if (typeof window !== 'undefined') {
  window.KairosThemes = KairosThemes;
}

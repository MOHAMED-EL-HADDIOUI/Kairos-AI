/* global window, document, module, Store */
// Kairos AI — Theme Engine v1.0
// Live custom CSS property swapper for 10 built-in themes.

const ThemeEngine = (() => {
  const THEMES = [
    {
      id: 'kairos-dark',
      name: 'Kairos Dark',
      category: 'Dark',
      bg: '#0a0a0f',
      s1: '#0f0f18',
      s2: '#13131e',
      accent: '#7c3aed',
      accentGold: '#f59e0b',
      text: '#f1f5f9',
      border: 'rgba(255, 255, 255, 0.06)',
    },
    {
      id: 'kairos-light',
      name: 'Kairos Light',
      category: 'Light',
      bg: '#f8fafc',
      s1: '#ffffff',
      s2: '#f1f5f9',
      accent: '#6d28d9',
      accentGold: '#d97706',
      text: '#0f172a',
      border: 'rgba(15, 23, 42, 0.08)',
    },
    {
      id: 'midnight',
      name: 'Midnight Deep',
      category: 'Dark',
      bg: '#030712',
      s1: '#0b0f19',
      s2: '#111827',
      accent: '#3b82f6',
      accentGold: '#f59e0b',
      text: '#f9fafb',
      border: 'rgba(255, 255, 255, 0.07)',
    },
    {
      id: 'oled',
      name: 'OLED Pure Black',
      category: 'Dark',
      bg: '#000000',
      s1: '#080808',
      s2: '#121212',
      accent: '#a78bfa',
      accentGold: '#fbbf24',
      text: '#ffffff',
      border: 'rgba(255, 255, 255, 0.12)',
    },
    {
      id: 'nord',
      name: 'Nordic Frost',
      category: 'Cool',
      bg: '#2e3440',
      s1: '#3b4252',
      s2: '#434c5e',
      accent: '#88c0d0',
      accentGold: '#ebcb8b',
      text: '#eceff4',
      border: 'rgba(216, 222, 233, 0.1)',
    },
    {
      id: 'dracula',
      name: 'Dracula Gothic',
      category: 'Vibrant',
      bg: '#282a36',
      s1: '#343746',
      s2: '#44475a',
      accent: '#bd93f9',
      accentGold: '#ffb86c',
      text: '#f8f8f2',
      border: 'rgba(98, 114, 164, 0.25)',
    },
    {
      id: 'catppuccin',
      name: 'Catppuccin Mocha',
      category: 'Soft',
      bg: '#1e1e2e',
      s1: '#181825',
      s2: '#313244',
      accent: '#cba6f7',
      accentGold: '#f9e2af',
      text: '#cdd6f4',
      border: 'rgba(205, 214, 244, 0.1)',
    },
    {
      id: 'tokyo-night',
      name: 'Tokyo Night',
      category: 'Cyber',
      bg: '#1a1b26',
      s1: '#16161e',
      s2: '#24283b',
      accent: '#7aa2f7',
      accentGold: '#e0af68',
      text: '#c0caf5',
      border: 'rgba(192, 202, 245, 0.1)',
    },
    {
      id: 'github-dark',
      name: 'GitHub Dark Dimmed',
      category: 'Neutral',
      bg: '#22272e',
      s1: '#2d333b',
      s2: '#373e47',
      accent: '#539bf5',
      accentGold: '#c69026',
      text: '#adbac7',
      border: 'rgba(205, 217, 229, 0.1)',
    },
    {
      id: 'cyberpunk',
      name: 'Cyberpunk 2077',
      category: 'Neon',
      bg: '#0d0221',
      s1: '#190a38',
      s2: '#260f54',
      accent: '#00f0ff',
      accentGold: '#ff0055',
      text: '#fffb00',
      border: 'rgba(0, 240, 255, 0.3)',
    },
    {
      id: 'solarized-dark',
      name: 'Solarized Dark',
      category: 'Warm',
      bg: '#002b36',
      s1: '#073642',
      s2: '#094352',
      accent: '#268bd2',
      accentGold: '#b58900',
      text: '#93a1a1',
      border: 'rgba(147, 161, 161, 0.15)',
    },
    {
      id: 'high-contrast',
      name: 'High Contrast (WCAG)',
      category: 'Accessible',
      bg: '#000000',
      s1: '#111111',
      s2: '#222222',
      accent: '#ffff00',
      accentGold: '#00ffff',
      text: '#ffffff',
      border: '#ffffff',
    },
  ];

  function getThemes() {
    return THEMES;
  }

  function getTheme(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function applyTheme(themeId) {
    const t = getTheme(themeId);
    if (!t || typeof document === 'undefined') return t;

    const root = document.documentElement;
    root.setAttribute('data-theme', t.id);

    root.style.setProperty('--k-bg', t.bg);
    root.style.setProperty('--k-s1', t.s1);
    root.style.setProperty('--k-s2', t.s2);
    root.style.setProperty('--k-violet', t.accent);
    root.style.setProperty('--k-violet-light', t.accent);
    root.style.setProperty('--k-gold', t.accentGold);
    root.style.setProperty('--k-gold-light', t.accentGold);
    root.style.setProperty('--k-t1', t.text);
    root.style.setProperty('--k-border', t.border);

    if (typeof Store !== 'undefined' && Store.updateSettings) {
      Store.updateSettings({ theme: t.id });
    }

    return t;
  }

  return {
    getThemes,
    getTheme,
    applyTheme,
  };
})();

if (typeof window !== 'undefined') {
  window.ThemeEngine = ThemeEngine;
}
if (typeof module !== 'undefined') {
  module.exports = ThemeEngine;
}

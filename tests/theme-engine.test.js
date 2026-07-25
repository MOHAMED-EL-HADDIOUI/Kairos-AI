import { describe, it, expect } from 'vitest';
import ThemeEngine from '../src/renderer/lib/theme-engine.js';

describe('ThemeEngine', () => {
  it('should list all 12 theme definitions', () => {
    const themes = ThemeEngine.getThemes();
    expect(themes.length).toBe(12);
  });

  it('should retrieve theme by ID', () => {
    const theme = ThemeEngine.getTheme('dracula');
    expect(theme.name).toBe('Dracula Gothic');
    expect(theme.bg).toBe('#282a36');
  });

  it('should fallback to default dark theme if unknown ID provided', () => {
    const theme = ThemeEngine.getTheme('nonexistent');
    expect(theme.id).toBe('kairos-dark');
  });
});

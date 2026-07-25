import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Kairos AI v4.0 Enterprise Architecture Tests', () => {
  it('loads design system color tokens correctly', () => {
    const filePath = path.join(__dirname, '../src/design/colors.js');
    const content = fs.readFileSync(filePath, 'utf8');
    const KairosColorTokens = new Function(`${content}; return KairosColorTokens;`)();
    expect(KairosColorTokens).toBeDefined();
    expect(KairosColorTokens.brand.violet).toBe('#7c3aed');
    expect(KairosColorTokens.brand.gold).toBe('#f59e0b');
  });

  it('generates 40+ normalized table DDL statements', () => {
    const filePath = path.join(__dirname, '../src/database/migration.js');
    const content = fs.readFileSync(filePath, 'utf8');
    const KairosMigrations = new Function(`${content}; return KairosMigrations;`)();
    const ddls = KairosMigrations.getSchemaDDL();
    expect(Array.isArray(ddls)).toBe(true);
    expect(ddls.length).toBeGreaterThanOrEqual(40);
    expect(ddls[0]).toContain('CREATE TABLE IF NOT EXISTS settings');
    expect(ddls.some((d) => d.includes('ai_conversations'))).toBe(true);
    expect(ddls.some((d) => d.includes('job_applications'))).toBe(true);
    expect(ddls.some((d) => d.includes('rag_embeddings'))).toBe(true);
  });

  it('loads 12 enterprise theme presets', () => {
    const filePath = path.join(__dirname, '../src/design/themes.js');
    const content = fs.readFileSync(filePath, 'utf8');
    const KairosThemes = new Function(`${content}; return KairosThemes;`)();
    expect(Array.isArray(KairosThemes)).toBe(true);
    expect(KairosThemes.length).toBe(12);
    expect(KairosThemes[0].id).toBe('cyberpunk-violet');
    expect(KairosThemes[1.11] || KairosThemes[11].id).toBe('high-contrast');
  });
});

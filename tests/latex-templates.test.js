import { describe, it, expect, beforeAll } from 'vitest';

// Load LaTeXTemplates from source
const loadTemplates = async () => {
  const fs = await import('fs');
  const path = await import('path');
  const { fileURLToPath } = await import('url');
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'latex-templates.js'), 'utf-8');
  const fn = new Function(code + '; return LaTeXTemplates;');
  return fn();
};

describe('LaTeXTemplates', () => {
  let T;

  beforeAll(async () => {
    T = await loadTemplates();
  });

  describe('validateLatex', () => {
    it('should reject empty input', () => {
      const result = T.validateLatex('');
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('Empty');
    });

    it('should reject null input', () => {
      const result = T.validateLatex(null);
      expect(result.valid).toBe(false);
    });

    it('should reject missing documentclass', () => {
      const latex = `\\begin{document}\nHello\n\\end{document}`;
      const result = T.validateLatex(latex);
      expect(result.valid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringMatching(/documentclass/));
    });

    it('should reject missing begin document', () => {
      const latex = `\\documentclass{article}\nHello\n\\end{document}`;
      const result = T.validateLatex(latex);
      expect(result.valid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringMatching(/begin\{document\}/));
    });

    it('should reject missing end document', () => {
      const latex = `\\documentclass{article}\n\\begin{document}\nHello`;
      const result = T.validateLatex(latex);
      expect(result.valid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringMatching(/end\{document\}/));
    });

    it('should reject mismatched environments', () => {
      const latex = `\\documentclass{article}\n\\begin{document}\n\\begin{itemize}\n\\end{document}`;
      const result = T.validateLatex(latex);
      expect(result.valid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringMatching(/Mismatched environments/));
    });

    it('should accept valid LaTeX', () => {
      const latex = `\\documentclass{article}
\\begin{document}
\\begin{itemize}
\\item Hello
\\end{itemize}
\\end{document}`;
      const result = T.validateLatex(latex);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('fixCommonIssues', () => {
    it('should add \\end{document} if missing', () => {
      const latex = `\\documentclass{article}\n\\begin{document}\nHello`;
      const fixed = T.fixCommonIssues(latex);
      expect(fixed).toContain('\\end{document}');
    });

    it('should strip text before \\documentclass', () => {
      const latex = `Here is some preamble text\n\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}`;
      const fixed = T.fixCommonIssues(latex);
      expect(fixed.startsWith('\\documentclass')).toBe(true);
    });

    it('should strip markdown code fences', () => {
      const latex = '```latex\n\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}\n```';
      const fixed = T.fixCommonIssues(latex);
      expect(fixed).not.toContain('```');
      expect(fixed.startsWith('\\documentclass')).toBe(true);
    });

    it('should normalize line endings', () => {
      const latex = `\\documentclass{article}\r\n\\begin{document}\r\nHello\r\n\\end{document}`;
      const fixed = T.fixCommonIssues(latex);
      expect(fixed).not.toContain('\r');
    });

    it('should ensure exactly one \\end{document}', () => {
      const latex = `\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}\nExtra text\n\\end{document}`;
      const fixed = T.fixCommonIssues(latex);
      const matches = fixed.match(/\\end\{document\}/g);
      expect(matches).toHaveLength(1);
    });

    it('should inject \\photo when hasPhoto is true and \\name exists', () => {
      const latex = `\\documentclass{moderncv}\n\\begin{document}\n\\name{John}{Doe}\n\\makecvtitle\n\\end{document}`;
      const fixed = T.fixCommonIssues(latex, { hasPhoto: true });
      expect(fixed).toContain('\\photo[64pt][0.4pt]{profile_photo}');
    });

    it('should remove \\photo when hasPhoto is false', () => {
      const latex = `\\documentclass{moderncv}\n\\begin{document}\n\\name{John}{Doe}\n\\photo[64pt][0.4pt]{profile_photo}\n\\makecvtitle\n\\end{document}`;
      const fixed = T.fixCommonIssues(latex, { hasPhoto: false });
      expect(fixed).not.toContain('\\photo');
    });

    it('should not duplicate \\photo when already present and hasPhoto is true', () => {
      const latex = `\\documentclass{moderncv}\n\\begin{document}\n\\name{John}{Doe}\n\\photo[64pt][0.4pt]{profile_photo}\n\\makecvtitle\n\\end{document}`;
      const fixed = T.fixCommonIssues(latex, { hasPhoto: true });
      const matches = fixed.match(/\\photo/g) || [];
      expect(matches.length).toBe(1);
    });
  });

  describe('_escape', () => {
    it('should escape special LaTeX characters', () => {
      expect(T._escape('50%')).toBe('50\\%');
      expect(T._escape('cost $100')).toBe('cost \\$100');
      expect(T._escape('item_1')).toBe('item\\_1');
      expect(T._escape('a & b')).toBe('a \\& b');
    });

    it('should handle empty/null input', () => {
      expect(T._escape('')).toBe('');
      expect(T._escape(null)).toBe('');
      expect(T._escape(undefined)).toBe('');
    });

    it('should escape tildes and carets', () => {
      expect(T._escape('file~name')).toContain('textasciitilde');
      expect(T._escape('x^2')).toContain('textasciicircum');
    });
  });

  describe('_getColorScheme', () => {
    it('should return banking colors by default', () => {
      const colors = T._getColorScheme('moderncv-banking');
      expect(colors.primary).toBe('1a56db');
      expect(colors.secondary).toBe('1e40af');
    });

    it('should return classic colors', () => {
      const colors = T._getColorScheme('moderncv-classic');
      expect(colors.primary).toBe('059669');
    });

    it('should return casual colors', () => {
      const colors = T._getColorScheme('moderncv-casual');
      expect(colors.primary).toBe('7c3aed');
    });

    it('should return oldstyle colors', () => {
      const colors = T._getColorScheme('moderncv-oldstyle');
      expect(colors.primary).toBe('1e293b');
    });

    it('should return fancy colors', () => {
      const colors = T._getColorScheme('moderncv-fancy');
      expect(colors.primary).toBe('0f766e');
    });

    it('should fallback to banking for unknown style', () => {
      const colors = T._getColorScheme('moderncv-unknown');
      expect(colors.primary).toBe('1a56db');
    });
  });

  describe('getPreamble', () => {
    it('should include moderncv documentclass', () => {
      const preamble = T.getPreamble('moderncv-banking', 'en');
      expect(preamble).toContain('\\documentclass[11pt,a4paper,sans]{moderncv}');
    });

    it('should include babel language', () => {
      const preamble = T.getPreamble('moderncv-banking', 'fr');
      expect(preamble).toContain('\\usepackage[french]{babel}');
    });

    it('should default to english', () => {
      const preamble = T.getPreamble('moderncv-banking', 'unknown');
      expect(preamble).toContain('\\usepackage[english]{babel}');
    });

    it('should include required packages', () => {
      const preamble = T.getPreamble('moderncv-banking', 'en');
      expect(preamble).toContain('\\usepackage{lmodern}');
      expect(preamble).toContain('\\usepackage{xcolor}');
      expect(preamble).toContain('\\usepackage[hidelinks]{hyperref}');
    });
  });
});

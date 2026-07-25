import { describe, it, expect, vi, beforeAll } from 'vitest';

// Load NIMClient from source
const loadNIMClient = async () => {
  const fs = await import('fs');
  const path = await import('path');
  const { fileURLToPath } = await import('url');
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'nim-client.js'), 'utf-8');
  const fn = new Function(code + '; return NIMClient;');
  return fn();
};

describe('NIMClient', () => {
  let NIM;

  beforeAll(async () => {
    NIM = await loadNIMClient();
  });

  describe('extractLatex', () => {
    it('should extract from latex code fence', () => {
      const content = 'Here is the code:\n```latex\n\\documentclass{article}\n\\end{document}\n```\nDone.';
      const result = NIM.extractLatex(content);
      expect(result).toBe('\\documentclass{article}\n\\end{document}');
    });

    it('should extract from generic code fence', () => {
      const content = '```\n\\documentclass{article}\n\\end{document}\n```';
      const result = NIM.extractLatex(content);
      expect(result).toBe('\\documentclass{article}\n\\end{document}');
    });

    it('should return raw content starting with \\documentclass', () => {
      const content = '\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}';
      const result = NIM.extractLatex(content);
      expect(result).toBe(content);
    });

    it('should extract \\documentclass...\\end{document} from mixed content', () => {
      const content = 'Some text before\n\\documentclass{article}\n\\begin{document}\nHello\n\\end{document}\nSome text after';
      const result = NIM.extractLatex(content);
      expect(result).toContain('\\documentclass');
      expect(result).toContain('\\end{document}');
    });

    it('should return trimmed content as fallback', () => {
      const content = '  random text without latex  ';
      const result = NIM.extractLatex(content);
      expect(result).toBe('random text without latex');
    });
  });

  describe('_truncateText', () => {
    it('should not truncate short text', () => {
      expect(NIM._truncateText('hello', 100)).toBe('hello');
    });

    it('should not truncate null/undefined', () => {
      expect(NIM._truncateText(null, 100)).toBeNull();
      expect(NIM._truncateText(undefined, 100)).toBeUndefined();
    });

    it('should truncate long text with indicator', () => {
      const long = 'a'.repeat(200);
      const result = NIM._truncateText(long, 100);
      expect(result.length).toBeLessThan(200);
      expect(result).toContain('truncated');
    });
  });

  describe('_estimateCost', () => {
    it('should calculate cost for known model', () => {
      const cost = NIM._estimateCost('meta/llama-3.1-70b-instruct', 1000, 500);
      // 1000/1M * 0.50 + 500/1M * 0.80 = 0.0005 + 0.0004 = 0.0009
      expect(cost).toBeCloseTo(0.0009, 6);
    });

    it('should use default pricing for unknown model', () => {
      const cost = NIM._estimateCost('unknown/model', 1000000, 1000000);
      // 1 * 0.50 + 1 * 0.80 = 1.30
      expect(cost).toBeCloseTo(1.30, 2);
    });

    it('should handle zero tokens', () => {
      expect(NIM._estimateCost('meta/llama-3.1-70b-instruct', 0, 0)).toBe(0);
    });
  });

  describe('_formatModelName', () => {
    it('should format model with provider', () => {
      const name = NIM._formatModelName('meta/llama-3.1-70b-instruct');
      expect(name).toContain('meta');
      expect(name).toContain('Llama');
      expect(name).toContain('70b');
    });

    it('should strip instruct suffix', () => {
      const name = NIM._formatModelName('mistralai/mistral-7b-instruct-v0.3');
      expect(name).not.toContain('instruct');
    });

    it('should handle model without provider', () => {
      const name = NIM._formatModelName('llama-70b');
      expect(name).toBe('Llama 70b');
    });
  });

  describe('buildUserPrompt', () => {
    it('should include CV text, job title, and job description', () => {
      const prompt = NIM.buildUserPrompt('My CV content', 'Engineer', 'Job desc here', 'moderncv-banking', 'en');
      expect(prompt).toContain('My CV content');
      expect(prompt).toContain('Engineer');
      expect(prompt).toContain('Job desc here');
      expect(prompt).toContain('banking');
    });

    it('should map language codes correctly', () => {
      const fr = NIM.buildUserPrompt('CV', 'Job', 'Desc', 'moderncv-banking', 'fr');
      expect(fr).toContain('French');
      
      const es = NIM.buildUserPrompt('CV', 'Job', 'Desc', 'moderncv-banking', 'es');
      expect(es).toContain('Spanish');
      
      const de = NIM.buildUserPrompt('CV', 'Job', 'Desc', 'moderncv-banking', 'de');
      expect(de).toContain('German');
    });

    it('should default to English for unknown language', () => {
      const prompt = NIM.buildUserPrompt('CV', 'Job', 'Desc', 'moderncv-banking', 'xyz');
      expect(prompt).toContain('English');
    });
  });

  describe('constants', () => {
    it('should have correct timeout', () => {
      expect(NIM.REQUEST_TIMEOUT).toBe(30000);
    });

    it('should have correct max retries', () => {
      expect(NIM.MAX_RETRIES).toBe(3);
    });

    it('should have correct CV char limit', () => {
      expect(NIM.MAX_CV_CHARS).toBe(12000);
    });

    it('should have model pricing for common models', () => {
      expect(NIM.MODEL_PRICING['meta/llama-3.1-70b-instruct']).toBeDefined();
      expect(NIM.MODEL_PRICING['meta/llama-3.1-8b-instruct']).toBeDefined();
      expect(NIM.MODEL_PRICING['mistralai/mistral-7b-instruct-v0.3']).toBeDefined();
    });
  });
});

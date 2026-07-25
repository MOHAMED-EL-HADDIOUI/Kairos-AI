import { describe, it, expect, vi, beforeAll } from 'vitest';

// Load CVParser from source
const loadCVParser = async () => {
  const fs = await import('fs');
  const path = await import('path');
  const { fileURLToPath } = await import('url');
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'lib', 'cv-parser.js'), 'utf-8');
  const fn = new Function(code + '; return CVParser;');
  return fn();
};

describe('CVParser', () => {
  let P;

  beforeAll(async () => {
    P = await loadCVParser();
  });

  describe('parseMarkdown', () => {
    it('should strip heading markers', () => {
      const md = '# Experience\n## Skills\n### Projects';
      const result = P.parseMarkdown(md);
      expect(result).not.toContain('#');
      expect(result).toContain('Experience');
      expect(result).toContain('Skills');
    });

    it('should strip bold markers', () => {
      const md = '**Senior Engineer** at **Google**';
      const result = P.parseMarkdown(md);
      expect(result).not.toContain('**');
      expect(result).toContain('Senior Engineer');
    });

    it('should strip italic markers', () => {
      const md = '*Software* Developer';
      const result = P.parseMarkdown(md);
      expect(result).not.toContain('*');
    });

    it('should extract link text only', () => {
      const md = '[GitHub](https://github.com/user)';
      const result = P.parseMarkdown(md);
      expect(result).toContain('GitHub');
      expect(result).not.toContain('https://');
    });

    it('should remove images', () => {
      const md = '![Logo](logo.png)\nContent here';
      const result = P.parseMarkdown(md);
      expect(result).toContain('Content here');
      // The regex removes the image markdown syntax
      expect(result).not.toContain('logo.png');
    });

    it('should convert bullet points', () => {
      const md = '- Item 1\n* Item 2\n+ Item 3';
      const result = P.parseMarkdown(md);
      expect(result).toContain('Item 1');
      expect(result).toContain('Item 2');
      expect(result).toContain('Item 3');
    });

    it('should strip blockquotes', () => {
      const md = '> This is a quote';
      const result = P.parseMarkdown(md);
      expect(result).not.toContain('>');
      expect(result).toContain('This is a quote');
    });

    it('should strip horizontal rules', () => {
      const md = 'Before\n---\nAfter';
      const result = P.parseMarkdown(md);
      expect(result).toContain('Before');
      expect(result).toContain('After');
    });
  });

  describe('parseJSONResume', () => {
    it('should parse basics section', () => {
      const json = JSON.stringify({
        basics: {
          name: 'John Doe',
          email: 'john@example.com',
          phone: '+1234567890',
          location: { city: 'New York', countryCode: 'US' },
          summary: 'Senior developer',
        },
      });
      const result = P.parseJSONResume(json);
      expect(result).toContain('John Doe');
      expect(result).toContain('john@example.com');
      expect(result).toContain('New York');
      expect(result).toContain('Senior developer');
    });

    it('should parse skills section', () => {
      const json = JSON.stringify({
        skills: [
          { name: 'JavaScript', keywords: ['React', 'Node.js'] },
          { name: 'Python' },
        ],
      });
      const result = P.parseJSONResume(json);
      expect(result).toContain('JavaScript');
      expect(result).toContain('React');
      expect(result).toContain('Python');
    });

    it('should parse work experience', () => {
      const json = JSON.stringify({
        work: [
          {
            position: 'Engineer',
            company: 'Google',
            startDate: '2020-01',
            endDate: '2023-01',
            highlights: ['Built system X', 'Led team Y'],
          },
        ],
      });
      const result = P.parseJSONResume(json);
      expect(result).toContain('Engineer at Google');
      expect(result).toContain('2020-01');
      expect(result).toContain('Built system X');
    });

    it('should parse education', () => {
      const json = JSON.stringify({
        education: [
          {
            studyType: 'Bachelor',
            area: 'Computer Science',
            institution: 'MIT',
            startDate: '2016',
            endDate: '2020',
          },
        ],
      });
      const result = P.parseJSONResume(json);
      expect(result).toContain('Bachelor in Computer Science');
      expect(result).toContain('MIT');
    });

    it('should parse projects', () => {
      const json = JSON.stringify({
        projects: [
          {
            name: 'Open Source Tool',
            url: 'https://github.com/user/tool',
            description: 'A useful tool',
          },
        ],
      });
      const result = P.parseJSONResume(json);
      expect(result).toContain('Open Source Tool');
      expect(result).toContain('A useful tool');
    });

    it('should parse certificates', () => {
      const json = JSON.stringify({
        certificates: [
          { name: 'AWS Solutions Architect', issuer: 'Amazon', date: '2023-05' },
        ],
      });
      const result = P.parseJSONResume(json);
      expect(result).toContain('AWS Solutions Architect');
      expect(result).toContain('Amazon');
    });

    it('should parse languages', () => {
      const json = JSON.stringify({
        languages: [
          { language: 'English', fluency: 'Native' },
          { language: 'Spanish', fluency: 'Intermediate' },
        ],
      });
      const result = P.parseJSONResume(json);
      expect(result).toContain('English: Native');
      expect(result).toContain('Spanish: Intermediate');
    });

    it('should throw on invalid JSON', () => {
      expect(() => P.parseJSONResume('not valid json')).toThrow('Invalid JSON Resume');
    });

    it('should handle empty sections gracefully', () => {
      const json = JSON.stringify({ basics: { name: 'Jane Doe' } });
      const result = P.parseJSONResume(json);
      expect(result).toContain('Jane Doe');
    });
  });

  describe('base64ToUint8Array', () => {
    it('should convert base64 to Uint8Array', () => {
      const b64 = btoa('Hello');
      const arr = P.base64ToUint8Array(b64);
      expect(arr).toBeInstanceOf(Uint8Array);
      expect(arr.length).toBe(5);
      expect(String.fromCharCode(...arr)).toBe('Hello');
    });
  });

  describe('parse (dispatch)', () => {
    it('should reject unsupported formats', async () => {
      await expect(P.parse({ ext: '.xyz', data: 'test' }))
        .rejects.toThrow('Unsupported file format');
    });
  });
});

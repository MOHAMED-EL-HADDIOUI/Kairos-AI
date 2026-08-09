// CVGenie - CV Parser (PDF, Markdown, JSON Resume, DOCX)
const CVParser = {
  /**
   * Parse a CV file into text
   * @param {{ path: string, name: string, ext: string, data: string }} file
   * @returns {Promise<string>}
   */
  async parse(file) {
    switch (file.ext) {
      case '.pdf':
        return this.parsePDF(file.data);
      case '.md':
        return this.parseMarkdown(file.data);
      case '.json':
        return this.parseJSONResume(file.data);
      case '.docx':
        return this.parseDOCX(file.data);
      default:
        throw new Error(`Unsupported file format: ${file.ext}`);
    }
  },

  /**
   * Parse PDF using pdf.js (loaded via script tag)
   */
  async parsePDF(base64Data) {
    if (typeof pdfjsLib === 'undefined') {
      return this.fallbackExtract(base64Data);
    }

    try {
      // Worker path is set in pdf-loader.js
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/vendor/pdf.worker.min.mjs';
      }
      const binaryData = this.base64ToUint8Array(base64Data);
      const pdf = await pdfjsLib.getDocument({ data: binaryData, useWorkerFetch: true }).promise;

      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item) => item.str).join(' ');
        fullText += pageText + '\n\n';
      }

      return fullText.trim();
    } catch (e) {
      console.warn('pdf.js parsing failed, using fallback:', e.message);
      return this.fallbackExtract(base64Data);
    }
  },

  /**
   * Fallback: decode base64 and try to extract readable text
   */
  fallbackExtract(base64Data) {
    try {
      const binary = atob(base64Data);
      // Filter printable ASCII and common UTF-8
      let text = '';
      for (let i = 0; i < binary.length; i++) {
        const code = binary.charCodeAt(i);
        if ((code >= 32 && code < 127) || code === 10 || code === 13 || code === 9) {
          text += binary[i];
        } else if (code >= 192) {
          // Skip UTF-8 continuation bytes
          text += ' ';
        }
      }
      // Clean up: collapse whitespace, try to extract meaningful text
      return text
        .replace(/\s+/g, ' ')
        .replace(/\s{3,}/g, '\n\n')
        .trim();
    } catch {
      return '[Could not extract text from PDF. Please try uploading as Markdown or JSON.]';
    }
  },

  base64ToUint8Array(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  },

  /**
   * Parse Markdown CV
   */
  parseMarkdown(mdText) {
    // Strip markdown syntax but preserve structure
    const text = mdText
      .replace(/^#{1,6}\s+/gm, '') // Remove headings
      .replace(/\*\*(.+?)\*\*/g, '$1') // Bold
      .replace(/\*(.+?)\*/g, '$1') // Italic
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Links
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '') // Images
      .replace(/`{1,3}[^`]*`{1,3}/g, '') // Code
      .replace(/^[-*+]\s+/gm, '• ') // Bullet points
      .replace(/^\d+\.\s+/gm, '') // Numbered lists
      .replace(/^>\s+/gm, '') // Blockquotes
      .replace(/---+/g, '') // Horizontal rules
      .trim();

    return text;
  },

  /**
   * Parse JSON Resume format (https://jsonresume.org/)
   */
  parseJSONResume(jsonText) {
    try {
      const resume = JSON.parse(jsonText);
      const lines = [];

      // Basics
      if (resume.basics) {
        const b = resume.basics;
        lines.push(`${b.name || ''}`);
        if (b.email) lines.push(`Email: ${b.email}`);
        if (b.phone) lines.push(`Phone: ${b.phone}`);
        if (b.url) lines.push(`Website: ${b.url}`);
        if (b.location) {
          const loc = [b.location.city, b.location.region, b.location.countryCode]
            .filter(Boolean)
            .join(', ');
          if (loc) lines.push(`Location: ${loc}`);
        }
        if (b.summary) lines.push(`\nSummary: ${b.summary}`);
        lines.push('');
      }

      // Skills
      if (resume.skills?.length) {
        lines.push('## Skills');
        for (const skill of resume.skills) {
          const keywords = skill.keywords?.join(', ') || '';
          lines.push(`- ${skill.name}${keywords ? ': ' + keywords : ''}`);
        }
        lines.push('');
      }

      // Work
      if (resume.work?.length) {
        lines.push('## Experience');
        for (const w of resume.work) {
          lines.push(`${w.position} at ${w.company} (${w.startDate} - ${w.endDate || 'Present'})`);
          if (w.summary) lines.push(`  ${w.summary}`);
          if (w.highlights?.length) {
            for (const h of w.highlights) lines.push(`  • ${h}`);
          }
        }
        lines.push('');
      }

      // Education
      if (resume.education?.length) {
        lines.push('## Education');
        for (const e of resume.education) {
          lines.push(
            `${e.studyType} in ${e.area} - ${e.institution} (${e.startDate} - ${e.endDate || 'Present'})`
          );
        }
        lines.push('');
      }

      // Projects
      if (resume.projects?.length) {
        lines.push('## Projects');
        for (const p of resume.projects) {
          lines.push(`${p.name}${p.url ? ' (' + p.url + ')' : ''}`);
          if (p.description) lines.push(`  ${p.description}`);
        }
        lines.push('');
      }

      // Certificates
      if (resume.certificates?.length) {
        lines.push('## Certifications');
        for (const c of resume.certificates) {
          lines.push(`${c.name} - ${c.issuer} (${c.date})`);
        }
        lines.push('');
      }

      // Languages
      if (resume.languages?.length) {
        lines.push('## Languages');
        for (const l of resume.languages) {
          lines.push(`${l.language}: ${l.fluency}`);
        }
      }

      return lines.join('\n').trim();
    } catch (e) {
      throw new Error(`Invalid JSON Resume format: ${e.message}`, { cause: e });
    }
  },

  /**
   * Parse DOCX using mammoth.js (loaded via script tag)
   */
  async parseDOCX(base64Data) {
    if (typeof mammoth === 'undefined') {
      throw new Error('DOCX parser not available. Please convert to PDF or Markdown first.');
    }

    try {
      const binary = this.base64ToUint8Array(base64Data);
      const result = await mammoth.extractRawText({ arrayBuffer: binary.buffer });
      return result.value.trim();
    } catch (e) {
      throw new Error(`DOCX parsing failed: ${e.message}`, { cause: e });
    }
  },
};

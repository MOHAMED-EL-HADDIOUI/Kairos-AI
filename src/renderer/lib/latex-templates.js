// CVGenie - LaTeX Template Library
const LaTeXTemplates = {
  getPreamble(style, lang) {
    const color = this._getColorScheme(style);
    const langMap = { en: 'english', fr: 'french', es: 'spanish', de: 'ngerman' };
    const babelLang = langMap[lang] || 'english';

    return `\\documentclass[11pt,a4paper,sans]{moderncv}
\\usepackage{lmodern}

% ─── Packages ──────────────────────────────────────
\\usepackage[${babelLang}]{babel}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[scale=0.75]{geometry}
\\usepackage[hidelinks]{hyperref}
\\usepackage{xcolor}
\\usepackage{tabularx}
\\usepackage{enumitem}

% ─── Color Theme ───────────────────────────────────
\\definecolor{primary}{HTML}{${color.primary}}
\\definecolor{secondary}{HTML}{${color.secondary}}
\\definecolor{accent}{HTML}{${color.accent}}
\\definecolor{textcolor}{HTML}{${color.text}}

% ─── Style ─────────────────────────────────────────
\\moderncvstyle{${style.replace('moderncv-', '')}}
\\moderncvcolor{blue}
\\renewcommand*{\\namefont}{\\fontsize{24}{28}\\mdseries\\upshape}
\\renewcommand*{\\titlefont}{\\fontsize{14}{18}\\mdseries\\itshape}
\\renewcommand*{\\addressfont}{\\fontsize{10}{12}\\mdseries\\itshape}
\\renewcommand*{\\sectionfont}{\\fontsize{13}{15}\\mdseries\\upshape\\color{primary}}

% ─── Page Layout ───────────────────────────────────
\\AtBeginDocument{\\recomputelengths}
\\setlength{\\hintscolumnwidth}{2.5cm}

% ─── Bullet list style ─────────────────────────────
\\setlist[itemize]{leftmargin=*,itemsep=2pt,topsep=2pt}`;
  },

  getPersonalData(name, title, email, phone, linkedin, github, location, hasPhoto = false) {
    const lines = [];
    if (name)
      lines.push(
        `\\name{${this._escape(name.split(' ').slice(0, -1).join(' '))}}{${this._escape(name.split(' ').slice(-1)[0] || '')}}`
      );
    if (title) lines.push(`\\title{${this._escape(title)}}`);
    if (hasPhoto) lines.push(`\\photo[64pt][0.4pt]{profile_photo}`);
    if (email) lines.push(`\\email{${this._escape(email)}}`);
    if (phone) lines.push(`\\phone[mobile]{${this._escape(phone)}}`);
    if (linkedin)
      lines.push(
        `\\social[linkedin]{${this._escape(linkedin.replace('https://linkedin.com/in/', '').replace('https://www.linkedin.com/in/', ''))}}`
      );
    if (github)
      lines.push(`\\social[github]{${this._escape(github.replace('https://github.com/', ''))}}`);
    if (location) lines.push(`\\address{${this._escape(location)}}`);
    return lines.join('\n');
  },

  wrapDocument(body, preamble, personalData) {
    return `${preamble}

\\begin{document}

${personalData}

\\makecvtitle

${body}

\\end{document}`;
  },

  validateLatex(latex) {
    const errors = [];
    if (!latex || typeof latex !== 'string') {
      return { valid: false, errors: ['Empty or invalid LaTeX input'] };
    }

    const trimmed = latex.trim();
    if (!trimmed.includes('\\documentclass')) {
      errors.push('Missing \\documentclass');
    }
    if (!trimmed.includes('\\begin{document}')) {
      errors.push('Missing \\begin{document}');
    }
    if (!trimmed.includes('\\end{document}')) {
      errors.push('Missing \\end{document}');
    }

    const begins = (trimmed.match(/\\begin\{([^}]+)\}/g) || []).length;
    const ends = (trimmed.match(/\\end\{([^}]+)\}/g) || []).length;
    if (begins !== ends) {
      errors.push(`Mismatched environments: ${begins} \\begin vs ${ends} \\end`);
    }

    return { valid: errors.length === 0, errors };
  },

  fixCommonIssues(latex, options = {}) {
    let result = latex.replace(/\r\n/g, '\n');

    // Remove duplicate \usepackage{fontawesome5} if moderncv is used (moderncv already loads fontawesome5/6)
    if (result.includes('moderncv')) {
      result = result.replace(/\\usepackage(\[[^\]]*\])?\{fontawesome5?\}/g, '');
    }

    // Ensure lmodern is present for scalable fonts with microtype/moderncv
    if (!result.includes('lmodern') && result.includes('\\documentclass')) {
      result = result.replace(/(\\documentclass[^\n]*\n)/, '$1\\usepackage{lmodern}\n');
    }

    // Photo handling
    if (options.hasPhoto) {
      if (!result.includes('\\photo')) {
        if (result.includes('\\name')) {
          result = result.replace(
            /(\\name\{[^}]*\}\{[^}]*\})/,
            '$1\n\\photo[64pt][0.4pt]{profile_photo}'
          );
        } else if (result.includes('\\begin{document}')) {
          result = result.replace(
            /(\\begin\{document\})/,
            '\\photo[64pt][0.4pt]{profile_photo}\n$1'
          );
        }
      }
    } else if (options.hasPhoto === false) {
      result = result.replace(/\\photo(\[[^\]]*\])*\{[^}]*\}/g, '');
    }

    if (!result.includes('\\end{document}')) {
      result += '\n\\end{document}';
    }

    const dcIdx = result.indexOf('\\documentclass');
    if (dcIdx > 0) {
      result = result.substring(dcIdx);
    }

    result = result.replace(/^```(?:latex|tex)?\s*\n?/gm, '');
    result = result.replace(/\n?```\s*$/gm, '');

    const parts = result.split('\\end{document}');
    const beforeLast = parts.slice(0, -1).join('\\end{document}');
    result = beforeLast + '\n\\end{document}';

    result = result.replace(/(\\end\{document\})[\s\S]*$/, '$1\n');

    return result.trim();
  },

  _getColorScheme(style) {
    const schemes = {
      'moderncv-banking': {
        primary: '1a56db',
        secondary: '1e40af',
        accent: '3b82f6',
        text: '1f2937',
      },
      'moderncv-classic': {
        primary: '059669',
        secondary: '047857',
        accent: '10b981',
        text: '1f2937',
      },
      'moderncv-casual': {
        primary: '7c3aed',
        secondary: '6d28d9',
        accent: '8b5cf6',
        text: '1f2937',
      },
      'moderncv-oldstyle': {
        primary: '1e293b',
        secondary: '334155',
        accent: '475569',
        text: '0f172a',
      },
      'moderncv-fancy': {
        primary: '0f766e',
        secondary: '115e59',
        accent: '14b8a6',
        text: '1f2937',
      },
    };
    return schemes[style] || schemes['moderncv-banking'];
  },

  _escape(text) {
    if (!text) return '';
    return text
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/[&%$#_{}]/g, '\\$&')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\textasciicircum{}');
  },
};

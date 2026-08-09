// CVGenie - LaTeX Template Library
const LaTeXTemplates = {
  getPreamble(style, lang) {
    const color = this._getColorScheme(style);
    const langMap = { en: 'english', fr: 'french', es: 'spanish', de: 'ngerman' };
    const babelLang = langMap[lang] || 'english';
    const cvStyle = style.replace('moderncv-', '');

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
\\moderncvstyle{${cvStyle}}
\\moderncvcolor{blue}

% Force lmodern fonts — prevents 'ec-qplr not found' MiKTeX error caused by
% moderncv-banking/classic loading tgpagella (TeX Gyre Pagella) which requires
% EC bitmap fonts not always present in MiKTeX installations.
\\renewcommand{\\rmdefault}{lmr}
\\renewcommand{\\sfdefault}{lmss}
\\renewcommand{\\ttdefault}{lmtt}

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

% Fix font expansion error with lmodern + moderncv + fontawesome6
\\microtypesetup{expansion=false}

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

    // ── 1. Fix old-style \linkedin{} → \social[linkedin]{} ─────────────
    // moderncv v2.6+ removed \linkedin, \github, \homepage standalone commands.
    result = result.replace(/\\linkedin\s*\{([^}]*)\}/g, '\\social[linkedin]{$1}');
    result = result.replace(/\\github\s*\{([^}]*)\}/g, '\\social[github]{$1}');
    result = result.replace(/\\homepage\s*\{([^}]*)\}/g, '\\social[url]{$1}');

    // ── 1b. Fix 'ec-qplr not found' — moderncv-banking/classic load tgpagella ─
    // tgpagella switches the rm font to TeX Gyre Pagella (ec-qplr) which MiKTeX
    // may not have as a Type1/OTF font. Override all font families back to lmodern.
    if (result.includes('moderncv') && !result.includes('\\renewcommand{\\rmdefault}{lmr}')) {
      // Inject after \moderncvcolor if present, else after \moderncvstyle
      const colorMatch = result.match(/\\moderncvcolor\{[^}]*\}/);
      const styleMatch = result.match(/\\moderncvstyle\{[^}]*\}/);
      const insertAfter = colorMatch ? colorMatch[0] : styleMatch ? styleMatch[0] : null;
      if (insertAfter) {
        const fontOverride =
          '\n% lmodern font override (prevents ec-qplr/tgpagella MiKTeX error)\n' +
          '\\renewcommand{\\rmdefault}{lmr}\n' +
          '\\renewcommand{\\sfdefault}{lmss}\n' +
          '\\renewcommand{\\ttdefault}{lmtt}';
        result = result.replace(insertAfter, insertAfter + fontOverride);
      }
    }

    // ── 2. Remove duplicate \social entries if AI regenerated them ──────
    // Keep only first occurrence of each social type
    // Use a hardcoded allowlist to prevent ReDoS via user-controlled RegExp input
    const ALLOWED_SOCIAL_TYPES = Object.freeze(['linkedin', 'github', 'url', 'twitter']);
    for (const type of ALLOWED_SOCIAL_TYPES) {
      // Escape the type value for safe use in RegExp (defense-in-depth)
      const escapedType = type.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(
        `(\\\\social\\[${escapedType}\\]\\{[^}]*\\})([\\s\\S]*?)\\\\social\\[${escapedType}\\]\\{[^}]*\\}`,
        'g'
      );
      result = result.replace(pattern, '$1$2');
    }

    // ── 3. Remove duplicate \usepackage{fontawesome*} ─────────────────
    // moderncv v2.6 already bundles fontawesome6 internally
    if (result.includes('moderncv')) {
      result = result.replace(/\\usepackage(\[[^\]]*\])?\{fontawesome[56]?\}/g, '');
      result = result.replace(/\\usepackage(\[[^\]]*\])?\{fontspec\}/g, '');
    }

    // ── 4. Fix font expansion error ────────────────────────────────────
    // microtype with lmodern needs explicit fix for scalable fonts
    // Ensure lmodern is ALWAYS loaded right after \documentclass
    if (!result.includes('\\usepackage{lmodern}') && result.includes('\\documentclass')) {
      result = result.replace(/(\\documentclass[^\n]*\n)/, '$1\\usepackage{lmodern}\n');
    }
    // If microtype is present without fixltx2e, suppress font expansion warnings
    if (result.includes('microtype') && !result.includes('expansion=false')) {
      result = result.replace(
        /\\usepackage(\[[^\]]*\])?\{microtype\}/g,
        '\\usepackage[expansion=false]{microtype}'
      );
    }
    // If microtype is NOT present but moderncv is, disable it (moderncv loads it internally)
    // by injecting \microtypesetup after the preamble packages
    if (result.includes('moderncv') && !result.includes('microtypesetup')) {
      result = result.replace(/(\\begin\{document\})/, '\\microtypesetup{expansion=false}\n$1');
    }

    // ── 5. Photo handling ───────────────────────────────────────────────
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

    // ── 6. Ensure \end{document} is present ────────────────────────────
    if (!result.includes('\\end{document}')) {
      result += '\n\\end{document}';
    }

    // ── 7. Strip \documentclass if double-prefixed by AI ───────────────
    const dcIdx = result.indexOf('\\documentclass');
    if (dcIdx > 0) {
      result = result.substring(dcIdx);
    }

    // ── 8. Strip markdown code fences (if AI wrapped in ```latex) ──────
    result = result.replace(/^```(?:latex|tex)?\s*\n?/gm, '');
    result = result.replace(/\n?```\s*$/gm, '');

    // ── 9. Ensure only one \end{document} at end ───────────────────────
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

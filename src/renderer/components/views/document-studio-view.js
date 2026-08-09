// Kairos AI — Document Studio View v1.0
// Universal document suite for 15+ professional document types with multi-format export.
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
/* global Store, NIMClientWrapper, Blob, URL, KairosIcons */

const DocumentStudioView = (() => {
  let _activeDocType = 'resume';
  let _streaming = false;
  let _generatedContent = '';

  const DOC_TYPES = [
    {
      id: 'resume',
      name: 'Executive Resume',
      icon: 'document',
      category: 'Career',
      desc: 'ATS-tailored LaTeX / MD resume',
    },
    {
      id: 'cover-letter',
      name: 'Cover Letter',
      icon: 'mail',
      category: 'Career',
      desc: 'Personalized application cover letter',
    },
    {
      id: 'portfolio',
      name: 'Developer Portfolio',
      icon: 'palette',
      category: 'Career',
      desc: 'Project case study & showcase',
    },
    {
      id: 'linkedin',
      name: 'LinkedIn Profile',
      icon: 'link',
      category: 'Career',
      desc: 'Headline & About section optimization',
    },
    {
      id: 'rec-letter',
      name: 'Recommendation Letter',
      icon: 'scroll',
      category: 'Career',
      desc: 'Professional endorsement draft',
    },
    {
      id: 'motivation',
      name: 'Motivation Letter',
      icon: 'target',
      category: 'Career',
      desc: 'Academic / Fellowship statement',
    },
    {
      id: 'proposal',
      name: 'Project Proposal',
      icon: 'briefcase',
      category: 'Business',
      desc: 'Client proposal & deliverables scope',
    },
    {
      id: 'business-plan',
      name: 'Business Plan',
      icon: 'chart',
      category: 'Business',
      desc: 'Executive summary & market strategy',
    },
    {
      id: 'tech-doc',
      name: 'Technical Spec',
      icon: 'settings',
      category: 'Engineering',
      desc: 'Architecture & technical design doc',
    },
    {
      id: 'api-doc',
      name: 'API Reference',
      icon: 'plug',
      category: 'Engineering',
      desc: 'Endpoint schemas & code examples',
    },
    {
      id: 'readme',
      name: 'GitHub README',
      icon: 'github',
      category: 'Engineering',
      desc: 'Open-source project README.md',
    },
    {
      id: 'presentation',
      name: 'Slide Presentation',
      icon: 'monitor',
      category: 'Business',
      desc: 'Markdown / Marp slide outline',
    },
    {
      id: 'meeting-notes',
      name: 'Meeting Notes',
      icon: 'edit',
      category: 'Productivity',
      desc: 'Structured summary & action items',
    },
    {
      id: 'reports',
      name: 'Status Report',
      icon: 'trendUp',
      category: 'Productivity',
      desc: 'Weekly progress & KPI summary',
    },
  ];

  function render(container) {
    container.innerHTML = `
      <div class="doc-studio-layout" style="display: grid; grid-template-columns: 280px 1fr; height: 100%; gap: var(--sp-4); padding: var(--sp-4);">
        <!-- Document Type Selector Sidebar -->
        <aside class="doc-type-sidebar" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3); overflow-y: auto;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3);">
            <h3 style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t2);">Document Studio</h3>
            <span class="badge-count" style="background: var(--k-violet-dim); color: var(--k-violet-light); padding: 2px 6px; border-radius: var(--r-full); font-size: 10px;">${DOC_TYPES.length} Types</span>
          </div>

          <div class="doc-type-list" style="display: flex; flex-direction: column; gap: var(--sp-2);">
            ${DOC_TYPES.map(
              (dt) => `
              <div class="doc-type-item ${dt.id === _activeDocType ? 'active' : ''}" data-doc-type="${dt.id}" style="display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: var(--r-md); cursor: pointer; background: ${dt.id === _activeDocType ? 'var(--k-s3)' : 'transparent'}; border: 1px solid ${dt.id === _activeDocType ? 'var(--k-violet)' : 'transparent'}; transition: all 0.15s ease;">
                <span class="doc-type-icon">${KairosIcons.get(dt.icon, 18)}</span>
                <div style="flex: 1; overflow: hidden;">
                  <div style="font-weight: var(--fw-semi); font-size: var(--text-sm); color: var(--k-t1);">${dt.name}</div>
                  <div style="font-size: var(--text-2xs); color: var(--k-t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${dt.desc}</div>
                </div>
              </div>
            `
            ).join('')}
          </div>
        </aside>

        <!-- Generation Studio Workspace -->
        <main class="doc-studio-workspace" style="display: grid; grid-template-columns: 360px 1fr; gap: var(--sp-4); height: 100%;">
          <!-- Form Inputs -->
          <section class="doc-form-panel" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); display: flex; flex-direction: column; gap: var(--sp-3); overflow-y: auto;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="doc-active-icon">${KairosIcons.get(getActiveDocType().icon, 24)}</span>
              <div>
                <h2 style="font-size: var(--text-md); font-weight: var(--fw-bold);">${getActiveDocType().name}</h2>
                <p style="font-size: var(--text-2xs); color: var(--k-t3);">${getActiveDocType().desc}</p>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: var(--text-xs); color: var(--k-t2); font-weight: var(--fw-medium);">Document Title / Target</label>
              <input id="ds-title" class="form-input" placeholder="e.g. Senior AI Engineer Resume / Q3 System Architecture" style="width: 100%; padding: 8px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1);" />
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: var(--text-xs); color: var(--k-t2); font-weight: var(--fw-medium);">Context & Core Details</label>
              <textarea id="ds-context" class="form-input" rows="6" placeholder="Paste requirements, outline points, or key inputs..." style="width: 100%; padding: 8px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); resize: vertical;"></textarea>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: var(--text-xs); color: var(--k-t2); font-weight: var(--fw-medium);">Target Tone & Format</label>
              <select id="ds-format" class="form-input" style="width: 100%; padding: 8px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1);">
                <option value="markdown">Markdown (.md)</option>
                <option value="latex">LaTeX Code (.tex)</option>
                <option value="plain">Plain Text (.txt)</option>
                <option value="html">HTML Output (.html)</option>
              </select>
            </div>

            <button class="btn-hub-action" id="btn-ds-generate" style="margin-top: auto; padding: 10px; background: linear-gradient(135deg, var(--k-violet) 0%, var(--k-gold) 100%); color: #fff; font-weight: var(--fw-semi); border: none; border-radius: var(--r-md); cursor: pointer;">
              ${KairosIcons.get('sparkle', 14)} Generate ${getActiveDocType().name}
            </button>
          </section>

          <!-- Output Preview & Export -->
          <section class="doc-output-panel" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); display: flex; flex-direction: column;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3); border-bottom: 1px solid var(--k-border); padding-bottom: var(--sp-2);">
              <span style="font-size: var(--text-xs); font-weight: var(--fw-semi); color: var(--k-t3);">Live Studio Preview</span>
              <div style="display: flex; gap: 8px;">
                <button class="btn-contact-action" id="btn-ds-copy" style="padding: 4px 10px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); cursor: pointer;">${KairosIcons.get('clipboard', 13)} Copy</button>
                <button class="btn-contact-action" id="btn-ds-download" style="padding: 4px 10px; background: var(--k-violet-dim); border: 1px solid var(--k-violet); border-radius: var(--r-sm); color: var(--k-violet-light); cursor: pointer;">${KairosIcons.get('download', 13)} Export File</button>
              </div>
            </div>

            <div class="doc-output-body" id="ds-output-body" style="flex: 1; overflow-y: auto; background: var(--k-s2); padding: var(--sp-3); border-radius: var(--r-sm); font-family: var(--font-mono); font-size: var(--text-xs); line-height: 1.6; color: var(--k-t1); white-space: pre-wrap;">
              ${_generatedContent ? escapeHtml(_generatedContent) : `Select a document type, enter your details, and click Generate.`}
            </div>
          </section>
        </main>
      </div>
    `;

    bindEvents(container);
  }

  function getActiveDocType() {
    return DOC_TYPES.find((d) => d.id === _activeDocType) || DOC_TYPES[0];
  }

  function bindEvents(container) {
    container.querySelectorAll('[data-doc-type]').forEach((item) => {
      item.addEventListener('click', () => {
        _activeDocType = item.dataset.docType;
        render(container);
      });
    });

    const btnGen = container.querySelector('#btn-ds-generate');
    if (btnGen) btnGen.addEventListener('click', () => generateDoc(container));

    const btnCopy = container.querySelector('#btn-ds-copy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (_generatedContent) {
          navigator.clipboard.writeText(_generatedContent);
          showToast('Copied document content to clipboard!', 'success');
        }
      });
    }

    const btnDownload = container.querySelector('#btn-ds-download');
    if (btnDownload) {
      btnDownload.addEventListener('click', () => {
        if (!_generatedContent) return;
        const fmt = container.querySelector('#ds-format')?.value || 'markdown';
        const ext = fmt === 'latex' ? 'tex' : fmt === 'html' ? 'html' : 'md';
        const blob = new Blob([_generatedContent], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${_activeDocType}_${Date.now()}.${ext}`;
        a.click();
      });
    }
  }

  async function generateDoc(container) {
    if (_streaming) return;
    const title = (container.querySelector('#ds-title')?.value || '').trim();
    const context = (container.querySelector('#ds-context')?.value || '').trim();
    const format = container.querySelector('#ds-format')?.value || 'markdown';

    const settings = Store.getSettings();
    if (!settings.apiKey) {
      showToast('API Key required in Settings.', 'warning');
      return;
    }

    const dt = getActiveDocType();
    const prompt = `Write a comprehensive, professional ${dt.name} in ${format} format.
Target Title: ${title || 'Not specified'}
Context Details:
${context || 'General professional standard.'}

Instructions:
- Write clean, complete content with proper headers and structure.
- Do NOT use dummy placeholders like [Insert Name]. Craft a complete high-impact draft.`;

    const body = container.querySelector('#ds-output-body');
    if (body) body.textContent = 'Generating document…';

    _streaming = true;
    _generatedContent = '';

    try {
      // Routed through the wrapper so this path is rate-limited, budget-checked
      // and cost-tracked like every other inference call.
      await NIMClientWrapper.streamChat(
        'documentStudio',
        {
          model: settings.model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.4,
          apiKey: settings.apiKey,
        },
        (token) => {
          _generatedContent += token;
          if (body) body.textContent = _generatedContent;
        }
      );
    } catch (e) {
      showToast(`Error: ${e.message}`, 'error');
      if (body && !_generatedContent) body.textContent = `Error: ${e.message}`;
    } finally {
      _streaming = false;
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function showToast(msg, type) {
    const tc = document.querySelector('#toast-container');
    if (!tc) return;
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.textContent = msg;
    tc.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  return { render };
})();

if (typeof window !== 'undefined') {
  window.DocumentStudioView = DocumentStudioView;
}
if (typeof module !== 'undefined') {
  module.exports = DocumentStudioView;
}

// Kairos AI — Document Studio View v1.0
// Universal document suite for 15+ professional document types with multi-format export.
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
/* global Store, NIMClientWrapper, Blob, URL, KairosIcons */

const DocumentStudioView = (() => {
  let _activeDocType = 'resume';
  let _streaming = false;
  let _generatedContent = '';

  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  const DOC_TYPES = [
    {
      id: 'resume',
      name: t('documentStudio.docNameResume'),
      icon: 'document',
      category: 'Career',
      desc: t('documentStudio.docDescResume'),
    },
    {
      id: 'cover-letter',
      name: t('documentStudio.docNameCoverLetter'),
      icon: 'mail',
      category: 'Career',
      desc: t('documentStudio.docDescCoverLetter'),
    },
    {
      id: 'portfolio',
      name: t('documentStudio.docNamePortfolio'),
      icon: 'palette',
      category: 'Career',
      desc: t('documentStudio.docDescPortfolio'),
    },
    {
      id: 'linkedin',
      name: t('documentStudio.docNameLinkedin'),
      icon: 'link',
      category: 'Career',
      desc: t('documentStudio.docDescLinkedin'),
    },
    {
      id: 'rec-letter',
      name: t('documentStudio.docNameRecLetter'),
      icon: 'scroll',
      category: 'Career',
      desc: t('documentStudio.docDescRecLetter'),
    },
    {
      id: 'motivation',
      name: t('documentStudio.docNameMotivation'),
      icon: 'target',
      category: 'Career',
      desc: t('documentStudio.docDescMotivation'),
    },
    {
      id: 'proposal',
      name: t('documentStudio.docNameProposal'),
      icon: 'briefcase',
      category: 'Business',
      desc: t('documentStudio.docDescProposal'),
    },
    {
      id: 'business-plan',
      name: t('documentStudio.docNameBusinessPlan'),
      icon: 'chart',
      category: 'Business',
      desc: t('documentStudio.docDescBusinessPlan'),
    },
    {
      id: 'tech-doc',
      name: t('documentStudio.docNameTechDoc'),
      icon: 'settings',
      category: 'Engineering',
      desc: t('documentStudio.docDescTechDoc'),
    },
    {
      id: 'api-doc',
      name: t('documentStudio.docNameApiDoc'),
      icon: 'plug',
      category: 'Engineering',
      desc: t('documentStudio.docDescApiDoc'),
    },
    {
      id: 'readme',
      name: t('documentStudio.docNameReadme'),
      icon: 'github',
      category: 'Engineering',
      desc: t('documentStudio.docDescReadme'),
    },
    {
      id: 'presentation',
      name: t('documentStudio.docNamePresentation'),
      icon: 'monitor',
      category: 'Business',
      desc: t('documentStudio.docDescPresentation'),
    },
    {
      id: 'meeting-notes',
      name: t('documentStudio.docNameMeetingNotes'),
      icon: 'edit',
      category: 'Productivity',
      desc: t('documentStudio.docDescMeetingNotes'),
    },
    {
      id: 'reports',
      name: t('documentStudio.docNameReports'),
      icon: 'trendUp',
      category: 'Productivity',
      desc: t('documentStudio.docDescReports'),
    },
  ];

  function render(container) {
    container.innerHTML = `
      <div class="doc-studio-layout" style="display: grid; grid-template-columns: 280px 1fr; height: 100%; gap: var(--sp-4); padding: var(--sp-4);">
        <!-- Document Type Selector Sidebar -->
        <aside class="doc-type-sidebar" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3); overflow-y: auto;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3);">
            <h3 style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t2);">${t('documentStudio.title')}</h3>
            <span class="badge-count" style="background: var(--k-violet-dim); color: var(--k-violet-light); padding: 2px 6px; border-radius: var(--r-full); font-size: 10px;">${t('documentStudio.typesCount').replace('{n}', DOC_TYPES.length)}</span>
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
              <label class="form-label" style="font-size: var(--text-xs); color: var(--k-t2); font-weight: var(--fw-medium);">${t('documentStudio.labelTitle')}</label>
              <input id="ds-title" class="form-input" placeholder="${t('documentStudio.phTitle')}" style="width: 100%; padding: 8px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1);" />
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: var(--text-xs); color: var(--k-t2); font-weight: var(--fw-medium);">${t('documentStudio.labelContext')}</label>
              <textarea id="ds-context" class="form-input" rows="6" placeholder="${t('documentStudio.phContext')}" style="width: 100%; padding: 8px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); resize: vertical;"></textarea>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: var(--text-xs); color: var(--k-t2); font-weight: var(--fw-medium);">${t('documentStudio.labelFormat')}</label>
              <select id="ds-format" class="form-input" style="width: 100%; padding: 8px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1);">
                <option value="markdown">${t('documentStudio.fmtMarkdown')}</option>
                <option value="latex">${t('documentStudio.fmtLatex')}</option>
                <option value="plain">${t('documentStudio.fmtPlain')}</option>
                <option value="html">${t('documentStudio.fmtHtml')}</option>
              </select>
            </div>

            <button class="btn-hub-action" id="btn-ds-generate" style="margin-top: auto; padding: 10px; background: linear-gradient(135deg, var(--k-violet) 0%, var(--k-gold) 100%); color: #fff; font-weight: var(--fw-semi); border: none; border-radius: var(--r-md); cursor: pointer;">
              ${KairosIcons.get('sparkle', 14)} ${t('documentStudio.genBtn').replace('{n}', getActiveDocType().name)}
            </button>
          </section>

          <!-- Output Preview & Export -->
          <section class="doc-output-panel" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); display: flex; flex-direction: column;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3); border-bottom: 1px solid var(--k-border); padding-bottom: var(--sp-2);">
              <span style="font-size: var(--text-xs); font-weight: var(--fw-semi); color: var(--k-t3);">${t('documentStudio.previewLabel')}</span>
              <div style="display: flex; gap: 8px;">
                <button class="btn-contact-action" id="btn-ds-copy" style="padding: 4px 10px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); cursor: pointer;">${KairosIcons.get('clipboard', 13)} ${t('documentStudio.copyBtn')}</button>
                <button class="btn-contact-action" id="btn-ds-download" style="padding: 4px 10px; background: var(--k-violet-dim); border: 1px solid var(--k-violet); border-radius: var(--r-sm); color: var(--k-violet-light); cursor: pointer;">${KairosIcons.get('download', 13)} ${t('documentStudio.exportBtn')}</button>
              </div>
            </div>

            <div class="doc-output-body" id="ds-output-body" style="flex: 1; overflow-y: auto; background: var(--k-s2); padding: var(--sp-3); border-radius: var(--r-sm); font-family: var(--font-mono); font-size: var(--text-xs); line-height: 1.6; color: var(--k-t1); white-space: pre-wrap;">
              ${_generatedContent ? escapeHtml(_generatedContent) : `${t('documentStudio.emptyHint')}`}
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
          showToast(t('documentStudio.toastCopied'), 'success');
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
      showToast(t('documentStudio.toastApiKey'), 'warning');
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
    if (body) body.textContent = t('documentStudio.generating');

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
      showToast(`${t('documentStudio.toastError')}: ${e.message}`, 'error');
      if (body && !_generatedContent) body.textContent = `${t('documentStudio.toastError')}: ${e.message}`;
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

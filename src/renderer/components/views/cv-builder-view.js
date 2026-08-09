// Kairos AI — Resume & Cover Letter Builder View (Modernized v3.0)
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
window.KairosCvBuilderView = {
  render(container, state, _onNavigate) {
    container.innerHTML = `
      <div class="view-container cv-builder-layout">
        <!-- Input & Controls Panel -->
        <aside class="cv-controls-panel glass-card">
          <div class="panel-section-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
            Candidate Profile & Job Context
          </div>

          <!-- Upload Dropzone -->
          <div id="builder-upload-zone" class="upload-zone ${state.cvFile ? 'has-file' : ''}" role="button" tabindex="0" aria-label="Upload CV or Resume">
            <div class="upload-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
            </div>
            <div class="upload-title">${state.cvFile ? this._escape(state.cvFile.name) : 'Upload existing CV / Resume'}</div>
            <div class="upload-hint">Supports PDF, DOCX, MD, JSON Resume</div>
            <div class="upload-formats">
              <span class="format-badge">PDF</span>
              <span class="format-badge">DOCX</span>
              <span class="format-badge">MD</span>
              <span class="format-badge">JSON</span>
            </div>
          </div>

          <!-- CV Status Card (when file uploaded) -->
          ${
            state.cvFile
              ? `
          <div class="cv-status-card">
            <div class="cv-status-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <div class="cv-status-info">
              <div class="cv-filename">${this._escape(state.cvFile.name)}</div>
              <div class="cv-status-label">Ready to generate tailored resume</div>
            </div>
            <button class="btn-remove-cv" id="btn-builder-remove-cv" aria-label="Remove CV">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
          `
              : ''
          }

          <!-- Job Form -->
          <div class="form-group" style="margin-top:var(--sp-5)">
            <label class="input-label" for="builder-job-title">Target Job Title</label>
            <input type="text" id="builder-job-title" class="text-input input-enhanced" placeholder="e.g. Senior Software Engineer" value="${this._escape(state.jobTitle || '')}" />
          </div>

          <div class="form-group">
            <label class="input-label" for="builder-job-desc">Job Description</label>
            <textarea id="builder-job-desc" class="text-input input-enhanced" rows="6" placeholder="Paste the full job description here...">${this._escape(state.jobDescription || '')}</textarea>
            <div class="setting-hint" style="display: flex; justify-content: space-between;">
              <span>Character count: <span id="job-desc-count">${(state.jobDescription || '').length}</span> / 8000</span>
            </div>
          </div>

          <!-- Generate CTA -->
          <button class="btn btn-generate" id="btn-builder-generate" ${state.cvFile && state.jobDescription ? '' : 'disabled'}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 2L2 7l10 5 10-5-10-5z"/>
              <path d="M2 17l10 5 10-5"/>
              <path d="M2 12l10 5 10-5"/>
            </svg>
            Generate Tailored Resume with AI
          </button>

          <!-- Divider -->
          <div class="panel-divider"></div>

          <!-- Styling & Template Config -->
          <div class="panel-section-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <path d="M3 9h18"/>
              <path d="M9 21V9"/>
            </svg>
            LaTeX Template & Photo
          </div>

          <div class="form-group">
            <label class="input-label" for="builder-template">ModernCV Style</label>
            <select id="builder-template" class="text-input input-enhanced">
              <option value="moderncv-banking" ${(state.settings?.template || 'moderncv-banking') === 'moderncv-banking' ? 'selected' : ''}>Banking — ATS Standard</option>
              <option value="moderncv-classic" ${(state.settings?.template || 'moderncv-banking') === 'moderncv-classic' ? 'selected' : ''}>Classic — Executive Sidebar</option>
              <option value="moderncv-casual" ${(state.settings?.template || 'moderncv-banking') === 'moderncv-casual' ? 'selected' : ''}>Casual — Modern Clean</option>
              <option value="moderncv-oldstyle" ${(state.settings?.template || 'moderncv-banking') === 'moderncv-oldstyle' ? 'selected' : ''}>Oldstyle — ATS Academic</option>
              <option value="moderncv-fancy" ${(state.settings?.template || 'moderncv-banking') === 'moderncv-fancy' ? 'selected' : ''}>Fancy — Minimal Pro</option>
            </select>
            <div class="template-previews">
              <div class="template-preview-mini" data-template="moderncv-banking" title="Banking - Gold accents, clean layout"></div>
              <div class="template-preview-mini" data-template="moderncv-classic" title="Classic - Sidebar layout"></div>
              <div class="template-preview-mini" data-template="moderncv-casual" title="Casual - Relaxed spacing"></div>
              <div class="template-preview-mini" data-template="moderncv-oldstyle" title="Oldstyle - Academic format"></div>
              <div class="template-preview-mini" data-template="moderncv-fancy" title="Fancy - Minimalist"></div>
            </div>
          </div>

          <div class="form-group">
            <label class="input-label">Profile Photo (Optional)</label>
            <div class="photo-controls-row">
              <input type="file" id="builder-photo-input" accept="image/png,image/jpeg" class="hidden" />
              <button class="btn btn-secondary btn-sm" id="btn-builder-photo">Upload Photo</button>
              <span class="photo-status-text" id="builder-photo-status">${state.photoBase64 ? 'Photo uploaded ✓' : 'No photo selected'}</span>
            </div>
            <div id="builder-photo-preview" class="photo-preview ${state.photoBase64 ? '' : 'hidden'}">
              <img src="data:image/jpeg;base64,${state.photoBase64 || ''}" alt="Profile photo preview" />
              <button class="btn-remove-photo" id="btn-builder-remove-photo" aria-label="Remove photo">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
          </div>
        </aside>

        <!-- Editor & Live PDF Preview Workspace -->
        <main class="cv-workspace-main">
          <div class="workspace-toolbar elevated-card">
            <div class="workspace-tabs-group">
              <button class="workspace-tab active" id="tab-btn-editor" data-tab="editor">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                  <line x1="16" y1="13" x2="8" y2="13"/>
                  <line x1="16" y1="17" x2="8" y2="17"/>
                </svg>
                LaTeX Code Editor
              </button>
              <button class="workspace-tab" id="tab-btn-preview" data-tab="preview">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="2" y="3" width="20" height="14" rx="2"/>
                  <path d="M8 21h8"/>
                  <path d="M12 17v4"/>
                </svg>
                Live PDF Preview
              </button>
            </div>

            <div class="workspace-actions-group">
              <button class="btn btn-ghost btn-sm" id="btn-builder-copy" title="Copy LaTeX to clipboard">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="9" y="9" width="13" height="13" rx="2"/>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                </svg>
                Copy LaTeX
              </button>
              <button class="btn btn-ghost btn-sm" id="btn-builder-save" title="Save .tex file">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                  <polyline points="17 21 17 13 7 13 7 21"/>
                  <polyline points="7 3 7 8 15 8"/>
                </svg>
                Save .tex
              </button>
              <button class="btn btn-compile btn-sm" id="btn-builder-compile" title="Compile PDF">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                  <line x1="16" y1="13" x2="8" y2="13"/>
                  <line x1="16" y1="17" x2="8" y2="17"/>
                  <polyline points="10 9 9 9 8 9"/>
                </svg>
                Compile PDF
              </button>
              <button class="btn btn-gold btn-sm" id="btn-builder-download" title="Download PDF" ${state.pdfData ? '' : 'disabled'}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                Download PDF
              </button>
            </div>
          </div>

          <div class="workspace-body-pane">
            <!-- Code Editor Pane -->
            <div class="editor-pane active" id="pane-editor">
              <div class="editor-header">
                <div class="editor-title">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <line x1="16" y1="13" x2="8" y2="13"/>
                    <line x1="16" y1="17" x2="8" y2="17"/>
                  </svg>
                  kairos-output.tex
                </div>
                <div class="editor-stats">
                  <span id="editor-line-count">0 lines</span>
                  <span id="editor-char-count">0 chars</span>
                </div>
              </div>
              <div class="latex-editor-wrap">
                <textarea id="builder-latex-editor" class="latex-editor input-enhanced" spellcheck="false" placeholder="Generated LaTeX source code will appear here after clicking 'Generate Tailored Resume with AI'...">${this._escape(state.latexCode || '')}</textarea>
              </div>
              <div class="editor-statusbar">
                <span>Ln <span id="status-line">1</span>, Col <span id="status-col">1</span></span>
                <span class="editor-encoding">UTF-8</span>
                <span class="editor-language">LaTeX</span>
              </div>
            </div>

            <!-- PDF Preview Pane -->
            <div class="preview-pane" id="pane-preview">
              <div class="preview-placeholder ${state.pdfData ? 'hidden' : ''}" id="builder-pdf-placeholder">
                <div class="preview-placeholder-icon">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                  </svg>
                </div>
                <h3 class="preview-placeholder-title">No PDF compiled yet</h3>
                <p class="preview-placeholder-sub">Click <strong>Compile PDF</strong> to render your LaTeX into a professional vector PDF.</p>
              </div>

              <iframe id="builder-pdf-iframe" class="pdf-iframe ${state.pdfData ? '' : 'hidden'}" src="${state.pdfData || ''}" title="PDF Preview"></iframe>
            </div>
          </div>
        </main>
      </div>
    `;

    // Tab Switching inside CV Builder
    const tabEditor = container.querySelector('#tab-btn-editor');
    const tabPreview = container.querySelector('#tab-btn-preview');
    const paneEditor = container.querySelector('#pane-editor');
    const panePreview = container.querySelector('#pane-preview');

    tabEditor?.addEventListener('click', () => {
      tabEditor.classList.add('active');
      tabPreview.classList.remove('active');
      paneEditor.classList.add('active');
      panePreview.classList.remove('active');
    });

    tabPreview?.addEventListener('click', () => {
      tabPreview.classList.add('active');
      tabEditor.classList.remove('active');
      panePreview.classList.add('active');
      paneEditor.classList.remove('active');
    });

    // Sync input fields to Store
    container.querySelector('#builder-job-title')?.addEventListener('input', (e) => {
      Store.set('jobTitle', e.target.value);
    });
    container.querySelector('#builder-job-desc')?.addEventListener('input', (e) => {
      Store.set('jobDescription', e.target.value);
      const countEl = container.querySelector('#job-desc-count');
      if (countEl) countEl.textContent = e.target.value.length;
    });
    container.querySelector('#builder-template')?.addEventListener('change', (e) => {
      Store.updateSettings({ template: e.target.value });
    });
    container.querySelector('#builder-latex-editor')?.addEventListener('input', (e) => {
      Store.set('latexCode', e.target.value);
      // Update line/char count
      const lines = e.target.value.split('\n').length;
      const chars = e.target.value.length;
      const lineEl = container.querySelector('#status-line');
      const charEl = container.querySelector('#status-col');
      const lineCountEl = container.querySelector('#editor-line-count');
      const charCountEl = container.querySelector('#editor-char-count');
      if (lineEl) lineEl.textContent = lines;
      if (charEl) charEl.textContent = chars;
      if (lineCountEl) lineCountEl.textContent = `${lines} lines`;
      if (charCountEl) charCountEl.textContent = `${chars.toLocaleString()} chars`;
    });

    // Initialize line/char count on load
    const initialText = state.latexCode || '';
    const initialLines = initialText.split('\n').length;
    const initialChars = initialText.length;
    setTimeout(() => {
      const lineEl = container.querySelector('#status-line');
      const charEl = container.querySelector('#status-col');
      const lineCountEl = container.querySelector('#editor-line-count');
      const charCountEl = container.querySelector('#editor-char-count');
      if (lineEl) lineEl.textContent = initialLines;
      if (charEl) charEl.textContent = initialChars;
      if (lineCountEl) lineCountEl.textContent = `${initialLines} lines`;
      if (charCountEl) charCountEl.textContent = `${initialChars.toLocaleString()} chars`;
    }, 0);
  },

  _escape(str) {
    // XSS Protection: Escape HTML entities
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;');
  },
};

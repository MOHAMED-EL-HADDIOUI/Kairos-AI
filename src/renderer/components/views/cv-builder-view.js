// Kairos AI — Resume & Cover Letter Builder View
window.KairosCvBuilderView = {
  render(container, state, _onNavigate) {
    container.innerHTML = `
      <div class="view-container cv-builder-layout">
        <!-- Input & Controls Panel -->
        <aside class="cv-controls-panel">
          <div class="panel-section-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            Candidate Profile & Job Context
          </div>

          <!-- Upload Dropzone -->
          <div id="builder-upload-zone" class="upload-zone ${state.cvFile ? 'has-file' : ''}">
            <div class="upload-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            </div>
            <div class="upload-title">${state.cvFile ? state.cvFile.name : 'Upload existing CV / Resume'}</div>
            <div class="upload-hint">Supports PDF, DOCX, MD, JSON</div>
          </div>

          <!-- Job Form -->
          <div class="form-group" style="margin-top:var(--sp-4)">
            <label class="input-label" for="builder-job-title">Target Job Title</label>
            <input type="text" id="builder-job-title" class="text-input" placeholder="e.g. Senior Software Engineer" value="${state.jobTitle || ''}" />
          </div>

          <div class="form-group">
            <label class="input-label" for="builder-job-desc">Job Description</label>
            <textarea id="builder-job-desc" class="text-input" rows="5" placeholder="Paste full job description here...">${state.jobDescription || ''}</textarea>
          </div>

          <!-- Generate CTA -->
          <button class="btn btn-generate" id="btn-builder-generate">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
            Generate Tailored Resume with AI
          </button>

          <!-- Divider -->
          <div class="panel-divider"></div>

          <!-- Styling & Template Config -->
          <div class="panel-section-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>
            LaTeX Template & Photo
          </div>

          <div class="form-group">
            <label class="input-label" for="builder-template">ModernCV Style</label>
            <select id="builder-template" class="text-input">
              <option value="moderncv-banking" ${state.settings.template === 'moderncv-banking' ? 'selected' : ''}>Banking (ATS Standard)</option>
              <option value="moderncv-classic" ${state.settings.template === 'moderncv-classic' ? 'selected' : ''}>Classic (Executive Sidebar)</option>
              <option value="moderncv-casual" ${state.settings.template === 'moderncv-casual' ? 'selected' : ''}>Casual (Modern Clean)</option>
              <option value="moderncv-oldstyle" ${state.settings.template === 'moderncv-oldstyle' ? 'selected' : ''}>Oldstyle (ATS Academic)</option>
              <option value="moderncv-fancy" ${state.settings.template === 'moderncv-fancy' ? 'selected' : ''}>Fancy (Minimal Pro)</option>
            </select>
          </div>

          <div class="form-group">
            <label class="input-label">Profile Photo (Optional)</label>
            <div class="photo-controls-row">
              <input type="file" id="builder-photo-input" accept="image/png,image/jpeg" class="hidden" />
              <button class="btn btn-secondary btn-sm" id="btn-builder-photo">Upload Photo</button>
              <span class="photo-status-text" id="builder-photo-status">No photo selected</span>
            </div>
          </div>
        </aside>

        <!-- Editor & Live PDF Preview Workspace -->
        <main class="cv-workspace-main">
          <div class="workspace-toolbar">
            <div class="workspace-tabs-group">
              <button class="workspace-tab active" id="tab-btn-editor" data-tab="editor">LaTeX Code Editor</button>
              <button class="workspace-tab" id="tab-btn-preview" data-tab="preview">Live PDF Preview</button>
            </div>

            <div class="workspace-actions-group">
              <button class="btn btn-ghost btn-sm" id="btn-builder-copy">Copy LaTeX</button>
              <button class="btn btn-ghost btn-sm" id="btn-builder-save">Save .tex</button>
              <button class="btn btn-compile btn-sm" id="btn-builder-compile">Compile PDF</button>
              <button class="btn btn-gold btn-sm" id="btn-builder-download">Download PDF</button>
            </div>
          </div>

          <div class="workspace-body-pane">
            <!-- Code Editor Pane -->
            <div class="editor-pane active" id="pane-editor">
              <textarea id="builder-latex-editor" class="latex-editor" spellcheck="false" placeholder="Generated LaTeX source code will appear here...">${this._escape(state.latexCode || '')}</textarea>
            </div>

            <!-- PDF Preview Pane -->
            <div class="preview-pane" id="pane-preview">
              <div class="preview-placeholder ${state.pdfData ? 'hidden' : ''}" id="builder-pdf-placeholder">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                <h3>No PDF compiled yet</h3>
                <p>Click <strong>Compile PDF</strong> above to compile LaTeX into a vector PDF.</p>
              </div>

              <iframe id="builder-pdf-iframe" class="pdf-iframe ${state.pdfData ? '' : 'hidden'}" src="${state.pdfData || ''}"></iframe>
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
    });
    container.querySelector('#builder-template')?.addEventListener('change', (e) => {
      Store.updateSettings({ template: e.target.value });
    });
    container.querySelector('#builder-latex-editor')?.addEventListener('input', (e) => {
      Store.set('latexCode', e.target.value);
    });
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

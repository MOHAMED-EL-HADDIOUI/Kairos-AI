// Kairos AI — Help & About View
// XSS Protection: Static content only, no user input
// Last reviewed: 2026-07-26
/* global KairosIcons */
window.KairosHelpAboutView = {
  render(container) {
    container.innerHTML = `
      <div class="view-container help-view">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h2 class="view-title">Help & About</h2>
              <p class="view-subtitle">Keyboard shortcuts, release notes, and documentation.</p>
            </div>
          </div>
        </div>

        <div class="view-body">
          <div class="card-grid card-grid-2">
            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('type', 20)}</span>
                <span class="card-title">Keyboard Shortcuts</span>
              </div>
              <div class="list" style="border: none; padding: 0;">
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘K</span>
                  <span class="list-item-content">Open Command Palette</span>
                </div>
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘S</span>
                  <span class="list-item-content">Save LaTeX Source</span>
                </div>
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘↵</span>
                  <span class="list-item-content">Compile LaTeX to PDF</span>
                </div>
                <div class="list-item" style="border: none; padding: var(--sp-2) 0;">
                  <span style="font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px 6px; background: var(--k-s4); border-radius: var(--r-sm); border: 1px solid var(--k-border);">⌘P</span>
                  <span class="list-item-content">Print / Download PDF</span>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('rocket', 20)}</span>
                <span class="card-title">What's New in v3.0</span>
              </div>
              <ul style="list-style: none; padding: 0; margin: 0;">
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2);">
                  <strong style="color: var(--k-t1);">Phase 3 Enterprise Edition</strong>: 12 themes, RAG Knowledge Base, Career CRM, and Analytics.
                </li>
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2);">
                  <strong style="color: var(--k-t1);">Enhanced LaTeX Pipeline</strong>: 5 ATS-certified templates with automated photo placement.
                </li>
                <li style="padding: var(--sp-2) 0; font-size: var(--text-sm); color: var(--k-t2);">
                  <strong style="color: var(--k-t1);">Multi-Provider LLM Hub</strong>: Streaming generation via NVIDIA NIM and local Ollama.
                </li>
              </ul>
            </div>

            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('shield', 20)}</span>
                <span class="card-title">Security Architecture</span>
              </div>
              <ul style="list-style: none; padding: 0; margin: 0;">
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  Context Isolation Enabled
                </li>
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  Node.js Disabled in Renderer
                </li>
                <li style="padding: var(--sp-2) 0; border-bottom: 1px solid var(--k-border); font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  API Keys Encrypted via safeStorage
                </li>
                <li style="padding: var(--sp-2) 0; font-size: var(--text-sm); color: var(--k-t2); display: flex; align-items: center; gap: var(--sp-2);">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--k-success)" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  Strict CSP Enforcement
                </li>
              </ul>
            </div>

            <div class="card">
              <div class="card-header">
                <span style="font-size: var(--text-lg);">${KairosIcons.get('info', 20)}</span>
                <span class="card-title">About Kairos AI</span>
              </div>
              <div style="font-size: var(--text-sm); color: var(--k-t2); line-height: var(--lh-relaxed);">
                <p style="margin-bottom: var(--sp-2);"><strong style="color: var(--k-t1);">Version:</strong> 3.0.0</p>
                <p style="margin-bottom: var(--sp-2);"><strong style="color: var(--k-t1);">Built for:</strong> Software Engineers, Product Managers, & Technical Executives</p>
                <p><strong style="color: var(--k-t1);">Engine:</strong> Electron + NVIDIA NIM + LaTeX</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};

// Kairos AI — Help & About View
window.KairosHelpAboutView = {
  render(container) {
    container.innerHTML = `
      <div class="view-container help-view">
        <div class="view-header">
          <div>
            <h2>Help Center & About Kairos AI</h2>
            <p>Learn shortcuts, system workflows, release notes, and documentation.</p>
          </div>
        </div>

        <div class="help-sections-grid">
          <div class="help-card">
            <h3>⚡ Keyboard Shortcuts Quick Reference</h3>
            <div class="shortcut-list">
              <div class="shortcut-row"><span class="kbd">⌘K</span> <span>Open Command Palette</span></div>
              <div class="shortcut-row"><span class="kbd">⌘S</span> <span>Save LaTeX Source File</span></div>
              <div class="shortcut-row"><span class="kbd">⌘↵</span> <span>Compile LaTeX to PDF</span></div>
              <div class="shortcut-row"><span class="kbd">⌘P</span> <span>Print or Download PDF</span></div>
            </div>
          </div>

          <div class="help-card">
            <h3>🚀 What's New in Kairos AI v2.0</h3>
            <ul class="changelog-list">
              <li><strong>Phase 2 Workspace Engine</strong>: Multi-screen navigation with Home Dashboard, AI Chat, Kanban Job Application Tracker, and Prompt Library.</li>
              <li><strong>Enhanced LaTeX Pipeline</strong>: 5 ATS-certified templates with automated photo placement.</li>
              <li><strong>Multi-Provider LLM Hub</strong>: Streaming generation via NVIDIA NIM API and local Ollama connector.</li>
            </ul>
          </div>

          <div class="help-card">
            <h3>🛡️ Electron Security Architecture</h3>
            <p>Kairos AI enforces strict Electron security best practices:</p>
            <ul>
              <li>Context Isolation Enabled ("contextIsolation: true")</li>
              <li>No Node.js integration in renderer ("nodeIntegration: false")</li>
              <li>API Keys encrypted at rest via Electron safeStorage</li>
              <li>Strict Content Security Policy (CSP) enforcing connect-src restrictions</li>
            </ul>
          </div>

          <div class="help-card">
            <h3>ℹ️ About Kairos AI</h3>
            <p><strong>Version:</strong> 2.0.0 (Phase 2 Product Expansion)</p>
            <p><strong>Built for:</strong> Software Engineers, Product Managers, & Technical Executives</p>
            <p><strong>Engine:</strong> Electron + NVIDIA NIM + LaTeX</p>
          </div>
        </div>
      </div>
    `;
  },
};

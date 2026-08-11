// Kairos AI — Portfolio Builder View v3.0
// XSS Protection: All user content escaped via _escape() function
// Last reviewed: 2026-07-26
/* global Store, NIMClientWrapper, KairosIcons */

const PortfolioView = (() => {
  let _activeProject = null;
  let _streaming = false;
  let _generatedCase = '';

  function render(container) {
    const projects = Store.get('projects') || [];

    container.innerHTML = `
      <div class="portfolio-layout">
        <!-- Sidebar -->
        <aside class="portfolio-sidebar">
          <div class="portfolio-sidebar-header">
            <h2 class="portfolio-sidebar-title">Portfolio</h2>
            <button class="btn-portfolio-add" id="btn-portfolio-add-proj">+</button>
          </div>
          <div class="portfolio-sidebar-subtitle">Developer showcase builder</div>
          <div class="portfolio-project-list">
            ${projects.length === 0 ? `<div class="portfolio-empty-list">No projects yet</div>` : ''}
            ${projects
              .map(
                (p) => `
              <div class="portfolio-project-item ${_activeProject === p.id ? 'active' : ''}" data-proj-id="${p.id}">
                <div class="portfolio-proj-icon">${getCategoryIcon(p.category)}</div>
                <div class="portfolio-proj-info">
                  <div class="portfolio-proj-name">${escapeHtml(p.title)}</div>
                  <div class="portfolio-proj-cat">${escapeHtml(p.category)}</div>
                </div>
                <div class="portfolio-proj-progress">${escapeHtml(p.progress || 0)}%</div>
              </div>
            `
              )
              .join('')}
          </div>
        </aside>

        <!-- Main -->
        <main class="portfolio-main">
          ${_activeProject ? renderProjectDetail(projects) : renderPortfolioHome(projects)}
        </main>
      </div>
    `;
    bindEvents(container, projects);
  }

  function renderPortfolioHome(projects) {
    return `
      <div class="portfolio-home">
        <div class="portfolio-home-hero">
          <div class="portfolio-home-icon">${KairosIcons.get('palette', 32)}</div>
          <h2 class="portfolio-home-title">Portfolio Builder</h2>
          <p class="portfolio-home-sub">Transform your projects into compelling case studies that showcase real impact and technical depth.</p>
          <button class="btn-portfolio-cta" id="btn-portfolio-start">
            Create Your First Case Study →
          </button>
        </div>

        <div class="portfolio-stats-row">
          <div class="portfolio-stat">
            <div class="portfolio-stat-value">${projects.length}</div>
            <div class="portfolio-stat-label">Projects</div>
          </div>
          <div class="portfolio-stat">
            <div class="portfolio-stat-value">${projects.filter((p) => p.status === 'In Progress').length}</div>
            <div class="portfolio-stat-label">In Progress</div>
          </div>
          <div class="portfolio-stat">
            <div class="portfolio-stat-value">${Math.round(projects.reduce((s, p) => s + (p.progress || 0), 0) / Math.max(projects.length, 1))}%</div>
            <div class="portfolio-stat-label">Avg Completion</div>
          </div>
        </div>

        <h3 class="portfolio-section-label">Your Projects</h3>
        <div class="portfolio-cards-grid">
          ${projects
            .map(
              (p) => `
            <div class="portfolio-card" data-proj-id="${p.id}">
              <div class="portfolio-card-header">
                <span class="portfolio-card-icon">${getCategoryIcon(p.category)}</span>
                <span class="portfolio-card-status portfolio-status-${escapeHtml(p.status.replace(' ', '-').toLowerCase())}">${escapeHtml(p.status)}</span>
              </div>
              <h4 class="portfolio-card-title">${escapeHtml(p.title)}</h4>
              <div class="portfolio-card-cat">${escapeHtml(p.category)}</div>
              <div class="portfolio-card-progress">
                <div class="portfolio-progress-track">
                  <div class="portfolio-progress-fill" style="width:${escapeHtml(p.progress || 0)}%"></div>
                </div>
                <span class="portfolio-progress-pct">${escapeHtml(p.progress || 0)}%</span>
              </div>
              <div class="portfolio-card-meta">
                Updated ${escapeHtml(p.updatedAt)}
                ${p.members ? ` · ${p.members.length} member${p.members.length > 1 ? 's' : ''}` : ''}
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function renderProjectDetail(projects) {
    const proj = projects.find((p) => p.id === _activeProject);
    if (!proj) return '';

    return `
      <div class="portfolio-detail">
        <div class="portfolio-detail-header">
          <button class="btn-portfolio-back" id="btn-portfolio-back">← Back</button>
          <h2 class="portfolio-detail-title">${escapeHtml(proj.title)}</h2>
          <span class="portfolio-card-status portfolio-status-${escapeHtml(proj.status.replace(' ', '-').toLowerCase())}">${escapeHtml(proj.status)}</span>
        </div>

        <!-- Case Study Generator -->
        <div class="portfolio-generator-section">
          <h3 class="portfolio-gen-label">AI Case Study Generator</h3>
          <p class="portfolio-gen-sub">Describe your project and let Kairos AI craft a compelling case study.</p>

          <div class="portfolio-form-grid">
            <div class="form-group">
              <label class="form-label">Problem Statement</label>
              <textarea id="port-problem" class="form-input" rows="2" placeholder="What problem did this project solve?"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Your Solution</label>
              <textarea id="port-solution" class="form-input" rows="2" placeholder="What did you build and how?"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Measurable Impact</label>
              <textarea id="port-impact" class="form-input" rows="2" placeholder="E.g. Reduced load time 60%, 10k users, $2M ARR…"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Tech Stack</label>
              <input id="port-stack" class="form-input" placeholder="React, Node.js, PostgreSQL, AWS…" />
            </div>
            <div class="form-group">
              <label class="form-label">Team Size & Role</label>
              <input id="port-role" class="form-input" placeholder="Solo developer / Led team of 5" />
            </div>
            <div class="form-group">
              <label class="form-label">Duration</label>
              <input id="port-duration" class="form-input" placeholder="6 months / Q1 2025 – Q3 2025" />
            </div>
          </div>

          <button class="btn-portfolio-generate" id="btn-portfolio-generate">
            ${KairosIcons.get('sparkle', 14)} Generate Case Study
          </button>
        </div>

        <!-- Generated Output -->
        ${
          _generatedCase
            ? `
          <div class="portfolio-output-section">
            <div class="portfolio-output-toolbar">
              <span class="portfolio-output-label">${KairosIcons.get('document', 13)} Generated Case Study</span>
              <button class="btn-cl-tool" id="btn-port-copy">Copy</button>
            </div>
            <pre class="portfolio-output-text">${escapeHtml(_generatedCase)}</pre>
          </div>
        `
            : ''
        }
      </div>
    `;
  }

  function getCategoryIcon(cat) {
    const map = {
      Career: 'briefcase',
      Applications: 'edit',
      Portfolio: 'palette',
      Technical: 'monitor',
      Design: 'pen',
    };
    return KairosIcons.get(map[cat] || 'folder', 16);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function generateCaseStudy(container) {
    if (_streaming) return;
    const g = (id) => container.querySelector('#' + id)?.value?.trim() || '';
    const problem = g('port-problem');
    const solution = g('port-solution');
    const impact = g('port-impact');
    const stack = g('port-stack');
    const role = g('port-role');
    const duration = g('port-duration');

    if (!problem || !solution) {
      showToast('Please fill in Problem Statement and Solution.', 'warning');
      return;
    }

    const settings = Store.getSettings();
    if (!settings.apiKey) {
      showToast('API key required. Configure it in Settings.', 'warning');
      return;
    }

    const prompt = `Write a professional portfolio case study for a ${role || 'developer'} project.

Problem: ${problem}
Solution: ${solution}
Impact: ${impact || 'Not specified'}
Tech Stack: ${stack || 'Not specified'}
Duration: ${duration || 'Not specified'}

Structure the case study with these sections:
## Overview
## The Challenge
## My Approach
## Technical Implementation
## Results & Impact
## Key Learnings

Write in first-person, active voice. Be specific about technical decisions and measurable outcomes.`;

    const btn = container.querySelector('#btn-portfolio-generate');
    if (btn) btn.textContent = 'Generating…';
    _streaming = true;
    _generatedCase = '';

    try {
      // Routed through the wrapper so this path is rate-limited, budget-checked
      // and cost-tracked like every other inference call.
      await NIMClientWrapper.streamChat(
        'portfolioCase',
        {
          model: settings.model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.5,
          apiKey: settings.apiKey,
        },
        (token) => {
          _generatedCase += token;
        }
      );
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    } finally {
      _streaming = false;
      if (btn) btn.innerHTML = `${KairosIcons.get('sparkle', 14)} Generate Case Study`;
      render(container);
    }
  }

  function bindEvents(container, projects) {
    container.querySelectorAll('.portfolio-project-item, .portfolio-card').forEach((el) => {
      el.addEventListener('click', () => {
        _activeProject = el.dataset.projId;
        render(container);
      });
    });

    const btnBack = container.querySelector('#btn-portfolio-back');
    if (btnBack) {
      btnBack.addEventListener('click', () => {
        _activeProject = null;
        _generatedCase = '';
        render(container);
      });
    }

    const btnStart = container.querySelector('#btn-portfolio-start');
    if (btnStart && projects.length > 0) {
      btnStart.addEventListener('click', () => {
        _activeProject = projects[0].id;
        render(container);
      });
    }

    const btnGen = container.querySelector('#btn-portfolio-generate');
    if (btnGen) btnGen.addEventListener('click', () => generateCaseStudy(container));

    const btnCopy = container.querySelector('#btn-port-copy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (_generatedCase) {
          navigator.clipboard.writeText(_generatedCase);
          showToast('Copied!', 'success');
        }
      });
    }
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

// Published on window because app.js dispatches through `if (window.PortfolioView)`.
// `const PortfolioView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.PortfolioView = PortfolioView;
}

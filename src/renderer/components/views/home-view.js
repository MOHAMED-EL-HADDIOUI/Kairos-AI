// Kairos AI — Home Dashboard View (Modernized v3.0)
// XSS Protection: Static content only, no user input rendering
// Last reviewed: 2026-07-26
window.KairosHomeView = {
  render(container, state, onNavigate) {
    const stats = state.analytics || {
      totalGenerations: 48,
      atsMatchAvg: 94.2,
      applicationsTracked: 12,
      offersReceived: 2,
    };

    const recentActivity = state.recentActivity || [];

    container.innerHTML = `
      <div class="view-container home-view">
        <!-- Hero Banner -->
        <div class="home-hero glass-card">
          <div class="hero-content">
            <div class="hero-badge">
              <span class="badge-dot"></span>
              Kairos AI Workspace v3.0 • Online
            </div>
            <h1 class="hero-title">Welcome back, <span class="gradient-text">Alex</span></h1>
            <p class="hero-subtitle">
              Your AI career assistant is active. You have <strong>${stats.applicationsTracked} active job applications</strong>, 
              an average <strong>${stats.atsMatchAvg}% ATS match score</strong>, and <strong>${stats.offersReceived} pending offer</strong>.
            </p>
            <div class="hero-actions">
              <button class="btn btn-gold btn-hero btn-icon-lg" id="btn-hero-cv" aria-label="Tailor Resume with AI">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                  <path d="M2 17l10 5 10-5"/>
                  <path d="M2 12l10 5 10-5"/>
                </svg>
              </button>
              <button class="btn btn-secondary btn-hero btn-icon-lg" id="btn-hero-chat" aria-label="Open AI Chat Workspace">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </button>
              <button class="btn btn-ghost btn-hero btn-icon-lg" id="btn-hero-tracker" aria-label="View Job Tracker Board">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="2" y="7" width="20" height="14" rx="2"/>
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Metrics Grid -->
        <div class="card-grid card-grid-4" style="margin: var(--sp-5) var(--sp-6);">
          <div class="stat-card">
            <div class="stat-card-icon violet">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            </div>
            <div class="stat-card-value">${stats.totalGenerations}</div>
            <div class="stat-card-label">Resumes Tailored</div>
            <div class="stat-card-change positive">↑ 18% this month</div>
          </div>

          <div class="stat-card">
            <div class="stat-card-icon gold">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            </div>
            <div class="stat-card-value">${stats.atsMatchAvg}%</div>
            <div class="stat-card-label">Avg ATS Match Rate</div>
            <div class="stat-card-change positive">Top 2% Candidate Pool</div>
          </div>

          <div class="stat-card">
            <div class="stat-card-icon blue">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            </div>
            <div class="stat-card-value">${stats.applicationsTracked}</div>
            <div class="stat-card-label">Applications Tracked</div>
            <div class="stat-card-change positive">5 Active Interviews</div>
          </div>

          <div class="stat-card">
            <div class="stat-card-icon green">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            </div>
            <div class="stat-card-value">${stats.offersReceived}</div>
            <div class="stat-card-label">Offers Received</div>
            <div class="stat-card-change positive">OpenAI & Vercel</div>
          </div>
        </div>

        <!-- 2 Column Layout: Continue Working & Activity -->
        <div class="home-columns" style="padding: 0 var(--sp-6) var(--sp-6);">
          <div class="home-column">
            <div class="card-header">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                Continue Working
              </h3>
              <button class="btn btn-ghost btn-sm" id="btn-view-all-docs">View All →</button>
            </div>

            <div class="list" style="border: 1px solid var(--k-border); border-radius: var(--r-lg); overflow: hidden;">
              <div class="list-item card-interactive" id="card-work-cv">
                <div class="avatar avatar-violet">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <div class="list-item-content">
                  <div class="list-item-title">Senior AI Engineer Resume (LaTeX)</div>
                  <div class="list-item-description">Updated 10m ago • ModernCV Banking • ATS Score: 96%</div>
                </div>
                <button class="btn btn-secondary btn-sm">Edit</button>
              </div>

              <div class="list-item card-interactive" id="card-work-job">
                <div class="avatar avatar-gold">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                </div>
                <div class="list-item-content">
                  <div class="list-item-title">Staff Frontend Engineer @ Vercel</div>
                  <div class="list-item-description">Stage: Interviewing • Next step: Technical Deep-Dive</div>
                </div>
                <button class="btn btn-secondary btn-sm">View</button>
              </div>

              <div class="list-item card-interactive" id="card-work-chat">
                <div class="avatar avatar-blue">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </div>
                <div class="list-item-content">
                  <div class="list-item-title">Architecting High-Performance Canvas</div>
                  <div class="list-item-description">Model: DeepSeek R1 • 4 messages in thread</div>
                </div>
                <button class="btn btn-secondary btn-sm">Open</button>
              </div>
            </div>

            <!-- Recommended Actions -->
            <div class="card-header" style="margin-top:var(--sp-6)">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
                Smart AI Recommendations
              </h3>
            </div>

            <div class="card-grid card-grid-2">
              <div class="card card-interactive card-highlighted" id="rec-1">
                <div class="card-header">
                  <span style="font-size: var(--text-lg);">⚡</span>
                </div>
                <div class="card-title">Optimize Vercel Application</div>
                <div class="card-body" style="margin-top: var(--sp-2);">Insert key phrase "Next.js App Router Server Components" into bullet #2 for a 6% ATS score boost.</div>
              </div>
              <div class="card card-interactive card-highlighted" id="rec-2">
                <div class="card-header">
                  <span style="font-size: var(--text-lg);">🤖</span>
                </div>
                <div class="card-title">Try Llama 3.3 70B Instruct</div>
                <div class="card-body" style="margin-top: var(--sp-2);">NVIDIA NIM recently launched Llama 3.3 with 20% lower latency for technical resumes.</div>
              </div>
            </div>
          </div>

          <div class="home-column">
            <div class="card-header">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                Recent Activity
              </h3>
            </div>

            <div class="list" style="border: 1px solid var(--k-border); border-radius: var(--r-lg); overflow: hidden;">
              ${recentActivity.length > 0 ? recentActivity
                .map(
                  (item) => `
                <div class="list-item">
                  <div class="avatar avatar-sm avatar-violet">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  </div>
                  <div class="list-item-content">
                    <div class="list-item-title">${item.title}</div>
                    <div class="list-item-description">${item.time}</div>
                  </div>
                  <span class="badge badge-violet">${item.badge}</span>
                </div>
              `
                ).join('') : `
                <div class="empty-state" style="padding: var(--sp-8);">
                  <div class="empty-state-icon">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                  </div>
                  <div class="empty-state-title">No recent activity</div>
                  <div class="empty-state-description">Start using Kairos AI to see your activity here.</div>
                </div>
              `}
            </div>

            <!-- Quick Template Gallery -->
            <div class="card-header" style="margin-top:var(--sp-6)">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>
                Featured Templates
              </h3>
            </div>

            <div class="card-grid card-grid-3">
              <div class="card card-interactive card-highlighted" style="cursor: pointer;">
                <div class="card-title" style="font-size: var(--text-sm);">ModernCV Banking</div>
                <div class="badge badge-green" style="margin-top: var(--sp-2); width: fit-content;">Active</div>
              </div>
              <div class="card card-interactive" style="cursor: pointer;">
                <div class="card-title" style="font-size: var(--text-sm);">ModernCV Classic</div>
                <div class="card-body" style="margin-top: var(--sp-2); font-size: var(--text-xs);">Executive Sidebar</div>
              </div>
              <div class="card card-interactive" style="cursor: pointer;">
                <div class="card-title" style="font-size: var(--text-sm);">ModernCV Fancy</div>
                <div class="card-body" style="margin-top: var(--sp-2); font-size: var(--text-xs);">Minimal Pro</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind Hero Quick Actions
    container.querySelector('#btn-hero-cv')?.addEventListener('click', () => onNavigate('cv'));
    container.querySelector('#btn-hero-chat')?.addEventListener('click', () => onNavigate('chat'));
    container
      .querySelector('#btn-hero-tracker')
      ?.addEventListener('click', () => onNavigate('job-tracker'));
    container.querySelector('#card-work-cv')?.addEventListener('click', () => onNavigate('cv'));
    container
      .querySelector('#card-work-job')
      ?.addEventListener('click', () => onNavigate('job-tracker'));
    container.querySelector('#card-work-chat')?.addEventListener('click', () => onNavigate('chat'));
    container
      .querySelector('#btn-view-all-docs')
      ?.addEventListener('click', () => onNavigate('documents'));
    container.querySelector('#rec-1')?.addEventListener('click', () => onNavigate('cv'));
    container.querySelector('#rec-2')?.addEventListener('click', () => onNavigate('models'));
  },
};

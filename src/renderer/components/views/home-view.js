// Kairos AI — Home Dashboard View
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
        <div class="home-hero">
          <div class="hero-content">
            <div class="hero-badge">
              <span class="badge-dot"></span>
              Kairos AI Workspace v2.0 • Online
            </div>
            <h1 class="hero-title">Welcome back, <span class="gradient-text">Alex</span></h1>
            <p class="hero-subtitle">
              Your AI career assistant is active. You have <strong>${stats.applicationsTracked} active job applications</strong>, 
              an average <strong>${stats.atsMatchAvg}% ATS match score</strong>, and <strong>${stats.offersReceived} pending offer</strong>.
            </p>
            <div class="hero-actions">
              <button class="btn btn-gold btn-hero" id="btn-hero-cv">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                Tailor Resume with AI
              </button>
              <button class="btn btn-secondary btn-hero" id="btn-hero-chat">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Open AI Chat Workspace
              </button>
              <button class="btn btn-ghost btn-hero" id="btn-hero-tracker">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                View Job Tracker Board
              </button>
            </div>
          </div>
        </div>

        <!-- Metrics Grid -->
        <div class="metrics-grid">
          <div class="metric-card">
            <div class="metric-icon metric-purple">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            </div>
            <div class="metric-body">
              <div class="metric-value">${stats.totalGenerations}</div>
              <div class="metric-label">Resumes Tailored</div>
            </div>
            <div class="metric-trend trend-up">
              ↑ 18% this month
            </div>
          </div>

          <div class="metric-card">
            <div class="metric-icon metric-gold">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            </div>
            <div class="metric-body">
              <div class="metric-value">${stats.atsMatchAvg}%</div>
              <div class="metric-label">Avg ATS Match Rate</div>
            </div>
            <div class="metric-trend trend-up">
              Top 2% Candidate Pool
            </div>
          </div>

          <div class="metric-card">
            <div class="metric-icon metric-blue">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            </div>
            <div class="metric-body">
              <div class="metric-value">${stats.applicationsTracked}</div>
              <div class="metric-label">Applications Tracked</div>
            </div>
            <div class="metric-trend trend-up">
              5 Active Interviews
            </div>
          </div>

          <div class="metric-card">
            <div class="metric-icon metric-green">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            </div>
            <div class="metric-body">
              <div class="metric-value">${stats.offersReceived}</div>
              <div class="metric-label">Offers Received</div>
            </div>
            <div class="metric-trend trend-up">
              OpenAI & Vercel
            </div>
          </div>
        </div>

        <!-- 2 Column Layout: Continue Working & Activity -->
        <div class="home-columns">
          <div class="home-column">
            <div class="card-header">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                Continue Working
              </h3>
              <button class="btn-text" id="btn-view-all-docs">View All Documents →</button>
            </div>

            <div class="work-cards-list">
              <div class="work-card" id="card-work-cv">
                <div class="work-card-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <div class="work-card-info">
                  <div class="work-card-title">Senior AI Engineer Resume (LaTeX)</div>
                  <div class="work-card-meta">Updated 10m ago • ModernCV Banking • ATS Score: 96%</div>
                </div>
                <button class="btn btn-secondary btn-sm">Resume Edit</button>
              </div>

              <div class="work-card" id="card-work-job">
                <div class="work-card-icon work-icon-job">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                </div>
                <div class="work-card-info">
                  <div class="work-card-title">Staff Frontend Engineer @ Vercel</div>
                  <div class="work-card-meta">Stage: Interviewing • Next step: Technical Deep-Dive</div>
                </div>
                <button class="btn btn-secondary btn-sm">View Pipeline</button>
              </div>

              <div class="work-card" id="card-work-chat">
                <div class="work-card-icon work-icon-chat">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </div>
                <div class="work-card-info">
                  <div class="work-card-title">Architecting High-Performance Canvas</div>
                  <div class="work-card-meta">Model: DeepSeek R1 • 4 messages in thread</div>
                </div>
                <button class="btn btn-secondary btn-sm">Open Chat</button>
              </div>
            </div>

            <!-- Recommended Actions -->
            <div class="card-header" style="margin-top:var(--sp-6)">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
                Smart AI Recommendations
              </h3>
            </div>

            <div class="recommendations-grid">
              <div class="rec-card" id="rec-1">
                <div class="rec-icon">⚡</div>
                <div class="rec-content">
                  <div class="rec-title">Optimize Vercel Application</div>
                  <div class="rec-desc">Insert key phrase "Next.js App Router Server Components" into bullet #2 for a 6% ATS score boost.</div>
                </div>
              </div>
              <div class="rec-card" id="rec-2">
                <div class="rec-icon">🤖</div>
                <div class="rec-content">
                  <div class="rec-title">Try Llama 3.3 70B Instruct</div>
                  <div class="rec-desc">NVIDIA NIM recently launched Llama 3.3 with 20% lower latency for technical resumes.</div>
                </div>
              </div>
            </div>
          </div>

          <div class="home-column">
            <div class="card-header">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                Recent Activity & Audit Log
              </h3>
            </div>

            <div class="activity-timeline">
              ${recentActivity
                .map(
                  (item) => `
                <div class="timeline-item">
                  <div class="timeline-dot"></div>
                  <div class="timeline-content">
                    <div class="timeline-header">
                      <span class="timeline-title">${item.title}</span>
                      <span class="badge badge-sm">${item.badge}</span>
                    </div>
                    <div class="timeline-time">${item.time}</div>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>

            <!-- Quick Template Gallery -->
            <div class="card-header" style="margin-top:var(--sp-6)">
              <h3 class="card-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>
                Featured Resume Templates
              </h3>
            </div>

            <div class="template-quick-grid">
              <div class="template-thumb-card active">
                <div class="template-thumb-name">ModernCV Banking</div>
                <div class="template-thumb-tag">ATS Standard • Clean</div>
              </div>
              <div class="template-thumb-card">
                <div class="template-thumb-name">ModernCV Classic</div>
                <div class="template-thumb-tag">Executive Sidebar</div>
              </div>
              <div class="template-thumb-card">
                <div class="template-thumb-name">ModernCV Fancy</div>
                <div class="template-thumb-tag">Minimal Pro</div>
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

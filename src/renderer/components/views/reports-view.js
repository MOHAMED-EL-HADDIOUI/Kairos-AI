// Kairos AI — Reports & Analytics View v3.0
// XSS Protection: All user/API-supplied names escaped via escapeHtml()
// Last reviewed: 2026-07-26
/* global Store, KairosIcons */

const ReportsView = (() => {
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  function render(container) {
    const analytics = Store.get('analytics') || {};
    const jobs = Store.get('jobApplications') || [];
    const models = Store.get('models') || [];
    const agents = Store.get('agents') || [];
    const weekly = analytics.weeklyActivity || [];
    const modelBreakdown = analytics.modelBreakdown || [];

    const maxWeekly = weekly.reduce((m, d) => Math.max(m, d.count), 0) || 1;

    const stageMap = {};
    jobs.forEach((j) => {
      stageMap[j.stage] = (stageMap[j.stage] || 0) + 1;
    });

    container.innerHTML = `
      <div class="reports-layout">
        <!-- Header -->
        <div class="reports-header">
          <div>
            <h1 class="reports-title">${t('reports.title')}</h1>
            <p class="reports-subtitle">${t('reports.subtitle')}</p>
          </div>
          <div class="reports-header-actions">
            <button class="btn-report-action" id="btn-export-report">${KairosIcons.get('download', 13)} ${t('reports.exportBtn')}</button>
          </div>
        </div>

        <!-- KPI Row -->
        <div class="kpi-grid">
          ${renderKPI(t('reports.kpiGenerations'), analytics.totalGenerations || 0, 'refresh', t('reports.kpiGenerationsSub'))}
          ${renderKPI(t('reports.kpiTokens'), formatNum(analytics.tokensConsumed || 0), 'type', t('reports.kpiTokensSub'))}
          ${renderKPI(t('reports.kpiCost'), '$' + (analytics.estimatedCost || 0).toFixed(4), 'money', t('reports.kpiCostSub'))}
          ${renderKPI(t('reports.kpiAts'), (analytics.atsMatchAvg || 0).toFixed(1) + '%', 'target', t('reports.kpiAtsSub'))}
          ${renderKPI(t('reports.kpiApplications'), analytics.applicationsTracked || jobs.length, 'clipboard', t('reports.kpiApplicationsSub'))}
          ${renderKPI(t('reports.kpiOffers'), analytics.offersReceived || stageMap['offer'] || 0, 'handshake', t('reports.kpiOffersSub'))}
        </div>

        <!-- Charts Row -->
        <div class="charts-row">
          <!-- Weekly Activity -->
          <div class="chart-card">
            <div class="chart-card-header">
              <h3 class="chart-title">${t('reports.weeklyTitle')}</h3>
              <span class="chart-badge">${t('reports.weeklyBadge')}</span>
            </div>
            <div class="bar-chart" id="chart-weekly">
              ${weekly
                .map(
                  (d) => `
                <div class="bar-col">
                  <div class="bar-fill-wrap">
                    <div class="bar-fill" style="height:${Math.round((d.count / maxWeekly) * 100)}%" title="${d.count} ${t('reports.generationsUnit')}">
                      <div class="bar-tooltip">${d.count}</div>
                    </div>
                  </div>
                  <div class="bar-label">${d.day}</div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <!-- Model Usage -->
          <div class="chart-card">
            <div class="chart-card-header">
              <h3 class="chart-title">${t('reports.modelsTitle')}</h3>
              <span class="chart-badge">${t('reports.modelsBadge').replace('{n}', modelBreakdown.length)}</span>
            </div>
            <div class="donut-chart-wrap">
              ${renderDonut(modelBreakdown)}
              <div class="donut-legend">
                ${modelBreakdown
                  .map(
                    (m, i) => `
                  <div class="donut-legend-item">
                    <div class="donut-legend-dot" style="background:${getChartColor(i)}"></div>
                    <div class="donut-legend-text">
                      <span class="donut-legend-name">${escapeHtml(m.model)}</span>
                      <span class="donut-legend-pct">${m.pct}%</span>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- Application Pipeline -->
        <div class="chart-card" style="margin-top:0">
          <div class="chart-card-header">
            <h3 class="chart-title">${t('reports.pipelineTitle')}</h3>
            <span class="chart-badge">${t('reports.totalBadge').replace('{n}', jobs.length)}</span>
          </div>
          <div class="pipeline-stages">
            ${['wishlist', 'applied', 'interview', 'offer', 'rejected']
              .map((stage) => {
                const count = stageMap[stage] || 0;
                const pct = jobs.length ? Math.round((count / jobs.length) * 100) : 0;
                const labels = {
                  wishlist: t('reports.stageWishlist'),
                  applied: t('reports.stageApplied'),
                  interview: t('reports.stageInterview'),
                  offer: t('reports.stageOffer'),
                  rejected: t('reports.stageRejected'),
                };
                return `
                <div class="pipeline-stage">
                  <div class="pipeline-stage-top">
                    <span class="pipeline-stage-label">${labels[stage]}</span>
                    <span class="pipeline-stage-count">${count}</span>
                  </div>
                  <div class="pipeline-bar-track">
                    <div class="pipeline-bar-fill pipeline-${stage}" style="width:${pct}%"></div>
                  </div>
                  <div class="pipeline-pct">${pct}%</div>
                </div>
              `;
              })
              .join('')}
          </div>
        </div>

        <!-- Model Perf Table -->
        <div class="chart-card" style="margin-top:0">
          <div class="chart-card-header">
            <h3 class="chart-title">${t('reports.perfTitle')}</h3>
          </div>
          <table class="perf-table">
            <thead>
              <tr>
                <th>${t('reports.thModel')}</th>
                <th>${t('reports.thProvider')}</th>
                <th>${t('reports.thLatency')}</th>
                <th>${t('reports.thContext')}</th>
                <th>${t('reports.thPricing')}</th>
                <th>${t('reports.thBestFor')}</th>
                <th>${t('reports.thStatus')}</th>
              </tr>
            </thead>
            <tbody>
              ${models
                .slice(0, 6)
                .map(
                  (m) => `
                <tr>
                  <td class="perf-model-name">${escapeHtml(m.name)}</td>
                  <td class="perf-provider">${escapeHtml(m.provider)}</td>
                  <td><span class="perf-latency">${escapeHtml(m.latency)}</span></td>
                  <td>${escapeHtml(m.contextWindow)}</td>
                  <td>${escapeHtml(m.pricing)}</td>
                  <td>${escapeHtml(m.recommendedFor)}</td>
                  <td><span class="perf-status perf-${escapeHtml(m.status?.toLowerCase())}">${escapeHtml(m.status)}</span></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <!-- Agent Activity -->
        <div class="chart-card" style="margin-top:0">
          <div class="chart-card-header">
            <h3 class="chart-title">${t('reports.agentsTitle')}</h3>
            <span class="chart-badge">${t('reports.agentsBadge').replace('{n}', agents.length).replace('{m}', agents.filter((a) => a.pinned).length)}</span>
          </div>
          <div class="agent-activity-grid">
            ${agents
              .slice(0, 8)
              .map(
                (a) => `
              <div class="agent-activity-card">
                <div class="agent-activity-avatar">${KairosIcons.get(a.avatar, 14)}</div>
                <div class="agent-activity-name">${escapeHtml(a.name)}</div>
                <div class="agent-activity-cat">${escapeHtml(a.category)}</div>
                <div class="agent-activity-msgs">${t('reports.msgsCount').replace('{n}', (a.history || []).length)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    bindEvents(container);
  }

  function renderKPI(label, value, icon, sub) {
    return `
      <div class="kpi-card">
        <div class="kpi-icon">${KairosIcons.get(icon, 18)}</div>
        <div class="kpi-value">${value}</div>
        <div class="kpi-label">${label}</div>
        <div class="kpi-sub">${sub}</div>
      </div>
    `;
  }

  function renderDonut(data) {
    if (!data.length) return '<div style="color:var(--k-t3);padding:var(--sp-4)">' + t('reports.noData') + '</div>';
    const total = data.reduce((sum, d) => sum + d.pct, 0);
    let cumulative = 0;
    const r = 60;
    const cx = 80;
    const cy = 80;
    const circumference = 2 * Math.PI * r;

    const segments = data.map((d, i) => {
      const offset = circumference - (d.pct / 100) * circumference;
      const rotation = (cumulative / total) * 360;
      cumulative += d.pct;
      return `
        <circle
          cx="${cx}" cy="${cy}" r="${r}"
          fill="none"
          stroke="${getChartColor(i)}"
          stroke-width="24"
          stroke-dasharray="${circumference}"
          stroke-dashoffset="${offset}"
          stroke-linecap="butt"
          transform="rotate(${rotation - 90} ${cx} ${cy})"
          style="transition: stroke-dashoffset 0.6s ease"
        />
      `;
    });

    return `
      <svg width="160" height="160" class="donut-svg" viewBox="0 0 160 160">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--k-s2)" stroke-width="24" />
        ${segments.join('')}
        <circle cx="${cx}" cy="${cy}" r="${r - 12}" fill="var(--k-s1)" />
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--k-t1)" font-size="18" font-weight="600">${total}%</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="var(--k-t3)" font-size="10">${t('reports.usedLabel')}</text>
      </svg>
    `;
  }

  function getChartColor(i) {
    const palette = [
      '#7C6EED',
      '#12A3FE',
      '#FFB520',
      '#22C55E',
      '#EF4444',
      '#F97316',
      '#EC4899',
      '#06B6D4',
    ];
    return palette[i % palette.length];
  }

  function formatNum(n) {
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
    return String(n);
  }

  function bindEvents(container) {
    const btnExport = container.querySelector('#btn-export-report');
    if (btnExport) {
      btnExport.addEventListener('click', () => {
        const analytics = Store.get('analytics') || {};
        const content =
          `Kairos AI — Analytics Report\nGenerated: ${new Date().toISOString()}\n\n` +
          `Total Generations: ${analytics.totalGenerations || 0}\n` +
          `Tokens Consumed: ${analytics.tokensConsumed || 0}\n` +
          `Estimated Cost: $${(analytics.estimatedCost || 0).toFixed(4)}\n` +
          `Avg ATS Score: ${(analytics.atsMatchAvg || 0).toFixed(1)}%\n`;
        const blob = new Blob([content], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `kairos_report_${Date.now()}.txt`;
        a.click();
      });
    }
  }

  return { render };
})();

// Published on window because app.js dispatches through `if (window.ReportsView)`.
// `const ReportsView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.ReportsView = ReportsView;
}

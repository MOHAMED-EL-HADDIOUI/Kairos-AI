// Kairos AI — Analytics & Enterprise Insights Dashboard View v4.0
// Every number shown is derived from the SQLite database (api_usage,
// job_applications, documents) via the authenticated IPC bridge. There is no
// hardcoded demo data: empty databases render honest empty states.
// XSS: DB-derived strings (model names) are written with textContent, never
// interpolated into HTML.
/* global Store, KairosIcons */

window.KairosAnalyticsView = {
  PALETTE: ['var(--k-violet)', 'var(--k-cyan)', 'var(--k-gold)', 'var(--k-success)', 'var(--k-red)', 'var(--k-blue)'],

  async _query(sql, params) {
    if (!window.cvgenie || !window.cvgenie.dbQuery) {
      return { success: false, rows: [] };
    }
    return window.cvgenie.dbQuery(sql, params);
  },

  async _loadData() {
    const userId = window.Store && Store.getCurrentUserId ? Store.getCurrentUserId() : 1;
    const empty = { tokens: 0, cost: 0, generations: 0 };

    const [usageRes, weeklyRes, modelRes, atsRes, funnelRes, docsRes] = await Promise.all([
      this._query(
        'SELECT COALESCE(SUM(tokens_total), 0) AS tokens, COALESCE(SUM(cost), 0) AS cost, COUNT(*) AS generations FROM api_usage WHERE user_id = ?',
        [userId]
      ),
      this._query(
        `SELECT strftime('%w', timestamp, 'unixepoch') AS dow, SUM(tokens_total) AS tokens, COUNT(*) AS count
         FROM api_usage WHERE user_id = ? AND timestamp >= strftime('%s', 'now') - 7 * 86400
         GROUP BY dow ORDER BY dow`,
        [userId]
      ),
      this._query(
        'SELECT model, SUM(tokens_total) AS tokens FROM api_usage WHERE user_id = ? GROUP BY model ORDER BY tokens DESC',
        [userId]
      ),
      this._query(
        'SELECT COUNT(*) AS scored, AVG(match_score) AS avg_match, MAX(match_score) AS peak FROM job_applications WHERE user_id = ? AND match_score IS NOT NULL AND deleted_at IS NULL',
        [userId]
      ),
      this._query(
        'SELECT stage, COUNT(*) AS count FROM job_applications WHERE user_id = ? AND deleted_at IS NULL GROUP BY stage',
        [userId]
      ),
      this._query(
        'SELECT COUNT(*) AS count FROM documents WHERE user_id = ? AND deleted_at IS NULL',
        [userId]
      ),
    ]);

    const usage = usageRes.success ? usageRes.rows[0] : empty;
    const weekly = weeklyRes.success ? weeklyRes.rows : [];
    const models = modelRes.success ? modelRes.rows : [];
    const ats = atsRes.success ? atsRes.rows[0] : { scored: 0 };
    const funnelRows = funnelRes.success ? funnelRes.rows : [];
    const docCount = docsRes.success && docsRes.rows[0] ? docsRes.rows[0].count : 0;

    // Funnel in pipeline order; unknown stages fall back to alphabetical order
    const STAGE_ORDER = ['wishlist', 'applied', 'interview', 'offer'];
    const funnel = STAGE_ORDER.map((s) => ({
      stage: s,
      count: (funnelRows.find((r) => String(r.stage || '').toLowerCase() === s) || {}).count || 0,
    })).filter((f) => f.count > 0);
    const funnelMax = funnel.length ? Math.max(...funnel.map((f) => f.count)) : 0;

    const totalTokens = Number(usage.tokens) || 0;
    const totalCost = Number(usage.cost) || 0;
    const generations = Number(usage.generations) || 0;
    const scoredJobs = Number(ats.scored) || 0;
    const avgAts = scoredJobs ? Math.round(Number(ats.avg_match)) : null;
    const peakAts = scoredJobs ? Math.round(Number(ats.peak)) : null;
    const offers = funnel.find((f) => f.stage === 'offer');
    const jobsTotal = funnelRows.reduce((sum, r) => sum + (Number(r.count) || 0), 0);
    const offerRate = jobsTotal && offers ? Math.round((offers.count / jobsTotal) * 1000) / 10 : null;

    return { weekly, models, totalTokens, totalCost, generations, scoredJobs, avgAts, peakAts, funnel, funnelMax, jobsTotal, offerRate, docCount };
  },

  // ── Chart builders (pure SVG generation from data) ──────────────────────
  _areaChart(weekly) {
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const points = DAYS.map((_, dow) => weekly.find((w) => String(w.dow) === String(dow)));
    const values = points.map((p) => Number((p && p.tokens) || 0));
    const max = Math.max(...values, 1);
    const W = 500;
    const H = 150;
    const coords = values.map((v, i) => ({
      x: Math.round((i / (DAYS.length - 1)) * (W - 80) + 40),
      y: Math.round(H - 30 - (v / max) * (H - 60)),
    }));

    const line = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const polyline = `0,${H} ${line} ${W},${H}`;

    return `
      <svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Weekly token velocity area chart">
        <defs>
          <linearGradient id="area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style="stop-color: var(--k-violet)" stop-opacity="0.4"/>
            <stop offset="100%" style="stop-color: var(--k-violet)" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        <line x1="0" y1="40" x2="${W}" y2="40" style="stroke: var(--k-border)" stroke-dasharray="4"/>
        <line x1="0" y1="80" x2="${W}" y2="80" style="stroke: var(--k-border)" stroke-dasharray="4"/>
        <line x1="0" y1="120" x2="${W}" y2="120" style="stroke: var(--k-border)" stroke-dasharray="4"/>
        <polygon points="${polyline}" fill="url(#area-grad)"/>
        <polyline points="${line}" fill="none" style="stroke: var(--k-violet)" stroke-width="3" stroke-linecap="round"/>
        ${coords.map((c, i) => `<circle cx="${c.x}" cy="${c.y}" r="${i === coords.length - 1 ? 5 : 4}" style="fill: var(--k-violet-light)"/>`).join('')}
      </svg>
    `;
  },

  _donut(segments) {
    const R = 40;
    const C = 2 * Math.PI * R;
    let offset = 0;
    const arcs = segments
      .map((s, i) => {
        const dash = (s.pct / 100) * C;
        const arc = `<circle cx="50" cy="50" r="${R}" fill="transparent" style="stroke: ${this.PALETTE[i % this.PALETTE.length]}" stroke-width="14" stroke-dasharray="${Math.max(dash - 2, 0)} ${C}" stroke-dashoffset="${-offset}"/>`;
        offset += dash;
        return arc;
      })
      .join('');

    return `
      <svg width="140" height="140" viewBox="0 0 100 100" role="img" aria-label="AI Model share donut chart">
        <circle cx="50" cy="50" r="${R}" fill="transparent" style="stroke: var(--k-s3)" stroke-width="14"/>
        ${arcs}
      </svg>
    `;
  },

  render(container, _state, _onNavigate) {
    container.innerHTML = `
      <div class="view-container analytics-view" role="region" aria-label="Analytics and Insights Dashboard">
        <div class="view-header">
          <div>
            <h2>Analytics & Enterprise Insights</h2>
            <p>Usage, token velocity, ATS match distributions, and application conversion — all computed from your local database.</p>
          </div>
          <div style="display: flex; gap: var(--sp-2);">
            <button class="btn btn-secondary" id="btn-export-csv" aria-label="Export analytics report as CSV">${KairosIcons.get('download', 13)} Export CSV Report</button>
            <button class="btn btn-gold" id="btn-refresh-analytics" aria-label="Refresh dashboard data">${KairosIcons.get('refresh', 13)} Refresh Metrics</button>
          </div>
        </div>

        <div class="analytics-metrics-row">
          <div class="stat-box hover-lift" tabindex="0">
            <div class="stat-title">Total Tokens Consumed</div>
            <div class="stat-value text-purple" data-kpi="tokens">—</div>
            <div class="stat-foot">${KairosIcons.get('zap', 12)} NVIDIA NIM & Local Engines</div>
          </div>
          <div class="stat-box hover-lift" tabindex="0">
            <div class="stat-title">Total API Cost</div>
            <div class="stat-value text-gold" data-kpi="cost">—</div>
            <div class="stat-foot">${KairosIcons.get('money', 12)} Actual spend tracked in api_usage</div>
          </div>
          <div class="stat-box hover-lift" tabindex="0">
            <div class="stat-title">Avg ATS Match Rate</div>
            <div class="stat-value text-green" data-kpi="ats">—</div>
            <div class="stat-foot" data-kpi="ats-note">${KairosIcons.get('trophy', 12)} Based on scored applications</div>
          </div>
          <div class="stat-box hover-lift" tabindex="0">
            <div class="stat-title">Generations Handled</div>
            <div class="stat-value" data-kpi="generations">—</div>
            <div class="stat-foot" data-kpi="generations-note">${KairosIcons.get('document', 12)} AI calls recorded locally</div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-4); margin-top: var(--sp-4);">
          <div class="analytics-chart-box" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4);">
            <div class="chart-box-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3);">
              <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">Weekly Token Consumption Velocity</h3>
              <span class="badge badge-purple">7-Day Trend</span>
            </div>
            <div id="analytics-weekly" style="width: 100%; height: 180px; display: flex; align-items: center; justify-content: center; color: var(--k-t3); font-size: var(--text-sm);">Loading...</div>
          </div>

          <div class="analytics-chart-box" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4);">
            <div class="chart-box-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3);">
              <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">AI Model Distribution Share</h3>
              <span class="badge badge-green" data-kpi="models-badge">—</span>
            </div>
            <div id="analytics-models" style="display: flex; align-items: center; gap: var(--sp-4); height: 180px; color: var(--k-t3); font-size: var(--text-sm);">Loading...</div>
          </div>
        </div>

        <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); margin-top: var(--sp-4);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3);">
            <div>
              <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">Application Conversion Funnel</h3>
              <p style="font-size: var(--text-xs); color: var(--k-t3);">Your tracked applications, from pipeline entry to offer.</p>
            </div>
            <span class="badge badge-gold" data-kpi="funnel-rate">—</span>
          </div>
          <div id="analytics-funnel" style="color: var(--k-t3); font-size: var(--text-sm);">Loading...</div>
        </div>
      </div>
    `;

    this._loadData().then((data) => {
      this._populate(container, data);
    });

    container.querySelector('#btn-export-csv')?.addEventListener('click', () => {
      this._loadData().then((data) => this._exportCsv(data));
    });

    container.querySelector('#btn-refresh-analytics')?.addEventListener('click', () => {
      this.render(container, _state, _onNavigate);
    });
  },

  _populate(container, data) {
    const { weekly, models, totalTokens, totalCost, generations, scoredJobs, avgAts, peakAts, funnel, funnelMax, offerRate } = data;
    const set = (sel, value) => {
      const el = container.querySelector(sel);
      if (el) el.textContent = value;
    };

    // KPI cards
    set('[data-kpi="tokens"]', totalTokens.toLocaleString());
    set('[data-kpi="cost"]', `$${totalCost.toFixed(4)}`);
    set('[data-kpi="generations"]', String(generations));
    const genNoteEl = container.querySelector('[data-kpi="generations-note"]');
    if (genNoteEl) genNoteEl.innerHTML = `${KairosIcons.get('document', 12)} ${data.docCount} documents saved`;
    set('[data-kpi="ats"]', scoredJobs ? `${avgAts}%` : '—');
    const atsNoteEl = container.querySelector('[data-kpi="ats-note"]');
    if (atsNoteEl) {
      atsNoteEl.innerHTML = scoredJobs
        ? `${KairosIcons.get('trophy', 12)} Peak: ${peakAts}% across ${scoredJobs} scored`
        : `${KairosIcons.get('trophy', 12)} Score applications to see match rates`;
    }

    // Weekly chart
    const weeklyEl = container.querySelector('#analytics-weekly');
    if (weeklyEl) {
      const hasWeekly = weekly.some((w) => Number(w.tokens) > 0);
      if (hasWeekly) {
        const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const labels = DAYS.map((d, i) => {
          const w = weekly.find((x) => String(x.dow) === String(i));
          const tokens = w ? Number(w.tokens) : 0;
          return `<span title="${tokens.toLocaleString()} tokens">${d}</span>`;
        }).join('');
        weeklyEl.innerHTML = `<div style="width: 100%; height: 180px; position: relative;">${this._areaChart(weekly)}</div><div style="display: flex; justify-content: space-between; font-size: 11px; color: var(--k-t3); margin-top: 8px;">${labels}</div>`;
      } else {
        weeklyEl.innerHTML = 'No token activity in the last 7 days.';
      }
    }

    // Model distribution
    const modelsEl = container.querySelector('#analytics-models');
    const badgeEl = container.querySelector('[data-kpi="models-badge"]');
    if (modelsEl) {
      if (models.length === 0) {
        modelsEl.textContent = 'No model usage recorded yet.';
        if (badgeEl) badgeEl.textContent = 'No data';
      } else {
        const total = models.reduce((s, m) => s + Number(m.tokens || 0), 0);
        const segments = models.slice(0, 6).map((m) => ({
          name: m.model,
          pct: total ? Math.round((Number(m.tokens) / total) * 1000) / 10 : 0,
          tokens: Number(m.tokens),
        }));
        if (badgeEl) badgeEl.textContent = `${segments.length} Models Active`;

        const legend = document.createElement('div');
        legend.style.cssText = 'flex: 1; display: flex; flex-direction: column; gap: 8px;';
        segments.forEach((s, i) => {
          const row = document.createElement('div');
          row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; font-size: var(--text-xs);';
          row.innerHTML = `
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="width: 10px; height: 10px; border-radius: var(--r-full); background: ${this.PALETTE[i % this.PALETTE.length]};"></span>
              <span style="color: var(--k-t1); font-weight: var(--fw-medium);"></span>
            </div>
            <span style="color: var(--k-t3); font-weight: var(--fw-semi);"></span>
          `;
          row.querySelector('span span').textContent = s.name;
          const pctEl = row.querySelector('span:last-child');
          pctEl.textContent = `${s.pct}% (${s.tokens.toLocaleString()} tok)`;
          legend.appendChild(row);
        });

        const donutWrap = document.createElement('div');
        donutWrap.style.cssText = 'position: relative; width: 140px; height: 140px; flex-shrink: 0;';
        donutWrap.innerHTML = `${this._donut(segments)}
          <div style="position: absolute; top:0; left:0; width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center;">
            <span style="font-size: var(--text-md); font-weight: var(--fw-black); color: var(--k-t1);"></span>
            <span style="font-size: 10px; color: var(--k-t3);">Tokens</span>
          </div>`;
        donutWrap.querySelector('span').textContent = this._formatCompact(total);

        modelsEl.innerHTML = '';
        modelsEl.appendChild(donutWrap);
        modelsEl.appendChild(legend);
      }
    }

    // Funnel
    const funnelEl = container.querySelector('#analytics-funnel');
    const funnelRateEl = container.querySelector('[data-kpi="funnel-rate"]');
    if (funnelEl) {
      if (funnel.length === 0) {
        funnelEl.textContent = 'No applications tracked yet. Add jobs to your pipeline to see conversion.';
        if (funnelRateEl) funnelRateEl.textContent = 'No data';
      } else {
        const STAGE_LABELS = { wishlist: 'Wishlist', applied: 'Applied', interview: 'Interview', offer: 'Offer' };
        funnelEl.innerHTML = '';
        const list = document.createElement('div');
        list.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';
        funnel.forEach((f) => {
          const pct = funnelMax ? Math.round((f.count / funnelMax) * 100) : 0;
          const row = document.createElement('div');
          row.style.cssText = 'display: flex; align-items: center; gap: var(--sp-3);';
          row.innerHTML = `
            <div style="width: 160px; font-size: var(--text-xs); font-weight: var(--fw-semi); color: var(--k-t1);"></div>
            <div style="flex: 1; background: var(--k-s2); height: 24px; border-radius: var(--r-sm); overflow: hidden; position: relative;">
              <div style="height: 100%; width: ${pct}%; background: linear-gradient(90deg, var(--k-violet) 0%, var(--k-cyan) 100%); transition: width 0.5s var(--ease-out);"></div>
              <span style="position: absolute; right: 10px; top: 3px; font-size: 11px; font-weight: var(--fw-bold); color: #fff;"></span>
            </div>`;
          row.querySelector('div div').textContent = STAGE_LABELS[f.stage] || f.stage;
          row.querySelector('span').textContent = `${f.count} (${pct}%)`;
          list.appendChild(row);
        });
        funnelEl.appendChild(list);
        if (funnelRateEl) {
          funnelRateEl.textContent = offerRate === null ? '—' : `${offerRate}% Offer Rate`;
        }
      }
    }
  },

  _formatCompact(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return String(n);
  },

  _exportCsv(data) {
    const lines = ['metric,value'];
    lines.push(`total_tokens,${data.totalTokens}`);
    lines.push(`total_cost,${data.totalCost}`);
    lines.push(`generations,${data.generations}`);
    lines.push(`documents,${data.docCount}`);
    if (data.scoredJobs) lines.push(`avg_ats_match,${data.avgAts}`);
    data.weekly.forEach((w) => lines.push(`weekly_tokens_day_${w.dow},${w.tokens || 0}`));
    data.models.forEach((m) => lines.push(`model_${m.model.replace(/[^a-zA-Z0-9_-]/g, '_')}_tokens,${m.tokens || 0}`));
    data.funnel.forEach((f) => lines.push(`funnel_${f.stage},${f.count}`));

    try {
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kairos-analytics-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (typeof Store !== 'undefined' && Store.showToast) {
        Store.showToast('Analytics CSV exported', 'success');
      }
    } catch (error) {
      console.error('[Analytics] CSV export failed:', error);
    }
  },
};

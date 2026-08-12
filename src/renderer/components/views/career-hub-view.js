// Kairos AI — Career Hub View v3.0
// Full Career CRM: Contacts, Interviews, Salary Tracker, Offer Comparison, Career Timeline
// XSS Protection: Contact names and interview data need escaping
// Last reviewed: 2026-07-26
/* global Store, KairosIcons, NIMClientWrapper */

const CareerHubView = (() => {
  let _activeTab = 'contacts';

  // Mock interview simulator state — question and feedback come from live AI
  // calls, never from hardcoded text.
  const _sim = { question: '', status: '' };

  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  const STATUS_LABELS = {
    Active: 'careerHub.statusActive',
    Upcoming: 'careerHub.statusUpcoming',
    Completed: 'careerHub.statusCompleted',
    Applied: 'careerHub.statusApplied',
    Interviewing: 'careerHub.statusInterviewing',
    Offer: 'careerHub.statusOffer',
    Rejected: 'careerHub.statusRejected',
  };

  const TYPE_LABELS = {
    'Initial Screen': 'careerHub.typeInitial',
    'Technical Deep-Dive': 'careerHub.typeDeepDive',
    'System Design': 'careerHub.typeSystem',
    Behavioral: 'careerHub.typeBehavioral',
    'Final Panel': 'careerHub.typeFinal',
  };

  const TABS = [
    { id: 'contacts', label: t('careerHub.tabContacts'), icon: 'user' },
    { id: 'interviews', label: t('careerHub.tabInterviews'), icon: 'microphone' },
    { id: 'interview-sim', label: t('careerHub.tabSim'), icon: 'robot' },
    { id: 'salary', label: t('careerHub.tabSalary'), icon: 'money' },
    { id: 'offers', label: t('careerHub.tabOffers'), icon: 'handshake' },
    { id: 'timeline', label: t('careerHub.tabTimeline'), icon: 'calendar' },
  ];

  function render(container) {
    container.innerHTML = `
      <div class="career-hub-layout">
        <div class="career-hub-header">
          <div>
            <h1 class="career-hub-title">${t('careerHub.title')}</h1>
            <p class="career-hub-subtitle">${t('careerHub.subtitle')}</p>
          </div>
          <button class="btn-hub-action" id="btn-hub-add">+ Add ${_activeTab === 'contacts' ? t('careerHub.addNounContact') : _activeTab === 'interviews' ? t('careerHub.addNounInterview') : t('careerHub.addNounItem')}</button>
        </div>

        <div class="career-hub-tabs">
          ${TABS.map(
            (t) => `
            <button class="career-hub-tab ${_activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">
              <span class="career-tab-icon">${KairosIcons.get(t.icon, 15)}</span>
              ${t.label}
            </button>
          `
          ).join('')}
        </div>

        <div class="career-hub-body" id="career-hub-body">
          ${renderTabContent()}
        </div>
      </div>

      <!-- Add Modal -->
      <div class="modal-backdrop hidden" id="hub-modal-backdrop">
        <div class="hub-modal" id="hub-modal">
          <div class="hub-modal-header">
            <h3 id="hub-modal-title">${t('careerHub.addContact')}</h3>
            <button class="hub-modal-close" id="btn-hub-modal-close">${KairosIcons.get('close', 14)}</button>
          </div>
          <div class="hub-modal-body" id="hub-modal-body"></div>
          <div class="hub-modal-footer">
            <button class="btn-modal-cancel" id="btn-hub-modal-cancel">${t('careerHub.cancelBtn')}</button>
            <button class="btn-modal-save" id="btn-hub-modal-save">${t('careerHub.saveBtn')}</button>
          </div>
        </div>
      </div>
    `;
    bindEvents(container);
  }

  function renderTabContent() {
    switch (_activeTab) {
      case 'contacts':
        return renderContacts();
      case 'interviews':
        return renderInterviews();
      case 'interview-sim':
        return renderInterviewSim();
      case 'salary':
        return renderSalary();
      case 'offers':
        return renderOffers();
      case 'timeline':
        return renderTimeline();
      default:
        return '';
    }
  }

  function renderInterviewSim() {
    const escapeHtml = (str) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

    const questionBox = _sim.question
      ? `<div style="background: var(--k-s2); padding: var(--sp-3); border-radius: var(--r-sm); font-size: var(--text-sm); line-height: 1.5; color: var(--k-t1);">${escapeHtml(_sim.question)}</div>`
      : `<div style="background: var(--k-s2); padding: var(--sp-3); border-radius: var(--r-sm); font-size: var(--text-sm); color: var(--k-t3);">${t('careerHub.simNoQuestion')}</div>`;

    const feedbackBox = _sim.status
      ? `<div style="background: var(--k-s2); padding: var(--sp-3); border-radius: var(--r-sm); font-size: var(--text-xs); color: var(--k-t2); overflow-y: auto; white-space: pre-wrap;">${escapeHtml(_sim.status)}</div>`
      : `<div style="flex: 1; background: var(--k-s2); padding: var(--sp-3); border-radius: var(--r-sm); font-size: var(--text-xs); color: var(--k-t3);">${t('careerHub.simFeedbackEmpty')}</div>`;

    return `
      <div style="display: flex; flex-direction: column; gap: var(--sp-4); height: 100%;">
        <div style="background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); display: flex; justify-content: space-between; align-items: center;">
          <div>
            <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">${t('careerHub.simTitle')}</h3>
            <p style="font-size: var(--text-xs); color: var(--k-t3);">${t('careerHub.simSubtitle')}</p>
          </div>
          <button class="btn-hub-action" id="btn-sim-start">▶ ${t('careerHub.simStartBtn')}</button>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-4); flex: 1;">
          <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3); display: flex; flex-direction: column; gap: var(--sp-3);">
            <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-violet-light);">${t('careerHub.simActiveQuestion')}</div>
            ${questionBox}
            <textarea id="sim-answer" placeholder="${t('careerHub.simPhAnswer')}" style="flex: 1; min-height: 90px; padding: var(--sp-3); background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-sm); color: var(--k-t1); resize: none;"></textarea>
            <button id="btn-sim-evaluate" style="padding: 10px; background: var(--k-violet); color: #fff; border: none; border-radius: var(--r-sm); font-weight: var(--fw-semi); cursor: pointer;">${t('careerHub.simEvaluateBtn')}</button>
          </div>

          <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3); display: flex; flex-direction: column; gap: var(--sp-2);">
            <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-gold);">${t('careerHub.simFeedbackTitle')}</div>
            ${feedbackBox}
          </div>
        </div>
      </div>
    `;
  }

  // ── CONTACTS ────────────────────────────────────────────────────────────
  function renderContacts() {
    const contacts = Store.get('careerContacts') || [];
    if (contacts.length === 0) {
      return `<div class="hub-empty"><div class="hub-empty-icon">${KairosIcons.get('user', 32)}</div><h3>${t('careerHub.emptyContactsTitle')}</h3><p>${t('careerHub.emptyContactsSub')}</p></div>`;
    }
    return `
      <div class="contacts-grid">
        ${contacts
          .map(
            (c) => `
          <div class="contact-card" data-contact-id="${escapeAttr(c.id)}">
            <div class="contact-card-header">
              <div class="contact-avatar">${escapeHtml(getInitials(c.name))}</div>
              <div class="contact-info">
                <div class="contact-name">${escapeHtml(c.name)}</div>
                <div class="contact-role">${escapeHtml(c.title)}</div>
                <div class="contact-company">${escapeHtml(c.company)}</div>
              </div>
              <div class="contact-status contact-status-${escapeAttr(c.status?.toLowerCase())}">${t(STATUS_LABELS[c.status] || 'careerHub.statusActive')}</div>
            </div>
            <div class="contact-tags">
              ${(c.tags || []).map((tag) => `<span class="contact-tag">${escapeHtml(tag)}</span>`).join('')}
            </div>
            <div class="contact-meta">
              <span class="contact-meta-item">${KairosIcons.get('mail', 13)} ${escapeHtml(c.email || '—')}</span>
              <span class="contact-meta-item">${KairosIcons.get('calendar', 13)} ${t('careerHub.lastLabel')}: ${escapeHtml(c.lastContact || t('careerHub.neverLabel'))}</span>
            </div>
            ${c.notes ? `<p class="contact-notes">${escapeHtml(c.notes)}</p>` : ''}
            <div class="contact-actions">
              <button class="btn-contact-action" data-email="${escapeAttr(c.email || '')}>${t('careerHub.emailBtn')}</button>
              <button class="btn-contact-action" data-delete-contact="${escapeAttr(c.id)}">${t('careerHub.deleteBtn')}</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  // ── INTERVIEWS ──────────────────────────────────────────────────────────
  function renderInterviews() {
    const interviews = Store.get('careerInterviews') || [];
    const upcoming = interviews.filter((i) => i.status === 'Upcoming');
    const completed = interviews.filter((i) => i.status === 'Completed');

    return `
      <div class="interviews-layout">
        ${
          upcoming.length > 0
            ? `
          <h3 class="interviews-section-label">${t('careerHub.upcomingCount').replace('{n}', upcoming.length)}</h3>
          <div class="interviews-list">
            ${upcoming.map((i) => renderInterviewCard(i, true)).join('')}
          </div>
        `
            : ''
        }
        ${
          completed.length > 0
            ? `
          <h3 class="interviews-section-label" style="margin-top:var(--sp-6)">${t('careerHub.completedCount').replace('{n}', completed.length)}</h3>
          <div class="interviews-list">
            ${completed.map((i) => renderInterviewCard(i, false)).join('')}
          </div>
        `
            : ''
        }
        ${interviews.length === 0 ? `<div class="hub-empty"><div class="hub-empty-icon">${KairosIcons.get('microphone', 32)}</div><h3>${t('careerHub.emptyInterviewsTitle')}</h3><p>${t('careerHub.emptyInterviewsSub')}</p></div>` : ''}
      </div>
    `;
  }

  function renderInterviewCard(interview, isUpcoming) {
    const urgency = isUpcoming ? 'interview-upcoming' : 'interview-done';
    return `
      <div class="interview-card ${urgency}">
        <div class="interview-card-left">
          <div class="interview-company-logo">${escapeHtml((interview.company || '?')[0])}</div>
        </div>
        <div class="interview-card-body">
          <div class="interview-top-row">
            <span class="interview-company">${escapeHtml(interview.company)}</span>
            <span class="interview-type-badge">${t(TYPE_LABELS[interview.type] || interview.type)}</span>
          </div>
          <div class="interview-role">${escapeHtml(interview.role)}</div>
          <div class="interview-details-row">
            <span class="interview-detail-item">${KairosIcons.get('calendar', 13)} ${escapeHtml(interview.date)}</span>
            <span class="interview-detail-item">${KairosIcons.get('clock', 13)} ${escapeHtml(interview.time)}</span>
            <span class="interview-detail-item">${KairosIcons.get('video', 13)} ${escapeHtml(interview.format)}</span>
          </div>
          <div class="interview-detail-item">${KairosIcons.get('user', 13)} ${escapeHtml(interview.interviewer)}</div>
          ${interview.notes ? `<p class="interview-notes">${escapeHtml(interview.notes)}</p>` : ''}
        </div>
        <div class="interview-card-actions">
          <button class="btn-interview-action" data-delete-interview="${escapeAttr(interview.id)}">${t('careerHub.deleteBtn')}</button>
          ${isUpcoming ? `<button class="btn-interview-action primary" data-complete-interview="${escapeAttr(interview.id)}">${t('careerHub.markDoneBtn')}</button>` : ''}
        </div>
      </div>
    `;
  }

  // ── SALARY ───────────────────────────────────────────────────────────────
  function renderSalary() {
    const benchmarks = Store.get('salaryBenchmarks') || [];
    const maxComp = benchmarks.reduce((m, b) => Math.max(m, b.totalComp), 0) || 1;

    return `
      <div class="salary-layout">
        <div class="salary-summary-row">
          <div class="salary-stat-card">
            <div class="salary-stat-label">${t('careerHub.medLabel')}</div>
            <div class="salary-stat-value">${formatCurrency(calcMedian(benchmarks.map((b) => b.base)))}</div>
            <div class="salary-stat-sub">${t('careerHub.baseSalary')}</div>
          </div>
          <div class="salary-stat-card">
            <div class="salary-stat-label">${t('careerHub.totalMedLabel')}</div>
            <div class="salary-stat-value">${formatCurrency(calcMedian(benchmarks.map((b) => b.totalComp)))}</div>
            <div class="salary-stat-sub">${t('careerHub.totalMedSub')}</div>
          </div>
          <div class="salary-stat-card">
            <div class="salary-stat-label">${t('careerHub.trackedOffers')}</div>
            <div class="salary-stat-value">${benchmarks.length}</div>
            <div class="salary-stat-sub">${t('careerHub.acrossCompanies').replace('{n}', [...new Set(benchmarks.map((b) => b.company))].length)}</div>
          </div>
        </div>

        <h3 class="salary-table-title">${t('careerHub.compBreakdown')}</h3>
        <div class="salary-table-wrap">
          <table class="salary-table">
            <thead>
              <tr>
                <th>${t('careerHub.colCompany')}</th>
                <th>${t('careerHub.colRole')}</th>
                <th>${t('careerHub.colLevel')}</th>
                <th>${t('careerHub.colBase')}</th>
                <th>${t('careerHub.colEquity')}</th>
                <th>${t('careerHub.colBonus')}</th>
                <th>${t('careerHub.colTotalComp')}</th>
                <th>${t('careerHub.colLocation')}</th>
              </tr>
            </thead>
            <tbody>
              ${benchmarks
                .map(
                  (b) => `
                <tr class="salary-row">
                  <td class="salary-company">${b.company}</td>
                  <td>${b.role}</td>
                  <td><span class="salary-level-badge">${b.level}</span></td>
                  <td>${formatCurrency(b.base)}</td>
                  <td>${formatCurrency(b.equity)} ${t('careerHub.per4yr')}</td>
                  <td>${formatCurrency(b.bonus)}</td>
                  <td class="salary-total">${formatCurrency(b.totalComp)}</td>
                  <td>${b.location}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <!-- Visual bars -->
        <h3 class="salary-table-title" style="margin-top:var(--sp-6)">${t('careerHub.compComparison')}</h3>
        <div class="salary-bars">
          ${benchmarks
            .map(
              (b) => `
            <div class="salary-bar-row">
              <div class="salary-bar-label">${b.company}</div>
              <div class="salary-bar-track">
                <div class="salary-bar-fill" style="width:${Math.round((b.totalComp / maxComp) * 100)}%"></div>
              </div>
              <div class="salary-bar-value">${formatCurrency(b.totalComp)}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  // ── OFFERS ───────────────────────────────────────────────────────────────
  function renderOffers() {
    const jobs = (Store.get('jobApplications') || []).filter((j) => j.stage === 'offer');
    const benchmarks = Store.get('salaryBenchmarks') || [];

    if (jobs.length === 0) {
      return `<div class="hub-empty"><div class="hub-empty-icon">${KairosIcons.get('handshake', 32)}</div><h3>${t('careerHub.emptyOffersTitle')}</h3><p>${t('careerHub.emptyOffersSub')}</p></div>`;
    }

    return `
      <div class="offers-layout">
        <div class="offers-grid">
          ${jobs
            .map((job) => {
              const bm = benchmarks.find((b) => b.company === job.company);
              return `
              <div class="offer-card">
                <div class="offer-card-header">
                  <div class="offer-company-logo">${escapeHtml(job.company[0])}</div>
                  <div>
                    <div class="offer-company">${escapeHtml(job.company)}</div>
                    <div class="offer-role">${escapeHtml(job.role)}</div>
                  </div>
                  <div class="offer-match-score ${job.matchScore >= 90 ? 'score-high' : 'score-med'}">${job.matchScore}%</div>
                </div>

                <div class="offer-comp-row">
                  <div class="offer-comp-item">
                    <div class="offer-comp-label">${t('careerHub.salaryRange')}</div>
                    <div class="offer-comp-val">${escapeHtml(job.salary || '—')}</div>
                  </div>
                  ${
                    bm
                      ? `
                    <div class="offer-comp-item">
                      <div class="offer-comp-label">${t('careerHub.totalCompData')}</div>
                      <div class="offer-comp-val">${formatCurrency(bm.totalComp)}</div>
                    </div>
                  `
                      : ''
                  }
                </div>

                <div class="offer-tags">
                  ${(job.tags || []).map((tag) => `<span class="offer-tag">${escapeHtml(tag)}</span>`).join('')}
                </div>

                <div class="offer-notes">${escapeHtml(job.notes || t('careerHub.noNotesYet'))}</div>

                <div class="offer-actions">
                  <button class="btn-offer-accept">${KairosIcons.get('trophy', 13)} ${t('careerHub.acceptBtn')}</button>
                  <button class="btn-offer-decline">${t('careerHub.declineBtn')}</button>
                </div>
              </div>
            `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  // ── TIMELINE ─────────────────────────────────────────────────────────────
  function renderTimeline() {
    const jobs = Store.get('jobApplications') || [];
    const interviews = Store.get('careerInterviews') || [];

    const events = [
      ...jobs.map((j) => ({
        date: j.date,
        type: 'application',
        company: j.company,
        title: `${t('careerHub.appliedTo')} ${j.role}`,
        subtitle: j.company,
        icon: 'edit',
        color: 'violet',
      })),
      ...interviews.map((i) => ({
        date: i.date,
        type: 'interview',
        company: i.company,
        title: `${i.type} — ${i.company}`,
        subtitle: i.role,
        icon: 'microphone',
        color: 'electric',
      })),
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    if (events.length === 0) {
      return `<div class="hub-empty"><div class="hub-empty-icon">${KairosIcons.get('calendar', 32)}</div><h3>${t('careerHub.emptyTimelineTitle')}</h3><p>${t('careerHub.emptyTimelineSub')}</p></div>`;
    }

    return `
      <div class="timeline-layout">
        ${events
          .map(
            (ev, i) => `
          <div class="timeline-item" style="--delay:${i * 0.05}s">
            <div class="timeline-dot timeline-dot-${ev.color}">${KairosIcons.get(ev.icon, 14)}</div>
            <div class="timeline-connector ${i === events.length - 1 ? 'hidden' : ''}"></div>
            <div class="timeline-card">
              <div class="timeline-date">${escapeHtml(ev.date)}</div>
              <div class="timeline-title">${escapeHtml(ev.title)}</div>
              <div class="timeline-sub">${escapeHtml(ev.subtitle)}</div>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  // ── ADD MODAL ─────────────────────────────────────────────────────────────
  function showAddModal(container) {
    const backdrop = container.querySelector('#hub-modal-backdrop');
    const title = container.querySelector('#hub-modal-title');
    const body = container.querySelector('#hub-modal-body');
    if (!backdrop) return;

    title.textContent = _activeTab === 'contacts' ? t('careerHub.addContact') : _activeTab === 'interviews' ? t('careerHub.addInterview') : '';

    switch (_activeTab) {
      case 'contacts':
        body.innerHTML = `
          <div class="form-group"><label>${t('careerHub.labelFullName')}</label><input id="fm-name" class="form-input" placeholder="${t('careerHub.phJane')}"></div>
          <div class="form-group"><label>${t('careerHub.labelTitle')}</label><input id="fm-title" class="form-input" placeholder="${t('careerHub.phManager')}"></div>
          <div class="form-group"><label>${t('careerHub.labelCompany')}</label><input id="fm-company" class="form-input" placeholder="${t('careerHub.phAcme')}"></div>
          <div class="form-group"><label>${t('careerHub.labelEmail')}</label><input id="fm-email" type="email" class="form-input" placeholder="${t('careerHub.phEmail')}"></div>
          <div class="form-group"><label>${t('careerHub.labelLinkedin')}</label><input id="fm-linkedin" class="form-input" placeholder="${t('careerHub.phLinkedin')}"></div>
          <div class="form-group"><label>${t('careerHub.labelNotes')}</label><textarea id="fm-notes" class="form-input" rows="3" placeholder="${t('careerHub.phNotes')}"></textarea></div>
        `;
        break;
      case 'interviews':
        body.innerHTML = `
          <div class="form-group"><label>${t('careerHub.labelCompany')}</label><input id="fm-company" class="form-input" placeholder="${t('careerHub.phAcme')}"></div>
          <div class="form-group"><label>${t('careerHub.labelRole')}</label><input id="fm-role" class="form-input" placeholder="${t('careerHub.phRole')}"></div>
          <div class="form-group"><label>${t('careerHub.labelType')}</label>
            <select id="fm-type" class="form-input">
              <option value="Initial Screen">${t('careerHub.typeInitial')}</option><option value="Technical Deep-Dive">${t('careerHub.typeDeepDive')}</option>
              <option value="System Design">${t('careerHub.typeSystem')}</option><option value="Behavioral">${t('careerHub.typeBehavioral')}</option><option value="Final Panel">${t('careerHub.typeFinal')}</option>
            </select>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${t('careerHub.labelDate')}</label><input id="fm-date" type="date" class="form-input"></div>
            <div class="form-group"><label>${t('careerHub.labelTime')}</label><input id="fm-time" type="time" class="form-input"></div>
          </div>
          <div class="form-group"><label>${t('careerHub.labelInterviewers')}</label><input id="fm-interviewer" class="form-input" placeholder="${t('careerHub.phInterviewers')}"></div>
          <div class="form-group"><label>${t('careerHub.labelFormat')}</label><input id="fm-format" class="form-input" placeholder="${t('careerHub.phFormat')}"></div>
          <div class="form-group"><label>${t('careerHub.labelPrepNotes')}</label><textarea id="fm-notes" class="form-input" rows="3" placeholder="${t('careerHub.phPrepNotes')}"></textarea></div>
        `;
        break;
      default:
        body.innerHTML =
          '<p style="color:var(--k-t3);padding:var(--sp-4)">' + t('careerHub.addSoon') + '</p>';
    }

    backdrop.classList.remove('hidden');
  }

  // ── HELPERS ───────────────────────────────────────────────────────────────
  // XSS Protection: all user-supplied contact/interview/offer data is escaped
  // before it is interpolated into the DOM.
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }

  function getInitials(name) {
    return (name || '?')
      .split(' ')
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }

  function formatCurrency(val) {
    if (!val) return '—';
    return '$' + Number(val).toLocaleString('en-US');
  }

  function calcMedian(arr) {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function capitalizeFirst(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // ── AI INTERVIEW SIMULATOR ────────────────────────────────────────────────
  // Both the question and the feedback are produced by the configured AI
  // provider. Without an API key the sim says so instead of fabricating.
  async function simCall(prompt) {
    const settings = Store.get('settings');
    if (!settings || !settings.apiKey) {
      return { error: t('careerHub.simNoApiKey') };
    }
    try {
      const res = await NIMClientWrapper.generate('Career Hub', 'Mock Interview', prompt, settings);
      return { content: res.latex || res.content || '' };
    } catch (e) {
      return { error: String(e?.message || t('careerHub.simAiFailed')) };
    }
  }

  function startSim(container) {
    const btn = container.querySelector('#btn-sim-start');
    if (btn) {
      btn.disabled = true;
      btn.textContent = t('careerHub.simGenerating');
    }
    _sim.status = '';
    render(container);

    simCall(
      'Act as a technical interviewer. Ask ONE concise, realistic interview question (behavioral or technical) that a candidate should answer using the STAR format. Output only the question.'
    ).then((res) => {
      _sim.question = res.error ? '' : res.content.trim();
      _sim.status = res.error || '';
      render(container);
    });
  }

  function evaluateSim(container) {
    const answer = (container.querySelector('#sim-answer')?.value || '').trim();
    if (!_sim.question) {
      _sim.status = t('careerHub.simNeedStart');
      render(container);
      return;
    }
    if (!answer) {
      _sim.status = t('careerHub.simNeedAnswer');
      render(container);
      return;
    }

    const btn = container.querySelector('#btn-sim-evaluate');
    if (btn) {
      btn.disabled = true;
      btn.textContent = t('careerHub.simEvaluating');
    }
    _sim.status = '';

    simCall(
      `Interview question: ${_sim.question}\n\nCandidate answer:\n${answer}\n\nScore the answer using the STAR framework. Output ONLY: a line "Situation Clarity: X%" then "Action Specificity: X%" then "Quantified Result: X%" then 2-4 sentences of specific, actionable feedback based strictly on the answer given.`
    ).then((res) => {
      _sim.status = res.error || res.content.trim();
      render(container);
    });
  }

  function bindEvents(container) {
    // Tab switching
    container.querySelectorAll('.career-hub-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        _activeTab = tab.dataset.tab;
        render(container);
      });
    });

    // Add button
    const btnAdd = container.querySelector('#btn-hub-add');
    if (btnAdd) btnAdd.addEventListener('click', () => showAddModal(container));

    // Modal close
    const btnClose = container.querySelector('#btn-hub-modal-close');
    const btnCancel = container.querySelector('#btn-hub-modal-cancel');
    const btnSave = container.querySelector('#btn-hub-modal-save');
    const backdrop = container.querySelector('#hub-modal-backdrop');

    if (btnClose) btnClose.addEventListener('click', () => backdrop?.classList.add('hidden'));
    if (btnCancel) btnCancel.addEventListener('click', () => backdrop?.classList.add('hidden'));

    if (btnSave) {
      btnSave.addEventListener('click', () => {
        saveModalData(container);
        backdrop?.classList.add('hidden');
        render(container);
      });
    }

    // Delete contact
    container.querySelectorAll('[data-delete-contact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Store.deleteCareerContact(btn.dataset.deleteContact);
        render(container);
      });
    });

    // Delete interview
    container.querySelectorAll('[data-delete-interview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Store.deleteInterview(btn.dataset.deleteInterview);
        render(container);
      });
    });

    // Complete interview
    container.querySelectorAll('[data-complete-interview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Store.updateInterview(btn.dataset.completeInterview, { status: 'Completed' });
        render(container);
      });
    });

    // Interview simulator
    container.querySelector('#btn-sim-start')?.addEventListener('click', () => startSim(container));
    container.querySelector('#btn-sim-evaluate')?.addEventListener('click', () =>
      evaluateSim(container)
    );
  }

  function saveModalData(container) {
    const v = (id) => (container.querySelector('#' + id)?.value || '').trim();
    if (_activeTab === 'contacts') {
      if (!v('fm-name')) return;
      Store.addCareerContact({
        name: v('fm-name'),
        title: v('fm-title'),
        company: v('fm-company'),
        email: v('fm-email'),
        linkedin: v('fm-linkedin'),
        notes: v('fm-notes'),
        tags: ['New Contact'],
        lastContact: new Date().toISOString().split('T')[0],
        status: 'Active',
      });
    } else if (_activeTab === 'interviews') {
      if (!v('fm-company')) return;
      Store.addInterview({
        company: v('fm-company'),
        role: v('fm-role'),
        type: v('fm-type'),
        date: v('fm-date'),
        time: v('fm-time'),
        interviewer: v('fm-interviewer'),
        format: v('fm-format'),
        notes: v('fm-notes'),
        status: 'Upcoming',
      });
    }
  }

  return { render };
})();

// Published on window because app.js dispatches through `if (window.CareerHubView)`.
// `const CareerHubView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.CareerHubView = CareerHubView;
}

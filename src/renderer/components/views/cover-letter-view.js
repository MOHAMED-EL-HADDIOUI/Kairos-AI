// Kairos AI — Cover Letter View v3.0
// XSS Protection: All AI-generated content escaped via escapeHtml() function
// Last reviewed: 2026-07-26
/* global Store, NIMClient, KairosIcons */

const CoverLetterView = (() => {
  let _streaming = false;
  let _output = '';

  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  const TONES = [
    { id: 'Professional', label: t('coverLetter.toneProfessional') },
    { id: 'Confident', label: t('coverLetter.toneConfident') },
    { id: 'Conversational', label: t('coverLetter.toneConversational') },
    { id: 'Enthusiastic', label: t('coverLetter.toneEnthusiastic') },
    { id: 'Concise', label: t('coverLetter.toneConcise') },
  ];
  const LENGTHS = [
    { id: 'Short (150 words)', label: t('coverLetter.lengthShort') },
    { id: 'Standard (250 words)', label: t('coverLetter.lengthStandard') },
    { id: 'Detailed (400 words)', label: t('coverLetter.lengthDetailed') },
  ];

  function render(container) {
    container.innerHTML = `
      <div class="cl-layout">
        <!-- Left: Form -->
        <section class="cl-form-panel">
          <div class="cl-form-header">
            <div class="cl-form-icon">${KairosIcons.get('mail', 22)}</div>
            <div>
              <h2 class="cl-form-title">${t('coverLetter.title')}</h2>
              <p class="cl-form-sub">${t('coverLetter.subtitle')}</p>
            </div>
          </div>

          <div class="cl-form-body">
            <div class="form-group">
              <label class="form-label">${t('coverLetter.labelJobTitle')}</label>
              <input id="cl-job-title" class="form-input" placeholder="${t('coverLetter.phJobTitle')}" />
            </div>
            <div class="form-group">
              <label class="form-label">${t('coverLetter.labelCompany')}</label>
              <input id="cl-company" class="form-input" placeholder="${t('coverLetter.phCompany')}" />
            </div>
            <div class="form-group">
              <label class="form-label">${t('coverLetter.labelManager')}</label>
              <input id="cl-manager" class="form-input" placeholder="${t('coverLetter.phManager')}" />
            </div>
            <div class="form-group">
              <label class="form-label">${t('coverLetter.labelJd')}</label>
              <textarea id="cl-jd" class="form-input" rows="5" placeholder="${t('coverLetter.phJd')}"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">${t('coverLetter.labelAchievements')}</label>
              <textarea id="cl-achievements" class="form-input" rows="4" placeholder="${t('coverLetter.phAchievements')}"></textarea>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">${t('coverLetter.labelTone')}</label>
                <select id="cl-tone" class="form-input">
                  ${TONES.map((toneOpt) => `<option value="${toneOpt.id}">${toneOpt.label}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">${t('coverLetter.labelLength')}</label>
                <select id="cl-length" class="form-input">
                  ${LENGTHS.map((lenOpt) => `<option value="${lenOpt.id}">${lenOpt.label}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">${t('coverLetter.labelWhy')}</label>
              <textarea id="cl-why" class="form-input" rows="2" placeholder="${t('coverLetter.phWhy')}"></textarea>
            </div>
          </div>

          <div class="cl-form-actions">
            <button class="btn-cl-generate" id="btn-cl-generate">
              <span id="cl-gen-icon">${KairosIcons.get('sparkle', 14)}</span>
              <span id="cl-gen-label">${t('coverLetter.genBtn')}</span>
            </button>
            <button class="btn-cl-secondary" id="btn-cl-clear">${t('coverLetter.clearBtn')}</button>
          </div>
        </section>

        <!-- Right: Preview -->
        <section class="cl-preview-panel">
          <div class="cl-preview-toolbar">
            <span class="cl-preview-label">${t('coverLetter.previewLabel')}</span>
            <div class="cl-preview-actions">
              <button class="btn-cl-tool" id="btn-cl-copy" title="${t('coverLetter.copyTitle')}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                ${t('coverLetter.copyBtn')}
              </button>
              <button class="btn-cl-tool" id="btn-cl-download" title="${t('coverLetter.saveTitle')}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                ${t('coverLetter.downloadBtn')}
              </button>
            </div>
          </div>

          <div class="cl-preview-body" id="cl-preview-body">
            ${
              _output
                ? `<pre class="cl-output-text">${escapeHtml(_output)}</pre>`
                : `
              <div class="cl-preview-placeholder">
                <div class="cl-preview-placeholder-icon">${KairosIcons.get('mail', 40)}</div>
                <h3>${t('coverLetter.placeholderTitle')}</h3>
                <p>${t('coverLetter.placeholderSub')}</p>
              </div>
            `
            }
          </div>
        </section>
      </div>
    `;
    bindEvents(container);
  }

  function bindEvents(container) {
    const btnGenerate = container.querySelector('#btn-cl-generate');
    const btnClear = container.querySelector('#btn-cl-clear');
    const btnCopy = container.querySelector('#btn-cl-copy');
    const btnDownload = container.querySelector('#btn-cl-download');

    if (btnGenerate) btnGenerate.addEventListener('click', () => generate(container));
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        _output = '';
        render(container);
      });
    }
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (_output) {
          navigator.clipboard.writeText(_output);
          showToast(t('coverLetter.toastCopied'), 'success');
        }
      });
    }
    if (btnDownload) {
      btnDownload.addEventListener('click', () => {
        if (_output) {
          const blob = new Blob([_output], { type: 'text/plain' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `cover_letter_${Date.now()}.txt`;
          a.click();
        }
      });
    }
  }

  async function generate(container) {
    if (_streaming) return;
    const get = (id) => (container.querySelector('#' + id)?.value || '').trim();

    const jobTitle = get('cl-job-title');
    const company = get('cl-company');
    const jd = get('cl-jd');
    const achievements = get('cl-achievements');

    if (!jobTitle || !company) {
      showToast(t('coverLetter.toastFill'), 'warning');
      return;
    }

    const settings = Store.getSettings();
    if (!settings.apiKey) {
      showToast(t('coverLetter.toastApiKey'), 'warning');
      return;
    }

    const manager = get('cl-manager');
    const tone = get('cl-tone') || 'Professional';
    const length = get('cl-length') || 'Standard (250 words)';
    const why = get('cl-why');

    const prompt = `Write a ${tone.toLowerCase()} cover letter for the position of ${jobTitle} at ${company}.
${manager ? `Addressed to: ${manager}` : ''}

Job Requirements:
${jd || 'Not specified.'}

My Key Achievements:
${achievements || 'Not specified.'}

${why ? `Why I want to work at ${company}: ${why}` : ''}

Instructions:
- Target length: ${length}
- Tone: ${tone}
- Use a compelling opening hook
- Include specific, quantified achievements
- Show genuine enthusiasm for the company
- End with a confident call to action
- Do NOT include placeholder text like [Your Name] — write it as a polished draft
- Format with proper paragraphs, no headers`;

    // ── PROMPT GUARD, RATE LIMITING & BUDGET CHECK ────────────────────────
    try {
      const userId = Store.getCurrentUserId();

      // Screen for prompt injection before anything is spent. This view calls
      // NIMClient directly rather than going through NIMClientWrapper, so it
      // has to run the guard itself. The whole assembled prompt is screened,
      // not just one field — the job description is pasted from an external
      // posting and is the most likely carrier here.
      if (window.PromptGuardClient) {
        const validation = await window.PromptGuardClient.validateInput(prompt, {
          userId,
          operation: 'coverLetter',
        });
        if (validation.blocked) {
          const message = await window.PromptGuardClient.getUserMessage(validation.violations);
          showToast(message, 'error');
          return;
        }
      }

      // Check rate limits
      const rateLimitCheck = await window.cvgenie.rateLimit.check(userId, 'coverLetter');
      if (!rateLimitCheck.allowed) {
        const retryMinutes = Math.ceil(rateLimitCheck.retryAfter / 60);
        showToast(
          `t('coverLetter.rateLimitExceeded').replace('{n}', rateLimitCheck.reason).replace('{m}', retryMinutes)`,
          'error'
        );
        return;
      }

      // Estimate cost
      const estimate = await window.cvgenie.cost.estimate('coverLetter', {
        inputSize: prompt.length,
        provider: 'nvidia-nim',
        model: settings.model || 'meta/llama-3.1-70b-instruct',
      });

      // Check budget
      const budgetCheck = await window.cvgenie.budget.check(userId, estimate.estimatedCost);
      if (!budgetCheck.allowed) {
        showToast(
          `t('coverLetter.budgetLimit').replace('{n}', budgetCheck.reason).replace('{c}', budgetCheck.current).replace('{l}', budgetCheck.limit)`,
          'error'
        );
        return;
      }

      // Show budget alerts if any
      if (budgetCheck.alerts && budgetCheck.alerts.length > 0) {
        for (const alert of budgetCheck.alerts) {
          showToast(alert.message, alert.level === 'high' ? 'warning' : 'info');
        }
      }

      // Show confirmation if needed
      if (budgetCheck.requiresConfirmation || estimate.estimatedCost >= 0.05) {
        const budgetSummary = await window.cvgenie.budget.getSummary(userId);
        const confirmed = await window.CostConfirmation.show(estimate, budgetSummary);
        if (!confirmed) {
          showToast(t('coverLetter.toastCancelled'), 'info');
          return;
        }
      }

      // Record rate limit usage
      await window.cvgenie.rateLimit.record(userId, 'coverLetter');
    } catch (e) {
      showToast(`${t('coverLetter.toastError')}: ${e.message}`, 'error');
      return;
    }
    // ────────────────────────────────────────────────────────────────────────

    const btnLabel = container.querySelector('#cl-gen-label');
    const btnIcon = container.querySelector('#cl-gen-icon');
    const preview = container.querySelector('#cl-preview-body');

    if (btnLabel) btnLabel.textContent = t('coverLetter.generating');
    if (btnIcon) btnIcon.style.opacity = '0.5';

    preview.innerHTML = `<pre class="cl-output-text cl-streaming" id="cl-streaming-text"></pre>`;
    const streamEl = preview.querySelector('#cl-streaming-text');

    _output = '';
    _streaming = true;

    const startTime = Date.now();

    try {
      const stream = await NIMClient.streamChat(
        {
          model: settings.model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.6,
          apiKey: settings.apiKey,
        },
        (token) => {
          _output += token;
          if (streamEl) streamEl.textContent = _output;
        }
      );

      // Calculate actual cost from the token counts the API reported.
      const duration = Date.now() - startTime;
      const userId = Store.getCurrentUserId();
      const inputTokens = stream.promptTokens || Math.floor(prompt.length / 4);
      const outputTokens = stream.completionTokens || Math.floor(_output.length / 4);
      const totalTokens = inputTokens + outputTokens;

      const costDetails = await window.cvgenie.cost.calculateActual(inputTokens, outputTokens, {
        provider: 'nvidia-nim',
        model: settings.model || 'meta/llama-3.1-70b-instruct',
      });

      // Record cost
      await window.cvgenie.cost.record(
        userId,
        'coverLetter',
        { estimatedCost: costDetails.totalCost },
        costDetails
      );

      // Track in Store
      Store.addUsage(totalTokens, costDetails.totalCost);

      console.log('[Cover Letter] Generated in', duration, 'ms. Cost:', costDetails.totalCost);
    } catch (err) {
      showToast(`${t('coverLetter.toastError')}: ${err.message}`, 'error');
    } finally {
      _streaming = false;
      if (btnLabel) btnLabel.textContent = t('coverLetter.genBtn');
      if (btnIcon) {
        btnIcon.innerHTML = KairosIcons.get('sparkle', 14);
        btnIcon.style.opacity = '';
      }
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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

// Published on window because app.js dispatches through `if (window.CoverLetterView)`.
// `const CoverLetterView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.CoverLetterView = CoverLetterView;
}

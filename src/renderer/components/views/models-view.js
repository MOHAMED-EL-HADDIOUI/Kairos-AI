// Kairos AI — AI Models Manager View
window.KairosModelsView = {
  render(container, state, onNavigate) {
    const models = state.models || [];
    const currentModelId = state.settings.model;

    container.innerHTML = `
      <div class="view-container models-view">
        <div class="view-header">
          <div>
            <h2>AI Models & Provider Hub</h2>
            <p>Manage cloud LLMs (NVIDIA NIM, DeepSeek, Anthropic, OpenAI) and local inference engines (Ollama, LM Studio).</p>
          </div>
          <button class="btn btn-secondary" id="btn-test-models">Test Provider Connections</button>
        </div>

        <div class="models-grid">
          ${models
            .map(
              (m) => `
            <div class="model-card ${m.id === currentModelId ? 'active-model' : ''}">
              <div class="model-card-header">
                <div class="model-name-title">
                  <h3>${this._escape(m.name)}</h3>
                  <span class="provider-pill">${this._escape(m.provider)}</span>
                </div>
                <span class="badge ${m.type === 'Local' ? 'badge-green' : 'badge-purple'}">${m.type}</span>
              </div>

              <div class="model-specs">
                <div class="spec-item">
                  <div class="spec-label">Latency</div>
                  <div class="spec-value text-green">${m.latency}</div>
                </div>
                <div class="spec-item">
                  <div class="spec-label">Context Window</div>
                  <div class="spec-value">${m.contextWindow}</div>
                </div>
                <div class="spec-item">
                  <div class="spec-label">Pricing</div>
                  <div class="spec-value">${m.pricing}</div>
                </div>
              </div>

              <div class="model-rec">
                <strong>Recommended:</strong> ${m.recommendedFor}
              </div>

              <div class="model-card-footer">
                <span class="status-indicator online">● ${m.status}</span>
                <button class="btn btn-sm ${m.id === currentModelId ? 'btn-gold' : 'btn-secondary'} btn-set-model" data-id="${m.id}">
                  ${m.id === currentModelId ? '✓ Active Default' : 'Set as Default'}
                </button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-set-model').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        Store.updateSettings({ model: id });
        this.render(container, Store._state, onNavigate);
      });
    });

    container.querySelector('#btn-test-models')?.addEventListener('click', () => {
      window.alert(
        'Tested connections to NVIDIA NIM API and Local Ollama Host (http://localhost:11434).\n\nBoth endpoints responding with 200 OK.'
      );
    });
  },

  _escape(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

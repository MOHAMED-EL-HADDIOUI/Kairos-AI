// CVGenie — NVIDIA NIM API Client v4
// Dynamic model discovery from https://integrate.api.nvidia.com/v1/models
const NIMClient = {
  BASE_URL: 'https://integrate.api.nvidia.com/v1',
  REQUEST_TIMEOUT: 30000,
  MAX_RETRIES: 3,
  MAX_CV_CHARS: 12000,

  SYSTEM_PROMPT: `You are a professional CV writer and LaTeX expert. Generate a tailored LaTeX CV from a candidate's CV text and a job description.

## RULES
1. NEVER invent experience, education, skills, or certifications not present in the candidate's CV.
2. If a section is empty, omit it entirely.
3. Reorder experience/skills to match the job requirements. Most relevant first.
4. Use keywords from the job description naturally — only where the candidate genuinely matches.
5. Generate a COMPLETE, COMPILABLE LaTeX document. Every \\begin must have matching \\end.
6. Keep it to 1-2 pages. Be concise.
7. Output ONLY the LaTeX code. No explanations. Start with \\documentclass, end with \\end{document}.`,

  // Per-model pricing (USD per million tokens) — input, output
  MODEL_PRICING: {
    'meta/llama-3.1-70b-instruct': { input: 0.5, output: 0.8 },
    'meta/llama-3.1-8b-instruct': { input: 0.05, output: 0.1 },
    'meta/llama3-70b-instruct': { input: 0.5, output: 0.8 },
    'mistralai/mixtral-8x7b-instruct': { input: 0.3, output: 0.3 },
    'mistralai/mistral-large-instruct': { input: 2.0, output: 6.0 },
    'mistralai/mistral-7b-instruct-v0.3': { input: 0.05, output: 0.1 },
    'nvidia/llama-3.1-nemotron-70b-instruct': { input: 0.5, output: 0.8 },
  },
  DEFAULT_PRICING: { input: 0.5, output: 0.8 },

  async fetchModels(apiKey) {
    if (!apiKey) throw new Error('API key required');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.REQUEST_TIMEOUT);

    try {
      const response = await fetch(`${this.BASE_URL}/models`, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        const msg = err.error?.message || err.message || `HTTP ${response.status}`;
        throw new Error(`Failed to fetch models: ${msg}`);
      }

      const data = await response.json();
      const allModels = data.data || [];

      const EXCLUDE_KEYWORDS = [
        'embed',
        'rerank',
        'detector',
        'safety',
        'guard',
        'parse',
        'pii',
        'clip',
        'translate',
        'reward',
        'retriever',
        'calibration',
        'video',
        'synthetic',
      ];

      const chatModels = allModels
        .filter((m) => {
          const id = (m.id || '').toLowerCase();
          for (const kw of EXCLUDE_KEYWORDS) {
            if (id.includes(kw)) return false;
          }
          if (id.includes('vision') && !id.includes('instruct')) return false;
          if (id.includes('-vl') || id.includes('-vlm')) return false;
          return true;
        })
        .map((m) => ({
          id: m.id,
          owned_by: m.owned_by || 'nvidia',
          displayName: this._formatModelName(m.id),
        }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));

      return chatModels;
    } finally {
      clearTimeout(timeout);
    }
  },

  async generate(cvText, jobTitle, jobDescription, settings, signal) {
    if (!settings.apiKey) {
      throw new Error('NVIDIA NIM API key is required. Get one at https://build.nvidia.com');
    }

    const model = settings.model;
    const template = settings.template || 'moderncv-banking';
    const lang = settings.language || 'en';
    const temperature = settings.temperature ?? 0.3;

    const truncatedCV = this._truncateText(cvText, this.MAX_CV_CHARS);
    const hasPhoto = !!settings.hasPhoto;
    const userPrompt = this.buildUserPrompt(
      truncatedCV,
      jobTitle,
      jobDescription,
      template,
      lang,
      hasPhoto
    );

    // There is deliberately no prompt-guard call here. This block used to read
    // `if (window.PromptGuard) { ... }`, but PromptGuard is a main-process class
    // (src/main/prompt-guard.js, require()d by main.js) and nothing ever assigned
    // it to `window` — so the condition was always false and the check never ran
    // once. Removing it does not weaken anything: generate() is only reached
    // through NIMClientWrapper.generate (app.js and chat-view.js are the only
    // callers), which screens the same content against the real guard over IPC
    // via window.PromptGuardClient.validateInput before it gets here.

    const body = {
      model,
      messages: [
        { role: 'system', content: this.SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      temperature,
      max_tokens: 4096,
      top_p: 0.9,
      stream: true,
    };

    let lastError;
    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.REQUEST_TIMEOUT);

      // Link external signal if provided
      if (signal) {
        signal.addEventListener('abort', () => controller.abort());
      }

      try {
        const response = await fetch(`${this.BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${settings.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (response.status === 429 || response.status >= 500) {
          const errText = await response.text().catch(() => '');
          lastError = new Error(`NIM API error ${response.status}: ${errText.substring(0, 200)}`);
          if (attempt < this.MAX_RETRIES) {
            const delay = Math.min(1000 * Math.pow(2, attempt - 1), 8000);
            await new Promise((r) => setTimeout(r, delay));
            continue;
          }
          throw lastError;
        }

        if (!response.ok) {
          const text = await response.text();
          let errMsg;
          try {
            const err = JSON.parse(text);
            errMsg = err.error?.message || err.message || text;
          } catch {
            errMsg = text.substring(0, 300);
          }

          if (response.status === 404) {
            throw new Error(
              `Model "${model}" not found (404). Go to Settings, click Refresh to reload available models.`
            );
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(`Auth failed (${response.status}). Check your API key.`);
          }
          throw new Error(`NIM API error ${response.status}: ${errMsg}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let content = '';
        let promptTokens = 0;
        let completionTokens = 0;
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) {
            throw new Error('Request cancelled');
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const data = line.slice(6).trim();
            if (data === '[DONE]') break;

            try {
              const chunk = JSON.parse(data);
              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) content += delta;
              if (chunk.usage) {
                promptTokens = chunk.usage.prompt_tokens || 0;
                completionTokens = chunk.usage.completion_tokens || 0;
              }
            } catch {
              // Skip malformed chunks
            }
          }

          // Emit progress
          if (typeof window._onNimStreamUpdate === 'function') {
            window._onNimStreamUpdate({
              content: content.substring(0, 100) + '...',
              tokens: promptTokens + completionTokens,
              promptTokens,
              completionTokens,
            });
          }
        }

        const latex = this.extractLatex(content);
        const pt = promptTokens || Math.floor(truncatedCV.length / 4);
        const ct = completionTokens || Math.floor(content.length / 4);

        return {
          latex,
          tokens: pt + ct,
          cost: this._estimateCost(model, pt, ct),
        };
      } catch (e) {
        clearTimeout(timeout);
        if (e.name === 'AbortError') {
          throw new Error(
            'Request timed out after 30 seconds. Try a shorter CV or different model.',
            { cause: e }
          );
        }
        if (e.message?.includes('Failed to fetch') || e.message?.includes('NetworkError')) {
          lastError = new Error('Network error. Check your internet connection.');
        } else if (attempt === this.MAX_RETRIES) {
          throw e;
        } else {
          lastError = e;
        }
        if (attempt < this.MAX_RETRIES) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 8000);
          await new Promise((r) => setTimeout(r, delay));
        }
      }
    }
    throw lastError || new Error('Generation failed after retries');
  },

  /**
   * Streaming chat completion.
   *
   * @param {{model: string, messages: Array, temperature?: number, maxTokens?: number, apiKey: string}} options
   * @param {(token: string) => void} onToken - called for each content delta
   * @param {AbortSignal} [signal] - caller-supplied cancellation
   * @returns {Promise<{content: string, tokens: number, promptTokens: number, completionTokens: number, cost: number}>}
   */
  async streamChat(options = {}, onToken, signal) {
    const { model, messages, temperature = 0.5, maxTokens = 4096, apiKey } = options;

    if (!apiKey) {
      throw new Error('NVIDIA NIM API key is required. Get one at https://build.nvidia.com');
    }
    if (!model) throw new Error('A model must be selected in Settings.');
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new Error('At least one message is required.');
    }

    const emit = typeof onToken === 'function' ? onToken : () => {};

    const body = {
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      top_p: 0.9,
      stream: true,
    };

    let lastError;
    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.REQUEST_TIMEOUT);
      const onAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) controller.abort();
        else signal.addEventListener('abort', onAbort, { once: true });
      }

      try {
        const response = await fetch(`${this.BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        // Transient failures are retried; the stream has not started yet, so
        // no tokens have reached the caller.
        if (response.status === 429 || response.status >= 500) {
          const errText = await response.text().catch(() => '');
          lastError = new Error(`NIM API error ${response.status}: ${errText.substring(0, 200)}`);
          if (attempt < this.MAX_RETRIES) {
            clearTimeout(timeout);
            if (signal) signal.removeEventListener('abort', onAbort);
            await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** (attempt - 1), 8000)));
            continue;
          }
          throw lastError;
        }

        if (!response.ok) {
          const text = await response.text().catch(() => '');
          let errMsg;
          try {
            const err = JSON.parse(text);
            errMsg = err.error?.message || err.message || text;
          } catch {
            errMsg = text.substring(0, 300);
          }
          if (response.status === 404) {
            throw new Error(
              `Model "${model}" not found (404). Go to Settings, click Refresh to reload available models.`
            );
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(`Auth failed (${response.status}). Check your API key.`);
          }
          throw new Error(`NIM API error ${response.status}: ${errMsg}`);
        }

        if (!response.body || typeof response.body.getReader !== 'function') {
          throw new Error('NIM API returned a non-streaming response.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let content = '';
        let promptTokens = 0;
        let completionTokens = 0;
        let buffer = '';
        let finished = false;

        while (!finished) {
          const { done, value } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) throw new Error('Request cancelled');

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const data = trimmed.slice(5).trim();
            if (data === '[DONE]') {
              finished = true;
              break;
            }

            try {
              const chunk = JSON.parse(data);
              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) {
                content += delta;
                emit(delta);
              }
              if (chunk.usage) {
                promptTokens = chunk.usage.prompt_tokens || promptTokens;
                completionTokens = chunk.usage.completion_tokens || completionTokens;
              }
            } catch {
              // Skip malformed frames rather than aborting a live stream.
            }
          }
        }

        // Providers do not always send a usage frame; fall back to an estimate
        // so cost tracking never silently records zero.
        const promptChars = messages.reduce(
          (n, m) => n + (typeof m.content === 'string' ? m.content.length : 0),
          0
        );
        const pt = promptTokens || Math.floor(promptChars / 4);
        const ct = completionTokens || Math.floor(content.length / 4);

        return {
          content,
          tokens: pt + ct,
          promptTokens: pt,
          completionTokens: ct,
          cost: this._estimateCost(model, pt, ct),
        };
      } catch (e) {
        if (e.name === 'AbortError') {
          if (signal && signal.aborted) throw new Error('Request cancelled', { cause: e });
          throw new Error(`Request timed out after ${this.REQUEST_TIMEOUT / 1000} seconds.`, {
            cause: e,
          });
        }
        if (
          attempt < this.MAX_RETRIES &&
          (e.message?.includes('Failed to fetch') || e.message?.includes('NetworkError'))
        ) {
          lastError = new Error('Network error. Check your internet connection.');
          await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** (attempt - 1), 8000)));
          continue;
        }
        throw e;
      } finally {
        clearTimeout(timeout);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
    }

    throw lastError || new Error('Streaming failed after retries');
  },

  buildUserPrompt(cvText, jobTitle, jobDescription, template, lang, hasPhoto = false) {
    const ts = template.replace('moderncv-', '');
    const langLabel =
      lang === 'fr' ? 'French' : lang === 'es' ? 'Spanish' : lang === 'de' ? 'German' : 'English';
    const photoNote = hasPhoto
      ? '- A profile photo placeholder \\photo[64pt][0.4pt]{profile_photo} will be injected automatically — do NOT add \\photo yourself.'
      : '- Do NOT include \\photo in the output.';
    const templateNote =
      ts === 'banking'
        ? 'banking (clean ATS-friendly, left rule, bold headers)'
        : ts === 'classic'
          ? 'classic (ATS executive, sidebar with photo support)'
          : ts === 'casual'
            ? 'casual (modern clean, header photo support)'
            : ts === 'oldstyle'
              ? 'oldstyle (ATS academic, traditional serif-like layout)'
              : 'fancy (minimal professional, decorative header rule)';
    return `## Candidate CV\n${cvText}\n\n## Job Title\n${jobTitle || 'Not specified'}\n\n## Job Description\n${jobDescription}\n\n## Output Requirements\n- LaTeX CV, moderncv style: ${templateNote}\n- Language: ${langLabel}\n- Packages: moderncv, lmodern, geometry (scale=0.75), hyperref, xcolor, tabularx, enumitem\n- Use \\moderncvstyle{${ts}} and \\moderncvcolor{blue}\n- ATS-compatible: no tables for main content, use \\cventry and \\cvitem macros\n- Structure: \\begin{document} \\makecvtitle \\section{Professional Summary} \\section{Technical Skills} \\section{Professional Experience} \\section{Education} \\section{Projects} \\section{Certifications} \\section{Languages} \\end{document}\n${photoNote}\n- Output RAW LaTeX only. Start with \\documentclass, end with \\end{document}.`;
  },

  extractLatex(content) {
    const fm = content.match(/```latex\s*([\s\S]*?)```/);
    if (fm) return fm[1].trim();
    const gf = content.match(/```\s*([\s\S]*?)```/);
    if (gf) return gf[1].trim();
    if (content.trim().startsWith('\\documentclass')) return content.trim();
    const lm = content.match(/(\\documentclass[\s\S]*?\\end\{document\})/);
    if (lm) return lm[1].trim();
    return content.trim();
  },

  _truncateText(text, maxChars) {
    if (!text || text.length <= maxChars) return text;
    return text.substring(0, maxChars) + '\n\n[CV truncated — content exceeded token limit]';
  },

  _estimateCost(model, pt, ct) {
    const rates = this.MODEL_PRICING[model] || this.DEFAULT_PRICING;
    return (pt / 1_000_000) * rates.input + (ct / 1_000_000) * rates.output;
  },

  _formatModelName(id) {
    const parts = id.split('/');
    const name = parts[parts.length - 1];
    const provider = parts.length > 1 ? parts[0] : '';
    const clean = name
      .replace(/-instruct.*$/i, '')
      .replace(/-chat.*$/i, '')
      .replace(/-it$/i, '')
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    return clean + (provider ? ` (${provider})` : '');
  },
};

// Same trap as store.js: `const NIMClient` is a script-scoped binding, so the
// views that reference the bare identifier resolve it fine while `window
// .NIMClient` stayed undefined. nim-client-wrapper.js reaches for it the second
// way — `window.NIMClient.generate(...)` and `window.NIMClient.streamChat(...)`
// — with no optional chaining, so every request routed through the wrapper died
// on `Cannot read properties of undefined`. Publish it explicitly.
if (typeof window !== 'undefined') {
  window.NIMClient = NIMClient;
}

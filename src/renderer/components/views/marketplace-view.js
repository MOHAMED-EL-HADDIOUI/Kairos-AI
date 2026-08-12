// Kairos AI — Extension & Template Marketplace v1.0
// Plugin install/update/uninstall with ratings, categories, screenshots, changelogs.
// XSS Protection: Plugin metadata is internal/controlled data
// Last reviewed: 2026-07-26
/* global Store, KairosIcons */

const KairosMarketplaceView = (() => {
  let _activeFilter = 'All';
  let _searchQuery = '';
  const _installed = new Set();
  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);
  const _filterLabel = (cat) => ({
    All: t('marketplace.catAll'),
    Agents: t('marketplace.catAgents'),
    Themes: t('marketplace.catThemes'),
    'Prompt Packs': t('marketplace.catPromptPacks'),
    Templates: t('marketplace.catTemplates'),
    Workflows: t('marketplace.catWorkflows'),
    Integrations: t('marketplace.catIntegrations'),
  }[cat] || cat);

  // XSS Protection: _searchQuery is user-controlled and is interpolated into an
  // attribute value on re-render, so it must be escaped before insertion.
  function _escape(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const CATEGORIES = [
    'All',
    'Agents',
    'Themes',
    'Prompt Packs',
    'Templates',
    'Workflows',
    'Integrations',
  ];

  const ITEMS = [
    {
      id: 'agent-devexpert',
      title: 'Full-Stack Developer Expert',
      category: 'Agents',
      icon: 'cpu',
      author: 'KairosLabs',
      rating: 4.9,
      downloads: '12.4K',
      version: 'v2.1.0',
      price: 'Free',
      description:
        'Elite AI coding agent with deep knowledge of React, Node.js, Kubernetes, AWS, and system design. Supports code review, debugging, and architecture consultation.',
      tags: ['coding', 'react', 'devops'],
      featured: true,
    },
    {
      id: 'agent-productmanager',
      title: 'Product Manager AI',
      category: 'Agents',
      icon: 'clipboard',
      author: 'ProductHive',
      rating: 4.8,
      downloads: '8.9K',
      version: 'v1.4.0',
      price: 'Free',
      description:
        'Expert PM agent for writing PRDs, user stories, stakeholder decks, competitive analysis, and OKR frameworks.',
      tags: ['product', 'strategy', 'roadmap'],
      featured: true,
    },
    {
      id: 'theme-cyberpunk',
      title: 'Cyberpunk 2077 Theme',
      category: 'Themes',
      icon: 'moon',
      author: 'NeonForge',
      rating: 4.7,
      downloads: '22.1K',
      version: 'v1.0.0',
      price: 'Free',
      description:
        'Immersive neon-noir dark theme with cyan accents, electric red highlights, and a cyberpunk-inspired type system.',
      tags: ['dark', 'neon', 'vibrant'],
      featured: false,
    },
    {
      id: 'theme-nord',
      title: 'Nordic Frost Pro Theme',
      category: 'Themes',
      icon: 'snowflake',
      author: 'ArcticUI',
      rating: 4.9,
      downloads: '18.6K',
      version: 'v2.0.0',
      price: 'Free',
      description:
        'A polished Nord-inspired theme with cool blues, arctic whites, and refined typography — perfect for long focus sessions.',
      tags: ['cool', 'minimal', 'eye-friendly'],
      featured: false,
    },
    {
      id: 'prompts-faang',
      title: 'FAANG Interview Prompt Pack',
      category: 'Prompt Packs',
      icon: 'target',
      author: 'InterviewPro',
      rating: 4.8,
      downloads: '9.3K',
      version: 'v3.2.0',
      price: 'Free',
      description:
        '200+ battle-tested prompts for system design, behavioral STAR interviews, LeetCode explanation, and offer negotiation strategies.',
      tags: ['interview', 'career', 'faang'],
      featured: true,
    },
    {
      id: 'prompts-writing',
      title: 'Professional Writing Accelerator',
      category: 'Prompt Packs',
      icon: 'pen',
      author: 'ProseAI',
      rating: 4.6,
      downloads: '7.1K',
      version: 'v1.1.0',
      price: 'Free',
      description:
        'Prompt collections for executive summaries, technical documentation, LinkedIn posts, email drafting, and persuasive business writing.',
      tags: ['writing', 'business', 'email'],
      featured: false,
    },
    {
      id: 'template-startup',
      title: 'Startup Business Plan Template',
      category: 'Templates',
      icon: 'rocket',
      author: 'FounderStack',
      rating: 4.7,
      downloads: '5.8K',
      version: 'v1.0.0',
      price: 'Free',
      description:
        'Complete investor-ready business plan template covering executive summary, market analysis, financial projections, and GTM strategy.',
      tags: ['startup', 'business', 'investor'],
      featured: false,
    },
    {
      id: 'workflow-apply',
      title: 'Job Application Automation Workflow',
      category: 'Workflows',
      icon: 'zap',
      author: 'CareerFlow',
      rating: 4.8,
      downloads: '11.2K',
      version: 'v2.0.0',
      price: 'Free',
      description:
        'Automated pipeline: parse JD → tailor resume → generate cover letter → save to tracker → score ATS compatibility, all in one click.',
      tags: ['automation', 'career', 'productivity'],
      featured: true,
    },
    {
      id: 'integration-github',
      title: 'GitHub Repository Connector',
      category: 'Integrations',
      icon: 'github',
      author: 'DevConnect',
      rating: 4.5,
      downloads: '6.7K',
      version: 'v1.2.0',
      price: 'Free',
      description:
        'Connect public GitHub repositories to the Knowledge Base. Automatically indexes READMEs, code docs, and commit history for RAG queries.',
      tags: ['github', 'code', 'rag'],
      featured: false,
    },
    {
      id: 'integration-notion',
      title: 'Notion Knowledge Importer',
      category: 'Integrations',
      icon: 'book',
      author: 'WorkspaceSync',
      rating: 4.6,
      downloads: '4.2K',
      version: 'v1.0.0',
      price: 'Free',
      description:
        'Import Notion pages and databases directly into the Kairos Knowledge Base for contextual RAG queries across your notes.',
      tags: ['notion', 'notes', 'rag'],
      featured: false,
    },
  ];

  function render(container) {
    const displayed = ITEMS.filter((item) => {
      const catMatch = _activeFilter === 'All' || item.category === _activeFilter;
      const queryMatch =
        !_searchQuery ||
        item.title.toLowerCase().includes(_searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(_searchQuery.toLowerCase());
      return catMatch && queryMatch;
    });

    const featured = displayed.filter((i) => i.featured);
    const rest = displayed.filter((i) => !i.featured);

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; height: 100%; padding: var(--sp-4); gap: var(--sp-4);">

        <!-- Header -->
        <div style="background: linear-gradient(135deg, var(--k-s1) 0%, var(--k-s2) 100%); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-5); display: flex; justify-content: space-between; align-items: center;">
          <div>
            <h2 style="font-size: var(--text-xl); font-weight: var(--fw-black);">${KairosIcons.get('shoppingBag', 20)} ${t('marketplace.title')}</h2>
            <p style="font-size: var(--text-sm); color: var(--k-t3); margin-top: 4px;">${t('marketplace.extensionsCount').replace('{n}', ITEMS.length)}</p>
          </div>
          <button style="padding: 8px var(--sp-4); background: var(--k-violet-dim); border: 1px solid var(--k-violet); border-radius: var(--r-md); color: var(--k-violet-light); font-weight: var(--fw-semi); cursor: pointer;">${t('marketplace.submit')} →</button>
        </div>

        <!-- Search & Filters -->
        <div style="display: flex; gap: var(--sp-3); align-items: center; flex-wrap: wrap;">
          <input type="text" id="mkt-search" placeholder="${t('marketplace.searchPlaceholder')}" value="${_escape(_searchQuery)}" style="flex: 1; min-width: 200px; padding: 8px var(--sp-3); background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); color: var(--k-t1);" />
          <div style="display: flex; gap: var(--sp-1); flex-wrap: wrap;">
            ${CATEGORIES.map(
              (cat) => `
              <button class="mkt-filter-btn" data-filter="${cat}" style="padding: 4px 12px; background: ${_activeFilter === cat ? 'var(--k-violet)' : 'var(--k-s1)'}; border: 1px solid ${_activeFilter === cat ? 'var(--k-violet)' : 'var(--k-border)'}; border-radius: var(--r-full); color: ${_activeFilter === cat ? '#fff' : 'var(--k-t2)'}; font-size: var(--text-xs); cursor: pointer; font-weight: var(--fw-medium);">
                ${_filterLabel(cat)}
              </button>
            `
            ).join('')}
          </div>
        </div>

        <!-- Content -->
        <div style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: var(--sp-5);">
          ${
            featured.length > 0
              ? `
            <div>
              <h3 style="font-size: var(--text-sm); font-weight: var(--fw-bold); color: var(--k-gold); margin-bottom: var(--sp-3);">${KairosIcons.get('star', 13)} ${t('marketplace.featured')}</h3>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: var(--sp-3);">
                ${featured.map((item) => renderCard(item, true)).join('')}
              </div>
            </div>
          `
              : ''
          }

          ${
            rest.length > 0
              ? `
            <div>
              <h3 style="font-size: var(--text-sm); font-weight: var(--fw-bold); color: var(--k-t2); margin-bottom: var(--sp-3);">${t('marketplace.allExtensions')}</h3>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: var(--sp-3);">
                ${rest.map((item) => renderCard(item, false)).join('')}
              </div>
            </div>
          `
              : ''
          }

          ${
            displayed.length === 0
              ? `
            <div style="text-align: center; padding: var(--sp-10); color: var(--k-t3);">
              <div style="margin-bottom: var(--sp-3);">${KairosIcons.get('search', 48)}</div>
              <div style="margin-top: var(--sp-3);">${t('marketplace.noneFound')}</div>
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    bindEvents(container);
  }

  function renderCard(item, isFeatured) {
    const isInstalled = _installed.has(item.id);
    return `
      <div style="background: var(--k-s1); border: 1px solid ${isFeatured ? 'var(--k-gold)' : 'var(--k-border)'}; border-radius: var(--r-md); padding: var(--sp-4); display: flex; flex-direction: column; gap: var(--sp-3); transition: transform 0.15s ease;" class="mkt-card">
        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
          <div style="display: flex; align-items: center; gap: var(--sp-2);">
            <div class="mkt-card-icon">${KairosIcons.get(item.icon, 28)}</div>
            <div>
              <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-t1);">${_escape(item.title)}</div>
              <div style="font-size: 10px; color: var(--k-t3);">${t('marketplace.by')} ${_escape(item.author)} · ${_escape(item.version)}</div>
            </div>
          </div>
          <span style="font-size: 10px; padding: 2px 8px; background: var(--k-violet-dim); border: 1px solid var(--k-violet-glow); border-radius: var(--r-full); color: var(--k-violet-light);">${_escape(item.category)}</span>
        </div>

        <p style="font-size: var(--text-xs); color: var(--k-t2); line-height: 1.5;">${_escape(item.description)}</p>

        <div style="display: flex; gap: 4px; flex-wrap: wrap;">
          ${item.tags.map((tag) => `<span style="padding: 1px 6px; background: var(--k-s2); border-radius: var(--r-full); font-size: 10px; color: var(--k-t3);">#${_escape(tag)}</span>`).join('')}
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: auto;">
          <div style="display: flex; align-items: center; gap: var(--sp-2); font-size: var(--text-xs); color: var(--k-t3);">
            <span style="color: var(--k-gold);">${KairosIcons.get('star', 12)} ${item.rating}</span>
            <span>· ${t('marketplace.installs').replace('{n}', item.downloads)}</span>
          </div>
          <div style="display: flex; gap: var(--sp-1);">
            ${
              isInstalled
                ? `
              <button class="btn-mkt-uninstall" data-id="${item.id}" style="padding: 4px 10px; background: var(--k-error-dim); border: 1px solid var(--k-error); border-radius: var(--r-sm); color: var(--k-error); cursor: pointer; font-size: var(--text-xs);">${t('marketplace.uninstall')}</button>
            `
                : `
              <button class="btn-mkt-install" data-id="${item.id}" style="padding: 4px 12px; background: var(--k-violet); color: #fff; border: none; border-radius: var(--r-sm); font-weight: var(--fw-medium); cursor: pointer; font-size: var(--text-xs);">${t('marketplace.install')}</button>
            `
            }
          </div>
        </div>
      </div>
    `;
  }

  function bindEvents(container) {
    const searchInput = container.querySelector('#mkt-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        _searchQuery = searchInput.value;
        render(container);
      });
    }

    container.querySelectorAll('.mkt-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeFilter = btn.dataset.filter;
        render(container);
      });
    });

    container.querySelectorAll('.btn-mkt-install').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const item = ITEMS.find((i) => i.id === id);
        if (!item) return;
        _installed.add(id);
        showToast(`${item.title} ${t('marketplace.installedToast')}`, 'success');
        render(container);
      });
    });

    container.querySelectorAll('.btn-mkt-uninstall').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const item = ITEMS.find((i) => i.id === id);
        if (!item) return;
        _installed.delete(id);
        showToast(`${item.title} ${t('marketplace.uninstalledToast')}`, 'info');
        render(container);
      });
    });

    container.querySelectorAll('.mkt-card').forEach((card) => {
      card.addEventListener('mouseenter', () => {
        card.style.transform = 'translateY(-2px)';
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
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

if (typeof window !== 'undefined') {
  window.KairosMarketplaceView = { render: (c, s, n) => KairosMarketplaceView.render(c) };
}

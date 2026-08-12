// Kairos AI — Tasks View v3.0
// XSS Protection: All user content escaped via escapeHtml() function
// Last reviewed: 2026-07-26
/* global Store */

const TasksView = (() => {
  let _filter = 'all';
  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);
  const _prioLabel = (p) => ({ High: t('tasks.prioHigh'), Medium: t('tasks.prioMedium'), Low: t('tasks.prioLow') }[p] || p);

  const PRIORITIES = ['High', 'Medium', 'Low'];
  const PRIORITY_BADGES = { High: 'badge-red', Medium: 'badge-gold', Low: 'badge-blue' };

  function render(container, state, onNavigate) {
    const tasks = (state && state.tasks) || Store.get('tasks') || [];
    const filtered =
      _filter === 'done'
        ? tasks.filter((t) => t.done)
        : _filter === 'pending'
          ? tasks.filter((t) => !t.done)
          : tasks;

    const pending = tasks.filter((t) => !t.done).length;
    const done = tasks.filter((t) => t.done).length;

    container.innerHTML = `
      <div class="view-container tasks-layout">
        <div class="view-header">
          <div class="view-header-left">
            <div>
              <h1 class="view-title">${t('tasks.title')}</h1>
              <p class="view-subtitle">${t('tasks.summary').replace('{pending}', pending).replace('{done}', done)}</p>
            </div>
          </div>
          <div class="view-header-right">
            <button class="btn btn-primary" id="btn-task-add">+ ${t('tasks.newTask')}</button>
          </div>
        </div>

        <div class="view-body">
          <!-- Quick Add -->
          <div id="task-quick-add-bar" style="display:none; margin-bottom: var(--sp-4);">
            <div class="card card-highlighted">
              <div style="display: flex; gap: var(--sp-3); align-items: flex-end;">
                <div class="form-group" style="flex: 1; margin-bottom: 0;">
                  <label class="form-label">${t('tasks.taskTitle')}</label>
                  <input id="task-quick-input" class="form-input" placeholder="${t('tasks.titlePlaceholder')}" />
                </div>
                <div class="form-group" style="margin-bottom: 0;">
                  <label class="form-label">${t('tasks.priority')}</label>
                  <select id="task-quick-priority" class="form-select">
                    ${PRIORITIES.map((p) => `<option value="${p}">${_prioLabel(p)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group" style="margin-bottom: 0;">
                  <label class="form-label">${t('tasks.dueDate')}</label>
                  <input id="task-quick-due" type="date" class="form-input" />
                </div>
                <div class="form-group" style="margin-bottom: 0;">
                  <label class="form-label">${t('tasks.project')}</label>
                  <input id="task-quick-project" class="form-input" placeholder="${t('tasks.projectPlaceholder')}" />
                </div>
                <button class="btn btn-primary" id="btn-task-save">${t('tasks.add')}</button>
                <button class="btn btn-ghost" id="btn-task-cancel">${t('tasks.cancel')}</button>
              </div>
            </div>
          </div>

          <!-- Filter Row -->
          <div style="display: flex; align-items: center; gap: var(--sp-3); margin-bottom: var(--sp-4);">
            <div class="tabs">
              ${[
                ['all', 'All'],
                ['pending', 'Pending'],
                ['done', 'Done'],
              ]
                .map(
                  ([val, lbl]) => `
                <button class="tab ${_filter === val ? 'active' : ''}" data-filter="${val}">${lbl}</button>
              `
                )
                .join('')}
            </div>
            <div style="display: flex; gap: var(--sp-2); margin-left: auto;">
              <span class="badge badge-red">${t('tasks.prioHigh')}: ${tasks.filter((t) => t.priority === 'High' && !t.done).length}</span>
              <span class="badge badge-gold">${t('tasks.prioMedium')}: ${tasks.filter((t) => t.priority === 'Medium' && !t.done).length}</span>
              <span class="badge badge-blue">${t('tasks.prioLow')}: ${tasks.filter((t) => t.priority === 'Low' && !t.done).length}</span>
            </div>
          </div>

          <!-- Task List -->
          <div class="list" style="border: 1px solid var(--k-border); border-radius: var(--r-lg); overflow: hidden;">
            ${
              filtered.length === 0
                ? `
                  <div class="empty-state" style="padding: var(--sp-10);">
                    <div class="empty-state-icon">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                    </div>
                    <div class="empty-state-title">${_filter === 'done' ? t('tasks.noneDone') : t('tasks.allClear')}</div>
                    <div class="empty-state-description">${_filter === 'done' ? t('tasks.noneDoneDesc') : t('tasks.allClearDesc')}</div>
                  </div>
                `
                : groupByProject(filtered)
                    .map(
                      ([project, items]) => `
                <div>
                  <div style="padding: var(--sp-2) var(--sp-4); background: var(--k-s2); border-bottom: 1px solid var(--k-border); font-size: var(--text-xs); font-weight: var(--fw-semibold); color: var(--k-t3); text-transform: uppercase; letter-spacing: 0.5px;">
                    ${project === 'Inbox' ? t('tasks.inbox') : escapeHtml(project)}
                  </div>
                  ${items.map((task) => renderTask(task)).join('')}
                </div>
              `
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;

    bindEvents(container, state, onNavigate);
  }

  function renderTask(task) {
    return `
      <div class="list-item ${task.done ? 'task-done' : ''}" data-task-id="${task.id}" style="opacity: ${task.done ? '0.6' : '1'};">
        <button class="task-checkbox ${task.done ? 'checked' : ''}" data-toggle-task="${task.id}" aria-label="${t('tasks.toggleAria')}" style="width: 20px; height: 20px; border-radius: var(--r-full); border: 2px solid ${task.done ? 'var(--k-success)' : 'var(--k-border-2)'}; background: ${task.done ? 'var(--k-success)' : 'transparent'}; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: all var(--dur-fast) var(--ease-out);">
          ${task.done ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>` : ''}
        </button>
        <div class="list-item-content">
          <div class="list-item-title" style="text-decoration: ${task.done ? 'line-through' : 'none'}; color: ${task.done ? 'var(--k-t3)' : 'var(--k-t1)'};">${escapeHtml(task.title)}</div>
          <div class="list-item-description">
            ${task.due ? `<span style="color: ${isOverdue(task.due) && !task.done ? 'var(--k-error)' : 'var(--k-t3)'};">${escapeHtml(task.due)}</span>` : ''}
          </div>
        </div>
        <span class="badge ${PRIORITY_BADGES[task.priority] || 'badge-neutral'}">${escapeHtml(task.priority)}</span>
        <button class="btn btn-ghost btn-sm" data-delete-task="${task.id}" title="${t('tasks.deleteTitle')}" style="opacity: 0.5; padding: 4px;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
        </button>
      </div>
    `;
  }

  function groupByProject(tasks) {
    const map = {};
    tasks.forEach((t) => {
      const key = t.project || 'Inbox';
      if (!map[key]) map[key] = [];
      map[key].push(t);
    });
    return Object.entries(map);
  }

  function isOverdue(dateStr) {
    if (!dateStr) return false;
    return new Date(dateStr) < new Date();
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function bindEvents(container, state, onNavigate) {
    // Filter
    container.querySelectorAll('.tab[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        _filter = btn.dataset.filter;
        render(container, state, onNavigate);
      });
    });

    // Add button
    const btnAdd = container.querySelector('#btn-task-add');
    const addBar = container.querySelector('#task-quick-add-bar');
    if (btnAdd && addBar) {
      btnAdd.addEventListener('click', () => {
        addBar.style.display = 'block';
        container.querySelector('#task-quick-input')?.focus();
      });
    }

    // Cancel quick add
    const btnCancel = container.querySelector('#btn-task-cancel');
    if (btnCancel && addBar)
      btnCancel.addEventListener('click', () => {
        addBar.style.display = 'none';
      });

    // Save quick add
    const btnSave = container.querySelector('#btn-task-save');
    if (btnSave) {
      btnSave.addEventListener('click', () => {
        const title = container.querySelector('#task-quick-input')?.value?.trim();
        if (!title) return;
        Store.addTask({
          title,
          priority: container.querySelector('#task-quick-priority')?.value || 'Medium',
          due: container.querySelector('#task-quick-due')?.value || null,
          project: container.querySelector('#task-quick-project')?.value?.trim() || 'Inbox',
        });
        render(container, state, onNavigate);
      });
    }

    // Enter to add
    container.querySelector('#task-quick-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') btnSave?.click();
    });

    // Toggle done
    container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Store.toggleTask(btn.dataset.toggleTask);
        render(container, state, onNavigate);
      });
    });

    // Delete
    container.querySelectorAll('[data-delete-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Store.deleteTask(btn.dataset.deleteTask);
        render(container, state, onNavigate);
      });
    });
  }

  return { render };
})();

// Published on window because app.js dispatches through `if (window.TasksView)`.
// `const TasksView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.TasksView = TasksView;
}

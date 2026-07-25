// Kairos AI — Tasks View v3.0
/* global Store */

const TasksView = (() => {
  let _filter = 'all';

  const PRIORITIES = ['High', 'Medium', 'Low'];
  const PRIORITY_COLORS = { High: 'task-high', Medium: 'task-med', Low: 'task-low' };

  function render(container) {
    const tasks = Store.get('tasks') || [];
    const filtered =
      _filter === 'done'
        ? tasks.filter((t) => t.done)
        : _filter === 'pending'
          ? tasks.filter((t) => !t.done)
          : tasks;

    const pending = tasks.filter((t) => !t.done).length;
    const done = tasks.filter((t) => t.done).length;

    container.innerHTML = `
      <div class="tasks-layout">
        <!-- Header -->
        <div class="tasks-header">
          <div>
            <h1 class="tasks-title">Tasks</h1>
            <p class="tasks-subtitle">${pending} pending · ${done} completed</p>
          </div>
          <button class="btn-task-add" id="btn-task-add">+ New Task</button>
        </div>

        <!-- Quick Add -->
        <div class="task-quick-add" id="task-quick-add-bar" style="display:none">
          <div class="task-quick-form">
            <input id="task-quick-input" class="form-input" placeholder="Task title…" />
            <select id="task-quick-priority" class="form-input" style="max-width:130px">
              ${PRIORITIES.map((p) => `<option value="${p}">${p}</option>`).join('')}
            </select>
            <input id="task-quick-due" type="date" class="form-input" style="max-width:170px" />
            <input id="task-quick-project" class="form-input" placeholder="Project…" style="max-width:160px" />
            <button class="btn-task-save" id="btn-task-save">Add</button>
            <button class="btn-task-cancel" id="btn-task-cancel">✕</button>
          </div>
        </div>

        <!-- Filter Row -->
        <div class="tasks-filter-row">
          ${[
            ['all', 'All'],
            ['pending', 'Pending'],
            ['done', 'Done'],
          ]
            .map(
              ([val, lbl]) => `
            <button class="task-filter-btn ${_filter === val ? 'active' : ''}" data-filter="${val}">${lbl}</button>
          `
            )
            .join('')}
          <div class="task-count-pills">
            <span class="task-pill task-pill-high">High: ${tasks.filter((t) => t.priority === 'High' && !t.done).length}</span>
            <span class="task-pill task-pill-med">Medium: ${tasks.filter((t) => t.priority === 'Medium' && !t.done).length}</span>
            <span class="task-pill task-pill-low">Low: ${tasks.filter((t) => t.priority === 'Low' && !t.done).length}</span>
          </div>
        </div>

        <!-- Task List -->
        <div class="tasks-list" id="tasks-list">
          ${
            filtered.length === 0
              ? `<div class="tasks-empty"><div class="tasks-empty-icon">✅</div><h3>${_filter === 'done' ? 'No completed tasks yet' : 'All clear!'}</h3><p>${_filter === 'done' ? 'Complete tasks to see them here.' : 'Add a new task to get started.'}</p></div>`
              : groupByProject(filtered)
                  .map(
                    ([project, items]) => `
                <div class="task-group">
                  <div class="task-group-header">${project}</div>
                  ${items.map((task) => renderTask(task)).join('')}
                </div>
              `
                  )
                  .join('')
          }
        </div>
      </div>
    `;

    bindEvents(container);
  }

  function renderTask(task) {
    return `
      <div class="task-item ${task.done ? 'task-done' : ''}" data-task-id="${task.id}">
        <button class="task-checkbox ${task.done ? 'checked' : ''}" data-toggle-task="${task.id}" aria-label="Toggle task">
          ${task.done ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>` : ''}
        </button>
        <div class="task-item-body">
          <div class="task-item-title">${escapeHtml(task.title)}</div>
          <div class="task-item-meta">
            ${task.due ? `<span class="task-due ${isOverdue(task.due) && !task.done ? 'task-overdue' : ''}">📅 ${task.due}</span>` : ''}
            <span class="task-priority-badge ${PRIORITY_COLORS[task.priority] || 'task-low'}">${task.priority}</span>
          </div>
        </div>
        <button class="task-delete-btn" data-delete-task="${task.id}" title="Delete task">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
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

  function bindEvents(container) {
    // Filter
    container.querySelectorAll('.task-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _filter = btn.dataset.filter;
        render(container);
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
        render(container);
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
        render(container);
      });
    });

    // Delete
    container.querySelectorAll('[data-delete-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Store.deleteTask(btn.dataset.deleteTask);
        render(container);
      });
    });
  }

  return { render };
})();

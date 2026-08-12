// Kairos AI — Productivity Suite View v1.0
// Comprehensive productivity hub: Calendar & Planner, Kanban Board, Focus Mode / Pomodoro Timer, and Whiteboard & Mind Map.
// XSS Protection: Static productivity tools, timer controls only
// Last reviewed: 2026-07-26
/* global Store, setInterval, clearInterval, KairosIcons, escapeHtml */

const ProductivityView = (() => {
  let _activeSubtab = 'pomodoro';
  let _pomodoroSeconds = 25 * 60;
  let _timerInterval = null;
  let _isTimerRunning = false;
  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  const SUBTABS = [
    { id: 'pomodoro', name: t('productivity.subtabPomodoro'), icon: 'clock' },
    { id: 'kanban', name: t('productivity.subtabKanban'), icon: 'clipboard' },
    { id: 'calendar', name: t('productivity.subtabCalendar'), icon: 'calendar' },
    { id: 'whiteboard', name: t('productivity.subtabWhiteboard'), icon: 'brain' },
  ];

  function render(container) {
    container.innerHTML = `
      <div class="prod-suite-layout" style="display: flex; flex-direction: column; height: 100%; padding: var(--sp-4); gap: var(--sp-4);">
        <!-- Top Subtab Navigation -->
        <div style="display: flex; justify-content: space-between; align-items: center; background: var(--k-s1); padding: 8px var(--sp-3); border-radius: var(--r-md); border: 1px solid var(--k-border);">
          <div style="display: flex; gap: var(--sp-2);">
            ${SUBTABS.map(
              (st) => `
              <button class="prod-subtab-btn ${st.id === _activeSubtab ? 'active' : ''}" data-subtab="${st.id}" style="display: flex; align-items: center; gap: 6px; padding: 6px var(--sp-3); background: ${st.id === _activeSubtab ? 'var(--k-s3)' : 'transparent'}; border: 1px solid ${st.id === _activeSubtab ? 'var(--k-violet)' : 'transparent'}; border-radius: var(--r-sm); color: var(--k-t1); font-weight: var(--fw-medium); cursor: pointer;">
                ${KairosIcons.get(st.icon, 14)} ${st.name}
              </button>
            `
            ).join('')}
          </div>
          <span style="font-size: var(--text-2xs); color: var(--k-t3);">${t('productivity.suiteTitle')}</span>
        </div>

        <!-- Subtab Content Viewport -->
        <main class="prod-suite-viewport" style="flex: 1; background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); overflow: hidden;">
          ${renderSubtabContent()}
        </main>
      </div>
    `;

    bindEvents(container);
  }

  function renderSubtabContent() {
    switch (_activeSubtab) {
      case 'pomodoro':
        return renderPomodoro();
      case 'kanban':
        return renderKanban();
      case 'calendar':
        return renderCalendar();
      case 'whiteboard':
        return renderWhiteboard();
      default:
        return renderPomodoro();
    }
  }

  // ── 1. FOCUS & POMODORO TIMER ─────────────────────────────────────────────
  function renderPomodoro() {
    const mins = Math.floor(_pomodoroSeconds / 60);
    const secs = _pomodoroSeconds % 60;
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    return `
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: var(--sp-6);">
        <div style="text-align: center;">
          <h2 style="font-size: var(--text-2xl); font-weight: var(--fw-bold); color: var(--k-t1);">${t('productivity.focusTitle')}</h2>
          <p style="font-size: var(--text-sm); color: var(--k-t3);">${t('productivity.focusSubtitle')}</p>
        </div>

        <!-- Circular Timer Ring -->
        <div style="position: relative; width: 220px; height: 220px; display: flex; align-items: center; justify-content: center; background: radial-gradient(circle, var(--k-s2) 0%, var(--k-s1) 100%); border-radius: 50%; border: 4px solid var(--k-violet-dim); box-shadow: 0 0 32px var(--k-violet-glow);">
          <div style="font-size: 48px; font-weight: var(--fw-black); font-family: var(--font-mono); color: var(--k-t1);">${timeStr}</div>
        </div>

        <!-- Timer Controls -->
        <div style="display: flex; gap: var(--sp-3);">
          <button id="btn-pomo-toggle" style="padding: 12px var(--sp-6); background: var(--k-violet); color: #fff; border: none; border-radius: var(--r-md); font-weight: var(--fw-semi); cursor: pointer; font-size: var(--text-base);">
            ${_isTimerRunning ? t('productivity.pause') : t('productivity.startFocus')}
          </button>
          <button id="btn-pomo-reset" style="padding: 12px var(--sp-4); background: var(--k-s2); color: var(--k-t1); border: 1px solid var(--k-border); border-radius: var(--r-md); font-weight: var(--fw-medium); cursor: pointer;">
            ${KairosIcons.get('refresh', 13)} ${t('productivity.reset')}
          </button>
        </div>

        <!-- Presets -->
        <div style="display: flex; gap: var(--sp-2);">
          <button class="btn-pomo-preset" data-mins="25" style="padding: 4px 12px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-full); color: var(--k-t2); cursor: pointer;">${t('productivity.presetWork')}</button>
          <button class="btn-pomo-preset" data-mins="5" style="padding: 4px 12px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-full); color: var(--k-t2); cursor: pointer;">${t('productivity.presetShort')}</button>
          <button class="btn-pomo-preset" data-mins="15" style="padding: 4px 12px; background: var(--k-s2); border: 1px solid var(--k-border); border-radius: var(--r-full); color: var(--k-t2); cursor: pointer;">${t('productivity.presetLong')}</button>
        </div>
      </div>
    `;
  }

  // ── 2. KANBAN BOARD ────────────────────────────────────────────────────────
  function renderKanban() {
    const tasks = Store.get('tasks') || [];
    const todo = tasks.filter((t) => !t.done && t.priority !== 'High');
    const doing = tasks.filter((t) => !t.done && t.priority === 'High');
    const done = tasks.filter((t) => t.done);

    return `
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--sp-4); height: 100%; overflow-x: auto;">
        <!-- Column 1: Todo -->
        <div style="background: var(--k-s2); border-radius: var(--r-md); padding: var(--sp-3); display: flex; flex-direction: column; gap: var(--sp-2);">
          <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-t2); display: flex; justify-content: space-between;">
            <span>${t('productivity.kanbanTodo').replace('{n}', todo.length)}</span>
          </div>
          <div style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: var(--sp-2);">
            ${todo.map((t) => renderKanbanCard(t)).join('')}
          </div>
        </div>

        <!-- Column 2: In Progress -->
        <div style="background: var(--k-s2); border-radius: var(--r-md); padding: var(--sp-3); display: flex; flex-direction: column; gap: var(--sp-2);">
          <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-violet-light); display: flex; justify-content: space-between;">
            <span>${t('productivity.kanbanDoing').replace('{n}', doing.length)}</span>
          </div>
          <div style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: var(--sp-2);">
            ${doing.map((t) => renderKanbanCard(t)).join('')}
          </div>
        </div>

        <!-- Column 3: Completed -->
        <div style="background: var(--k-s2); border-radius: var(--r-md); padding: var(--sp-3); display: flex; flex-direction: column; gap: var(--sp-2);">
          <div style="font-weight: var(--fw-bold); font-size: var(--text-sm); color: var(--k-gold); display: flex; justify-content: space-between;">
            <span>${t('productivity.kanbanDone').replace('{n}', done.length)}</span>
          </div>
          <div style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: var(--sp-2);">
            ${done.map((t) => renderKanbanCard(t)).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderKanbanCard(task) {
    return `
      <div style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-sm); padding: var(--sp-2); font-size: var(--text-xs);">
        <div style="font-weight: var(--fw-semi); color: var(--k-t1);">${escapeHtml(task.title)}</div>
        <div style="display: flex; justify-content: space-between; margin-top: 6px; color: var(--k-t3); font-size: 10px;">
          <span>${escapeHtml(task.project || t('productivity.fallbackGeneral'))}</span>
          <span>${escapeHtml(task.due || t('productivity.noDate'))}</span>
        </div>
      </div>
    `;
  }

  // ── 3. CALENDAR & PLANNER ──────────────────────────────────────────────────
  function renderCalendar() {
    const interviews = Store.get('careerInterviews') || [];

    // Real current week, Monday-based — never hardcoded dates
    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const monthLabel = monday.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const dayNames = ['dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat', 'daySun'].map((k) => t('productivity.' + k));

    const cells = dayNames
      .map((day, idx) => {
        const date = new Date(monday);
        date.setDate(monday.getDate() + idx);
        const isToday = date.toDateString() === now.toDateString();
        const dayEvents = interviews.filter(
          (i) => i.date && new Date(i.date).toDateString() === date.toDateString()
        );
        return `
          <div style="background: var(--k-s2); border-radius: var(--r-sm); padding: 8px; display: flex; flex-direction: column; gap: 8px; ${isToday ? 'outline: 1px solid var(--k-violet);' : ''}">
            <div style="font-size: var(--text-xs); font-weight: var(--fw-bold); color: var(--k-t2); text-align: center;">${day}</div>
            <div style="font-size: 10px; color: ${isToday ? 'var(--k-violet-light)' : 'var(--k-t3)'}; text-align: center; font-weight: ${isToday ? 'var(--fw-bold)' : 'normal'};">${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
            ${dayEvents
              .map(
                (ev) => `
              <div style="background: var(--k-violet-dim); border: 1px solid var(--k-violet); padding: 4px; border-radius: var(--r-sm); font-size: 10px; color: var(--k-violet-light);">
                ${KairosIcons.get('pin', 10)} ${escapeHtml(ev.company || t('productivity.interviewFallback'))} (${escapeHtml(ev.time || t('productivity.tbd'))})
              </div>
            `
              )
              .join('')}
          </div>
        `;
      })
      .join('');

    return `
      <div style="display: flex; flex-direction: column; height: 100%; gap: var(--sp-3);">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">${t('productivity.weeklyTitle')}</h3>
          <span style="font-size: var(--text-xs); color: var(--k-t3);">${monthLabel} · ${t('productivity.weekOf')} ${monday.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
        </div>
        <div style="flex: 1; display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; overflow-y: auto;">
          ${cells}
        </div>
      </div>
    `;
  }

  // ── 4. WHITEBOARD & MINDMAP ────────────────────────────────────────────────
  function renderWhiteboard() {
    return `
      <div style="display: flex; flex-direction: column; height: 100%; gap: var(--sp-3);">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h3 style="font-size: var(--text-md); font-weight: var(--fw-bold);">${t('productivity.canvasTitle')}</h3>
          <button style="padding: 4px 10px; background: var(--k-violet); color: #fff; border: none; border-radius: var(--r-sm); cursor: pointer; font-size: var(--text-xs);">+ ${t('productivity.addNode')}</button>
        </div>
        <div style="flex: 1; background: radial-gradient(circle, rgba(255,255,255,0.05) 1px, transparent 1px); background-size: 20px 20px; border-radius: var(--r-md); border: 1px solid var(--k-border); position: relative; display: flex; align-items: center; justify-content: center;">
          <!-- Node Canvas Simulation -->
          <div style="position: absolute; top: 30%; left: 40%; background: var(--k-s3); border: 2px solid var(--k-violet); padding: 12px var(--sp-4); border-radius: var(--r-md); color: var(--k-t1); font-weight: var(--fw-bold); font-size: var(--text-sm); box-shadow: 0 0 16px var(--k-violet-glow);">
            ${KairosIcons.get('rocket', 13)} ${t('productivity.nodeGoal')}
          </div>
          <div style="position: absolute; top: 55%; left: 25%; background: var(--k-s2); border: 1px solid var(--k-gold); padding: 10px var(--sp-3); border-radius: var(--r-sm); color: var(--k-t1); font-size: var(--text-xs);">
            ${KairosIcons.get('document', 12)} ${t('productivity.nodeResume')}
          </div>
          <div style="position: absolute; top: 55%; left: 58%; background: var(--k-s2); border: 1px solid var(--k-blue); padding: 10px var(--sp-3); border-radius: var(--r-sm); color: var(--k-t1); font-size: var(--text-xs);">
            ${KairosIcons.get('microphone', 12)} ${t('productivity.nodeSysDesign')}
          </div>
        </div>
      </div>
    `;
  }

  function bindEvents(container) {
    container.querySelectorAll('.prod-subtab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeSubtab = btn.dataset.subtab;
        render(container);
      });
    });

    const btnPomoToggle = container.querySelector('#btn-pomo-toggle');
    if (btnPomoToggle) {
      btnPomoToggle.addEventListener('click', () => {
        if (_isTimerRunning) {
          clearInterval(_timerInterval);
          _isTimerRunning = false;
        } else {
          _isTimerRunning = true;
          _timerInterval = setInterval(() => {
            if (_pomodoroSeconds > 0) {
              _pomodoroSeconds--;
              render(container);
            } else {
              clearInterval(_timerInterval);
              _isTimerRunning = false;
            }
          }, 1000);
        }
        render(container);
      });
    }

    const btnPomoReset = container.querySelector('#btn-pomo-reset');
    if (btnPomoReset) {
      btnPomoReset.addEventListener('click', () => {
        clearInterval(_timerInterval);
        _isTimerRunning = false;
        _pomodoroSeconds = 25 * 60;
        render(container);
      });
    }

    container.querySelectorAll('.btn-pomo-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearInterval(_timerInterval);
        _isTimerRunning = false;
        _pomodoroSeconds = parseInt(btn.dataset.mins, 10) * 60;
        render(container);
      });
    });
  }

  return { render };
})();

if (typeof window !== 'undefined') {
  window.ProductivityView = ProductivityView;
}
if (typeof module !== 'undefined') {
  module.exports = ProductivityView;
}

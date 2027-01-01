(() => {
  'use strict';

  const STORAGE_KEY = 'skillhub_progress_push_ups';
  const MONTHS_RU = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];
  const MONTHS_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  let tasks = { year: 2027, unit: 'повт', days: {} };
  let progress = loadProgress();
  let viewYear = 2027;
  let viewMonth = 0;
  let selectedDate = '2027-01-01';

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {}
  }

  function getTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function formatDateRu(ds) {
    const [y, m, d] = ds.split('-').map(Number);
    return `${d} ${MONTHS_GEN[m - 1]} ${y}`;
  }

  function formatNum(n) {
    return Number(n || 0).toLocaleString('ru-RU');
  }

  function getDayStatus(ds, dayTask, actual, todayStr) {
    if (!dayTask || dayTask.target <= 0) return 'rest';
    if (actual >= dayTask.target) return 'done';
    if (actual > 0) return 'partial';
    if (ds < todayStr) return 'missed';
    return 'upcoming';
  }

  function notifyResize() {
    try {
      const h = document.documentElement.scrollHeight;
      window.parent.postMessage({ type: 'skillhub:resize', height: h }, '*');
    } catch {}
  }

  function render() {
    document.getElementById('monthTitle').textContent = `${MONTHS_RU[viewMonth]} ${viewYear}`;
    const grid = document.getElementById('calendarGrid');
    grid.innerHTML = '';

    const todayStr = getTodayStr();
    const firstDay = new Date(viewYear, viewMonth, 1);
    const offset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    for (let i = 0; i < offset; i++) {
      const empty = document.createElement('div');
      empty.className = 'day-cell empty';
      grid.appendChild(empty);
    }

    let monthPlanned = 0;
    let monthDone = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${viewYear}-${pad(viewMonth + 1)}-${pad(d)}`;
      const dayTask = tasks.days[ds];
      const target = dayTask ? Number(dayTask.target) || 0 : 0;
      const actual = Number(progress[ds]) || 0;
      const status = getDayStatus(ds, dayTask, actual, todayStr);

      if (target > 0) monthPlanned += target;
      monthDone += actual;

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'day-cell';
      if (status === 'rest') cell.classList.add('rest');
      if (status === 'done') cell.classList.add('status-done');
      if (status === 'partial') cell.classList.add('status-partial');
      if (status === 'missed') cell.classList.add('status-missed');
      if (ds === selectedDate) cell.classList.add('selected');

      const taskText = target > 0
        ? (actual > 0 ? `${actual}/${target}` : `${target}`)
        : 'отдых';
      const badge = target > 0 && dayTask.type === 'deload' ? '<div class="day-badge">разгр.</div>' : '';

      cell.innerHTML = `
        <div class="day-num">${d}</div>
        <div>
          <div class="day-task">${taskText}</div>
          ${badge}
        </div>
      `;
      cell.addEventListener('click', () => {
        selectedDate = ds;
        render();
      });
      grid.appendChild(cell);
    }

    renderEditor();
    renderProgressBars(monthPlanned, monthDone);
    notifyResize();
  }

  function renderEditor() {
    const dayTask = tasks.days[selectedDate];
    const target = dayTask ? Number(dayTask.target) || 0 : 0;
    const actual = Number(progress[selectedDate]) || 0;

    document.getElementById('editorDate').textContent = formatDateRu(selectedDate);
    const sub = document.getElementById('editorSub');
    if (target > 0) {
      const kind = dayTask.type === 'deload' ? ' (разгрузка)' : '';
      sub.textContent = `План: ${target} ${tasks.unit}${kind}`;
    } else {
      sub.textContent = 'День отдыха';
    }

    const input = document.getElementById('repInput');
    input.value = actual > 0 ? actual : '';
    input.placeholder = target > 0 ? String(target) : '0';

    const doneBtn = document.getElementById('doneBtn');
    doneBtn.style.display = target > 0 ? 'inline-flex' : 'none';
  }

  function renderProgressBars(monthPlanned, monthDone) {
    const mPct = monthPlanned > 0 ? Math.min(100, Math.round((monthDone / monthPlanned) * 100)) : 0;
    document.getElementById('monthProgLabel').textContent = `За ${MONTHS_RU[viewMonth].toLowerCase()}`;
    document.getElementById('monthProgPct').textContent = `${mPct}%`;
    document.getElementById('monthProgFill').style.width = `${mPct}%`;
    document.getElementById('monthProgSub').textContent = `${formatNum(monthDone)} / ${formatNum(monthPlanned)} ${tasks.unit}`;

    let yearPlanned = 0;
    let yearDone = 0;
    Object.keys(tasks.days).forEach((ds) => {
      const t = Number(tasks.days[ds].target) || 0;
      if (t > 0) yearPlanned += t;
      yearDone += Number(progress[ds]) || 0;
    });
    const yPct = yearPlanned > 0 ? Math.min(100, Math.round((yearDone / yearPlanned) * 1000) / 10) : 0;
    document.getElementById('yearProgPct').textContent = `${yPct}%`;
    document.getElementById('yearProgFill').style.width = `${Math.min(100, yPct)}%`;
    document.getElementById('yearProgSub').textContent = `${formatNum(yearDone)} / ${formatNum(yearPlanned)} ${tasks.unit}`;
  }

  function setValue(val) {
    const clean = Math.max(0, Math.round(Number(val) || 0));
    if (clean === 0) {
      delete progress[selectedDate];
    } else {
      progress[selectedDate] = clean;
    }
    saveProgress();
    render();
    try {
      window.parent.postMessage({
        type: 'skillhub:progress-updated',
        skillId: 'push_ups',
        date: selectedDate,
        value: clean,
      }, '*');
    } catch {}
  }

  function bindEvents() {
    document.getElementById('prevMonthBtn').addEventListener('click', () => {
      if (viewMonth > 0) { viewMonth--; render(); }
    });
    document.getElementById('nextMonthBtn').addEventListener('click', () => {
      if (viewMonth < 11) { viewMonth++; render(); }
    });
    document.getElementById('saveBtn').addEventListener('click', () => {
      setValue(document.getElementById('repInput').value);
    });
    document.getElementById('doneBtn').addEventListener('click', () => {
      const t = tasks.days[selectedDate];
      if (t && t.target > 0) setValue(t.target);
    });
    document.getElementById('repInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') setValue(e.target.value);
    });
    window.addEventListener('resize', notifyResize);
    window.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'skillhub:reload-progress') {
        progress = loadProgress();
        render();
      }
    });
  }

  async function init() {
    bindEvents();
    if (window.__SKILL_TASKS__) {
      tasks = window.__SKILL_TASKS__;
    } else {
      try {
        const res = await fetch('./tasks/2027.json');
        if (res.ok) tasks = await res.json();
      } catch {}
    }

    const todayStr = getTodayStr();
    if (todayStr.startsWith('2027-')) {
      const [, m] = todayStr.split('-').map(Number);
      viewMonth = m - 1;
      selectedDate = todayStr;
    }
    render();
  }

  init();
})();

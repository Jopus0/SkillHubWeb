(() => {
  'use strict';

  const hubView = document.getElementById('hubView');
  const skillView = document.getElementById('skillView');
  const skillFrame = document.getElementById('skillFrame');
  const backBtn = document.getElementById('backBtn');
  const logoMark = document.getElementById('logoMark');
  const headerTitle = document.getElementById('headerTitle');
  const headerSub = document.getElementById('headerSub');
  const datePill = document.getElementById('datePill');

  let loadedSkills = [];
  let tasksMap = {};

  function formatDateBadge() {
    const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    const now = new Date();
    return `${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
  }

  function hexToRgba(hex, alpha) {
    const clean = (hex || '#6366f1').replace('#', '');
    if (clean.length !== 6) return `rgba(99, 102, 241, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function readSkillProgress(skill) {
    const key = skill.storageKey || `skillhub_progress_${skill.id}`;
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function computeSkillSummary(skill) {
    const tasks = tasksMap[skill.id];
    const progress = readSkillProgress(skill);
    if (!tasks || !tasks.days) {
      return { planned: 0, done: 0, pct: 0, unit: '', totalDays: 0, closedDays: 0 };
    }
    let planned = 0;
    let done = 0;
    let totalDays = 0;
    let closedDays = 0;
    Object.keys(tasks.days).forEach((ds) => {
      const t = Number(tasks.days[ds].target) || 0;
      const a = Number(progress[ds]) || 0;
      if (t > 0) {
        totalDays++;
        planned += t;
        if (a >= t) closedDays++;
      }
      done += a;
    });
    const pct = planned > 0 ? Math.min(100, Math.round((done / planned) * 1000) / 10) : 0;
    return { planned, done, pct, unit: tasks.unit || '', totalDays, closedDays };
  }

  function openHub() {
    skillView.style.display = 'none';
    hubView.style.display = 'block';
    backBtn.classList.remove('visible');
    logoMark.style.display = 'inline-flex';
    headerTitle.textContent = 'SkillHub';
    headerSub.style.display = 'block';
    renderHub();
  }

  function openSkill(skill) {
    hubView.style.display = 'none';
    skillView.style.display = 'block';
    backBtn.classList.add('visible');
    logoMark.style.display = 'none';
    headerTitle.textContent = `${skill.icon} ${skill.name}`;
    headerSub.style.display = 'none';

    if (window.__SKILL_SRCDOC__ && window.__SKILL_SRCDOC__[skill.id]) {
      skillFrame.srcdoc = window.__SKILL_SRCDOC__[skill.id];
    } else {
      skillFrame.src = skill.entry;
    }
  }

  function renderHub() {
    if (!loadedSkills.length) {
      hubView.innerHTML = '<div class="empty-note">В <code>skills/manifest.json</code> нет подключённых навыков.</div>';
      return;
    }

    const summaries = loadedSkills.map((s) => ({ skill: s, stats: computeSkillSummary(s) }));
    const overallPct = summaries.length > 0
      ? Math.round((summaries.reduce((acc, item) => acc + item.stats.pct, 0) / summaries.length) * 10) / 10
      : 0;
    const totalClosedDays = summaries.reduce((acc, item) => acc + item.stats.closedDays, 0);

    const cardsHtml = summaries.map(({ skill, stats }) => {
      const accent = skill.accent || '#6366f1';
      return `
        <button type="button" class="skill-card" data-skill-id="${skill.id}" style="border-top: 2px solid ${accent}">
          <div class="skill-card-head">
            <div class="skill-identity">
              <div class="skill-icon" style="background:${hexToRgba(accent, 0.14)};border:1px solid ${hexToRgba(accent, 0.3)}">
                ${skill.icon || '🎯'}
              </div>
              <div>
                <div class="skill-name">${skill.name}</div>
                <div class="skill-sub">${skill.subtitle || ''}</div>
              </div>
            </div>
            <div class="skill-pct" style="color:${accent}">${stats.pct}%</div>
          </div>

          <div class="skill-progress-wrap">
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.min(100, stats.pct)}%;background:${accent}"></div>
            </div>
            <div class="skill-progress-meta">
              <span>${stats.done.toLocaleString('ru-RU')} / ${stats.planned.toLocaleString('ru-RU')} ${stats.unit}</span>
              <span class="skill-open">Открыть →</span>
            </div>
          </div>
        </button>
      `;
    }).join('');

    hubView.innerHTML = `
      <div class="hero-card">
        <div class="hero-top">
          <div>
            <h1 class="hero-title">Прогресс навыков</h1>
            <p class="hero-desc">Выбери навык ниже, чтобы отметить сегодняшний день</p>
          </div>
          <div class="hero-stats">
            <div class="hero-stat">
              <div class="hero-stat-val">${overallPct}%</div>
              <div class="hero-stat-lbl">общий прогресс</div>
            </div>
            <div class="hero-stat">
              <div class="hero-stat-val neutral">${totalClosedDays}</div>
              <div class="hero-stat-lbl">дней закрыто</div>
            </div>
            <div class="hero-stat">
              <div class="hero-stat-val neutral">${loadedSkills.length}</div>
              <div class="hero-stat-lbl">навыков</div>
            </div>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.min(100, overallPct)}%"></div>
        </div>
      </div>

      <div class="section-label">Подключённые навыки</div>
      <div class="skills-grid">${cardsHtml}</div>
    `;

    hubView.querySelectorAll('[data-skill-id]').forEach((btn) => {
      const id = btn.getAttribute('data-skill-id');
      const skill = loadedSkills.find((s) => s.id === id);
      if (skill) btn.addEventListener('click', () => openSkill(skill));
    });
  }

  async function init() {
    datePill.textContent = formatDateBadge();
    backBtn.addEventListener('click', openHub);

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'skillhub:resize' && Number(data.height) > 200) {
        skillFrame.style.height = `${Math.ceil(Number(data.height)) + 16}px`;
      }
      if (data.type === 'skillhub:progress-updated') {
        if (hubView.style.display !== 'none') renderHub();
      }
    });

    if (Array.isArray(window.__SKILL_CONFIGS__)) {
      loadedSkills = window.__SKILL_CONFIGS__;
      tasksMap = window.__SKILL_TASKS_MAP__ || {};
    } else {
      try {
        const res = await fetch('./skills/manifest.json');
        const manifest = await res.json();
        const ids = Array.isArray(manifest.skills) ? manifest.skills : [];
        loadedSkills = await Promise.all(
          ids.map(async (id) => {
            const cRes = await fetch(`./skills/${id}/config.json`);
            return cRes.json();
          })
        );
        await Promise.all(
          loadedSkills.map(async (skill) => {
            try {
              const tPath = skill.tasksPath || `skills/${skill.id}/${skill.tasksFile || 'tasks/2027.json'}`;
              const tRes = await fetch(`./${tPath}`);
              if (tRes.ok) tasksMap[skill.id] = await tRes.json();
            } catch {}
          })
        );
      } catch (err) {
        hubView.innerHTML = '<div class="empty-note">Не удалось загрузить <code>skills/manifest.json</code>. Запустите через локальный сервер или Cloudflare Pages.</div>';
        return;
      }
    }

    renderHub();
  }

  init();
})();

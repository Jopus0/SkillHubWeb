(() => {
  'use strict';

  const AUTH_TOKEN_KEY = 'skillhub_cloud_token';
  const hubView = document.getElementById('hubView');
  const skillView = document.getElementById('skillView');
  const skillFrame = document.getElementById('skillFrame');
  const backBtn = document.getElementById('backBtn');
  const logoMark = document.getElementById('logoMark');
  const headerTitle = document.getElementById('headerTitle');
  const headerSub = document.getElementById('headerSub');
  const datePill = document.getElementById('datePill');

  const syncBtn = document.getElementById('syncBtn');
  const syncBtnText = document.getElementById('syncBtnText');
  const syncModal = document.getElementById('syncModal');
  const syncCloseBtn = document.getElementById('syncCloseBtn');
  const syncPassInput = document.getElementById('syncPassInput');
  const syncStatusText = document.getElementById('syncStatusText');
  const syncLoginBtn = document.getElementById('syncLoginBtn');
  const syncNowBtn = document.getElementById('syncNowBtn');
  const syncLogoutBtn = document.getElementById('syncLogoutBtn');

  let loadedSkills = [];
  let tasksMap = {};
  let cloudToken = getStoredToken();
  let syncState = cloudToken ? 'connecting' : 'offline'; // 'offline' | 'connecting' | 'connected' | 'error'

  function getStoredToken() {
    try { return localStorage.getItem(AUTH_TOKEN_KEY) || ''; } catch { return ''; }
  }
  function setStoredToken(tok) {
    cloudToken = tok || '';
    try {
      if (cloudToken) localStorage.setItem(AUTH_TOKEN_KEY, cloudToken);
      else localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {}
  }

  function updateSyncBadge() {
    syncBtn.classList.remove('connected', 'error');
    if (syncState === 'connected') {
      syncBtn.classList.add('connected');
      syncBtnText.textContent = 'Синхр.';
    } else if (syncState === 'error') {
      syncBtn.classList.add('error');
      syncBtnText.textContent = 'Ошибка';
    } else if (syncState === 'connecting') {
      syncBtnText.textContent = 'Синхр...';
    } else {
      syncBtnText.textContent = 'Облако';
    }
  }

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
    } catch { return {}; }
  }

  function writeSkillProgress(skillId, obj) {
    const skill = loadedSkills.find((s) => s.id === skillId);
    const key = (skill && skill.storageKey) ? skill.storageKey : `skillhub_progress_${skillId}`;
    try { localStorage.setItem(key, JSON.stringify(obj || {})); } catch {}
  }

  function collectAllLocalProgress() {
    const out = {};
    loadedSkills.forEach((s) => {
      out[s.id] = readSkillProgress(s);
    });
    return out;
  }

  async function pullAndMergeFromCloud(token, uploadLocalDiff = false) {
    if (!token) return { ok: false, error: 'Введите пароль' };
    syncState = 'connecting';
    updateSyncBadge();

    try {
      const res = await fetch('/api/progress', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        syncState = 'error';
        updateSyncBadge();
        return { ok: false, error: json.error || `HTTP ${res.status}` };
      }

      const cloudData = json.data || {};
      const toUpload = {};
      let uploadCount = 0;

      loadedSkills.forEach((skill) => {
        const localObj = readSkillProgress(skill);
        const cloudObj = cloudData[skill.id] || {};
        const merged = { ...cloudObj };

        // Preserve any local dates not yet in cloud
        if (uploadLocalDiff) {
          Object.keys(localObj).forEach((ds) => {
            if (!(ds in cloudObj) && Number(localObj[ds]) > 0) {
              merged[ds] = Number(localObj[ds]);
              if (!toUpload[skill.id]) toUpload[skill.id] = {};
              toUpload[skill.id][ds] = Number(localObj[ds]);
              uploadCount++;
            }
          });
        }
        writeSkillProgress(skill.id, merged);
      });

      if (uploadCount > 0) {
        await fetch('/api/progress', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ data: toUpload }),
        });
      }

      syncState = 'connected';
      updateSyncBadge();
      if (hubView.style.display !== 'none') renderHub();
      try {
        skillFrame.contentWindow.postMessage({ type: 'skillhub:reload-progress' }, '*');
      } catch {}
      return { ok: true, uploaded: uploadCount };
    } catch {
      syncState = 'offline';
      updateSyncBadge();
      return { ok: false, error: 'API /api/progress недоступен (локальный режим)' };
    }
  }

  async function pushDayToCloud(skillId, date, value) {
    if (!cloudToken || syncState !== 'connected') return;
    try {
      const res = await fetch('/api/progress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cloudToken}`,
        },
        body: JSON.stringify({ skillId, date, value }),
      });
      if (!res.ok) {
        syncState = 'error';
        updateSyncBadge();
      }
    } catch {
      syncState = 'error';
      updateSyncBadge();
    }
  }

  function openSyncModal() {
    syncStatusText.className = 'modal-status';
    syncStatusText.textContent = '';
    if (cloudToken) {
      syncPassInput.style.display = 'none';
      syncLoginBtn.style.display = 'none';
      syncNowBtn.style.display = 'inline-block';
      syncLogoutBtn.style.display = 'inline-block';
      if (syncState === 'connected') {
        syncStatusText.className = 'modal-status ok';
        syncStatusText.textContent = 'Подключено к Cloudflare D1. Все сохранения синхронизируются.';
      } else {
        syncStatusText.className = 'modal-status err';
        syncStatusText.textContent = 'Нет связи с /api/progress. Данные пока пишутся локально.';
      }
    } else {
      syncPassInput.style.display = 'block';
      syncPassInput.value = '';
      syncLoginBtn.style.display = 'inline-block';
      syncNowBtn.style.display = 'none';
      syncLogoutBtn.style.display = 'none';
    }
    syncModal.classList.add('open');
  }

  function closeSyncModal() {
    syncModal.classList.remove('open');
  }

  function computeSkillSummary(skill) {
    const tasks = tasksMap[skill.id];
    const progress = readSkillProgress(skill);
    if (!tasks || !tasks.days) {
      return { planned: 0, done: 0, pct: 0, unit: '', totalDays: 0, closedDays: 0 };
    }
    let planned = 0, done = 0, totalDays = 0, closedDays = 0;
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
    updateSyncBadge();
    backBtn.addEventListener('click', openHub);
    syncBtn.addEventListener('click', openSyncModal);
    syncCloseBtn.addEventListener('click', closeSyncModal);
    syncModal.addEventListener('click', (e) => { if (e.target === syncModal) closeSyncModal(); });

    syncLoginBtn.addEventListener('click', async () => {
      const pass = syncPassInput.value.trim();
      syncStatusText.className = 'modal-status';
      syncStatusText.textContent = 'Проверка...';
      const result = await pullAndMergeFromCloud(pass, true);
      if (result.ok) {
        setStoredToken(pass);
        syncStatusText.className = 'modal-status ok';
        syncStatusText.textContent = result.uploaded > 0
          ? `Готово! В облако загружено записей: ${result.uploaded}.`
          : 'Подключено и синхронизировано!';
        setTimeout(() => { openSyncModal(); }, 600);
      } else {
        syncStatusText.className = 'modal-status err';
        syncStatusText.textContent = result.error;
      }
    });

    syncPassInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') syncLoginBtn.click();
    });

    syncNowBtn.addEventListener('click', async () => {
      syncStatusText.className = 'modal-status';
      syncStatusText.textContent = 'Синхронизация...';
      const result = await pullAndMergeFromCloud(cloudToken, true);
      if (result.ok) {
        syncStatusText.className = 'modal-status ok';
        syncStatusText.textContent = 'Данные обновлены из D1.';
      } else {
        syncStatusText.className = 'modal-status err';
        syncStatusText.textContent = result.error;
      }
    });

    syncLogoutBtn.addEventListener('click', () => {
      setStoredToken('');
      syncState = 'offline';
      updateSyncBadge();
      openSyncModal();
    });

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'skillhub:resize' && Number(data.height) > 200) {
        skillFrame.style.height = `${Math.ceil(Number(data.height)) + 16}px`;
      }
      if (data.type === 'skillhub:progress-updated') {
        if (data.skillId && data.date) {
          pushDayToCloud(data.skillId, data.date, data.value);
        }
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
      } catch {
        hubView.innerHTML = '<div class="empty-note">Не удалось загрузить <code>skills/manifest.json</code>. Запустите через локальный сервер или Cloudflare Pages.</div>';
        return;
      }
    }

    renderHub();
    if (cloudToken && !Array.isArray(window.__SKILL_CONFIGS__)) {
      await pullAndMergeFromCloud(cloudToken, true);
    }
  }

  init();
})();

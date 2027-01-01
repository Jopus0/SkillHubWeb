(() => {
  'use strict';

  const SESSION_KEY = 'skillhub_supabase_session';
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
  const authFieldsWrap = document.getElementById('authFieldsWrap');
  const syncEmailInput = document.getElementById('syncEmailInput');
  const syncPassInput = document.getElementById('syncPassInput');
  const syncStatusText = document.getElementById('syncStatusText');
  const syncLoginBtn = document.getElementById('syncLoginBtn');
  const syncSignupBtn = document.getElementById('syncSignupBtn');
  const syncNowBtn = document.getElementById('syncNowBtn');
  const syncLogoutBtn = document.getElementById('syncLogoutBtn');

  let loadedSkills = [];
  let tasksMap = {};
  let session = getStoredSession();
  let syncState = session ? 'connecting' : 'offline'; // 'offline' | 'connecting' | 'connected' | 'error'

  function getCfg() {
    const cfg = window.SUPABASE_CONFIG || {};
    return {
      url: String(cfg.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(cfg.anonKey || '').trim(),
    };
  }

  function isCfgReady() {
    const c = getCfg();
    return Boolean(c.url && c.anonKey);
  }

  function getStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function saveSession(next) {
    session = next || null;
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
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
      syncBtnText.textContent = 'Аккаунт';
    }
  }

  function supaHeaders(withAuth = false) {
    const { anonKey } = getCfg();
    const h = {
      'Content-Type': 'application/json',
      apikey: anonKey,
    };
    if (withAuth && session && session.access_token) {
      h.Authorization = `Bearer ${session.access_token}`;
    } else {
      h.Authorization = `Bearer ${anonKey}`;
    }
    return h;
  }

  async function refreshSessionIfNeeded() {
    if (!session || !session.refresh_token) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at && session.expires_at - 60 > nowSec) return true;
    const { url } = getCfg();
    try {
      const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: supaHeaders(false),
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      saveSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: nowSec + (data.expires_in || 3600),
        user: data.user || session.user,
      });
      return true;
    } catch { return false; }
  }

  async function authRequest(mode, email, password) {
    if (!isCfgReady()) {
      return { ok: false, error: 'Сначала заполни url и anonKey в файле supabase-config.js' };
    }
    const { url } = getCfg();
    const endpoint = mode === 'signup'
      ? `${url}/auth/v1/signup`
      : `${url}/auth/v1/token?grant_type=password`;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: supaHeaders(false),
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error_description || data.msg || data.error || `Ошибка ${res.status}` };
      }
      if (!data.access_token) {
        return { ok: false, error: 'Аккаунт создан — подтверди email из письма (или отключи Confirm email в Supabase Auth).' };
      }
      const nowSec = Math.floor(Date.now() / 1000);
      saveSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: nowSec + (data.expires_in || 3600),
        user: data.user,
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Не удалось связаться с Supabase. Проверь url в supabase-config.js.' };
    }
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

  async function pullAndMergeFromCloud(uploadLocalDiff = true) {
    if (!isCfgReady() || !session) return { ok: false, error: 'Не авторизован' };
    syncState = 'connecting';
    updateSyncBadge();

    const alive = await refreshSessionIfNeeded();
    if (!alive) {
      syncState = 'error';
      updateSyncBadge();
      return { ok: false, error: 'Сессия истекла — войди снова' };
    }

    const { url } = getCfg();
    try {
      const res = await fetch(`${url}/rest/v1/progress?select=skill_id,date,value`, {
        method: 'GET',
        headers: supaHeaders(true),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        syncState = 'error';
        updateSyncBadge();
        return { ok: false, error: err.message || `Ошибка чтения (${res.status})` };
      }

      const rows = await res.json();
      const cloudData = {};
      (rows || []).forEach((r) => {
        if (!cloudData[r.skill_id]) cloudData[r.skill_id] = {};
        cloudData[r.skill_id][r.date] = Number(r.value) || 0;
      });

      const toUpload = [];
      loadedSkills.forEach((skill) => {
        const localObj = readSkillProgress(skill);
        const cloudObj = cloudData[skill.id] || {};
        const merged = { ...cloudObj };
        if (uploadLocalDiff && session.user && session.user.id) {
          Object.keys(localObj).forEach((ds) => {
            const lv = Number(localObj[ds]) || 0;
            if (!(ds in cloudObj) && lv > 0) {
              merged[ds] = lv;
              toUpload.push({
                user_id: session.user.id,
                skill_id: skill.id,
                date: ds,
                value: lv,
              });
            }
          });
        }
        writeSkillProgress(skill.id, merged);
      });

      if (toUpload.length > 0) {
        await fetch(`${url}/rest/v1/progress`, {
          method: 'POST',
          headers: { ...supaHeaders(true), Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify(toUpload),
        });
      }

      syncState = 'connected';
      updateSyncBadge();
      if (hubView.style.display !== 'none') renderHub();
      try {
        skillFrame.contentWindow.postMessage({ type: 'skillhub:reload-progress' }, '*');
      } catch {}
      return { ok: true, uploaded: toUpload.length };
    } catch {
      syncState = 'error';
      updateSyncBadge();
      return { ok: false, error: 'Ошибка сети при синхронизации' };
    }
  }

  async function pushDayToCloud(skillId, date, value) {
    if (!isCfgReady() || !session || !session.user || syncState !== 'connected') return;
    await refreshSessionIfNeeded();
    const { url } = getCfg();
    const cleanVal = Math.max(0, Math.round(Number(value) || 0));
    try {
      let res;
      if (cleanVal === 0) {
        res = await fetch(
          `${url}/rest/v1/progress?skill_id=eq.${encodeURIComponent(skillId)}&date=eq.${encodeURIComponent(date)}`,
          { method: 'DELETE', headers: supaHeaders(true) }
        );
      } else {
        res = await fetch(`${url}/rest/v1/progress`, {
          method: 'POST',
          headers: { ...supaHeaders(true), Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify({
            user_id: session.user.id,
            skill_id: skillId,
            date,
            value: cleanVal,
          }),
        });
      }
      if (!res.ok) {
        syncState = 'error';
        updateSyncBadge();
      }
    } catch {
      syncState = 'error';
      updateSyncBadge();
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

  function openSyncModal() {
    syncStatusText.className = 'modal-status';
    syncStatusText.textContent = '';

    if (!isCfgReady()) {
      authFieldsWrap.style.display = 'none';
      syncLoginBtn.style.display = 'none';
      syncSignupBtn.style.display = 'none';
      syncNowBtn.style.display = 'none';
      syncLogoutBtn.style.display = 'none';
      syncStatusText.className = 'modal-status err';
      syncStatusText.textContent = 'Не заполнены url и anonKey в файле supabase-config.js. Вставь их туда и сделай git push.';
    } else if (session) {
      authFieldsWrap.style.display = 'none';
      syncLoginBtn.style.display = 'none';
      syncSignupBtn.style.display = 'none';
      syncNowBtn.style.display = 'inline-block';
      syncLogoutBtn.style.display = 'inline-block';
      const email = session.user && session.user.email ? session.user.email : 'аккаунт';
      syncStatusText.className = syncState === 'connected' ? 'modal-status ok' : 'modal-status err';
      syncStatusText.textContent = syncState === 'connected'
        ? `Вы вошли как ${email}. Сохранения синхронизируются с Supabase.`
        : `Вы вошли как ${email}, но нет связи с базой.`;
    } else {
      authFieldsWrap.style.display = 'block';
      syncLoginBtn.style.display = 'inline-block';
      syncSignupBtn.style.display = 'inline-block';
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

  async function handleAuth(mode) {
    const email = syncEmailInput.value.trim();
    const password = syncPassInput.value;
    if (!email || password.length < 6) {
      syncStatusText.className = 'modal-status err';
      syncStatusText.textContent = 'Введи email и пароль минимум из 6 символов.';
      return;
    }
    syncStatusText.className = 'modal-status';
    syncStatusText.textContent = mode === 'signup' ? 'Создание аккаунта...' : 'Вход...';
    const res = await authRequest(mode, email, password);
    if (!res.ok) {
      syncStatusText.className = 'modal-status err';
      syncStatusText.textContent = res.error;
      return;
    }
    const syncRes = await pullAndMergeFromCloud(true);
    if (syncRes.ok) {
      openSyncModal();
    } else {
      syncStatusText.className = 'modal-status err';
      syncStatusText.textContent = syncRes.error;
    }
  }

  async function init() {
    datePill.textContent = formatDateBadge();
    updateSyncBadge();
    backBtn.addEventListener('click', openHub);
    syncBtn.addEventListener('click', openSyncModal);
    syncCloseBtn.addEventListener('click', closeSyncModal);
    syncModal.addEventListener('click', (e) => { if (e.target === syncModal) closeSyncModal(); });
    syncLoginBtn.addEventListener('click', () => handleAuth('login'));
    syncSignupBtn.addEventListener('click', () => handleAuth('signup'));
    syncPassInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleAuth('login'); });

    syncNowBtn.addEventListener('click', async () => {
      syncStatusText.className = 'modal-status';
      syncStatusText.textContent = 'Синхронизация...';
      const r = await pullAndMergeFromCloud(true);
      syncStatusText.className = r.ok ? 'modal-status ok' : 'modal-status err';
      syncStatusText.textContent = r.ok ? 'Данные обновлены из Supabase!' : r.error;
    });

    syncLogoutBtn.addEventListener('click', () => {
      saveSession(null);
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
      hubView.innerHTML = '<div class="empty-note">Не удалось загрузить <code>skills/manifest.json</code>.</div>';
      return;
    }

    renderHub();
    if (session && isCfgReady()) {
      await pullAndMergeFromCloud(true);
    }
  }

  init();
})();

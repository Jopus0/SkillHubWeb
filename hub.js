(() => {
  'use strict';

  const hubView = document.getElementById('hubView');
  const skillView = document.getElementById('skillView');
  const skillFrame = document.getElementById('skillFrame');
  const backBtn = document.getElementById('backBtn');
  const headerTitle = document.getElementById('headerTitle');

  let loadedSkills = [];

  function openHub() {
    skillView.style.display = 'none';
    hubView.style.display = 'block';
    backBtn.classList.remove('visible');
    headerTitle.textContent = 'SkillHub';
  }

  function openSkill(skill) {
    hubView.style.display = 'none';
    skillView.style.display = 'block';
    backBtn.classList.add('visible');
    headerTitle.textContent = `${skill.icon} ${skill.name}`;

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
    const grid = document.createElement('div');
    grid.className = 'skills-grid';
    loadedSkills.forEach((skill) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'skill-card';
      card.style.borderTop = `2px solid ${skill.accent || '#6366f1'}`;
      card.innerHTML = `
        <div class="skill-icon">${skill.icon || '🎯'}</div>
        <div>
          <div class="skill-name">${skill.name}</div>
          <div class="skill-sub">${skill.subtitle || ''}</div>
        </div>
      `;
      card.addEventListener('click', () => openSkill(skill));
      grid.appendChild(card);
    });
    hubView.innerHTML = '';
    hubView.appendChild(grid);
  }

  async function init() {
    backBtn.addEventListener('click', openHub);

    if (Array.isArray(window.__SKILL_CONFIGS__)) {
      loadedSkills = window.__SKILL_CONFIGS__;
    } else {
      try {
        const res = await fetch('./skills/manifest.json');
        const manifest = await res.json();
        const ids = Array.isArray(manifest.skills) ? manifest.skills : [];
        const configs = await Promise.all(
          ids.map(async (id) => {
            const cRes = await fetch(`./skills/${id}/config.json`);
            return cRes.json();
          })
        );
        loadedSkills = configs;
      } catch (err) {
        hubView.innerHTML = '<div class="empty-note">Не удалось загрузить <code>skills/manifest.json</code>. Запустите через локальный сервер или Cloudflare Pages.</div>';
        return;
      }
    }

    renderHub();
  }

  init();
})();

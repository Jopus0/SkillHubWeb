function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function getToken(request) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

function checkAuth(request, env) {
  if (!env.APP_PASSWORD) {
    return json({ error: 'APP_PASSWORD не задан в настройках Cloudflare Pages' }, 500);
  }
  if (!env.DB) {
    return json({ error: 'База D1 (binding DB) не привязана в настройках Pages' }, 500);
  }
  const token = getToken(request);
  if (!token || token !== env.APP_PASSWORD) {
    return json({ error: 'Неверный пароль' }, 401);
  }
  return null;
}

function isValidDate(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function isValidSkillId(str) {
  return typeof str === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(str);
}

export async function onRequestGet({ request, env }) {
  const authErr = checkAuth(request, env);
  if (authErr) return authErr;

  try {
    const { results } = await env.DB.prepare(
      'SELECT skill_id, date, value FROM progress'
    ).all();

    const data = {};
    for (const row of results || []) {
      if (!data[row.skill_id]) data[row.skill_id] = {};
      data[row.skill_id][row.date] = Number(row.value) || 0;
    }
    return json({ ok: true, data });
  } catch (err) {
    return json({ error: 'Ошибка чтения D1: ' + String(err && err.message ? err.message : err) }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  const authErr = checkAuth(request, env);
  if (authErr) return authErr;

  try {
    const body = await request.json();
    const { skillId, date, value } = body || {};
    if (!isValidSkillId(skillId) || !isValidDate(date)) {
      return json({ error: 'Некорректные skillId или date' }, 400);
    }
    const cleanVal = Math.max(0, Math.round(Number(value) || 0));

    if (cleanVal === 0) {
      await env.DB.prepare(
        'DELETE FROM progress WHERE skill_id = ? AND date = ?'
      ).bind(skillId, date).run();
    } else {
      await env.DB.prepare(
        `INSERT INTO progress (skill_id, date, value) VALUES (?, ?, ?)
         ON CONFLICT(skill_id, date) DO UPDATE SET value = excluded.value`
      ).bind(skillId, date, cleanVal).run();
    }

    return json({ ok: true });
  } catch (err) {
    return json({ error: 'Ошибка записи D1: ' + String(err && err.message ? err.message : err) }, 500);
  }
}

export async function onRequestPut({ request, env }) {
  const authErr = checkAuth(request, env);
  if (authErr) return authErr;

  try {
    const body = await request.json();
    const data = body && body.data ? body.data : {};
    const stmts = [];

    for (const skillId of Object.keys(data)) {
      if (!isValidSkillId(skillId)) continue;
      const dates = data[skillId] || {};
      for (const date of Object.keys(dates)) {
        if (!isValidDate(date)) continue;
        const val = Math.max(0, Math.round(Number(dates[date]) || 0));
        if (val > 0) {
          stmts.push(
            env.DB.prepare(
              `INSERT INTO progress (skill_id, date, value) VALUES (?, ?, ?)
               ON CONFLICT(skill_id, date) DO UPDATE SET value = excluded.value`
            ).bind(skillId, date, val)
          );
        }
      }
    }

    if (stmts.length > 0) {
      await env.DB.batch(stmts);
    }
    return json({ ok: true, synced: stmts.length });
  } catch (err) {
    return json({ error: 'Ошибка пакетной записи D1: ' + String(err && err.message ? err.message : err) }, 500);
  }
}

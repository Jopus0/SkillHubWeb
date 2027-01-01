# SkillHub (GitHub Pages + Supabase)

Минималистичный хаб навыков в тёмной теме.
Работает без VPN на **GitHub Pages**, а аккаунт и облачные сохранения работают через бесплатный **Supabase** (защищено RLS — каждый видит только свой прогресс).

## Подключение Supabase (5 минут)

1. Зайдите на [supabase.com](https://supabase.com) → создайте бесплатный проект.
2. В левом меню откройте **SQL Editor → New query**, вставьте содержимое файла `supabase-schema.sql` и нажмите **Run**.
3. Откройте **Authentication → Sign In / Providers → Email** и при желании выключите **Confirm email** (тогда можно входить сразу после регистрации без письма).
4. Откройте **Project Settings → API** и скопируйте:
   - **Project URL** (например `https://xxxx.supabase.co`)
   - **anon / publishable key**
5. Вставьте их в файл **`supabase-config.js`** и загрузите обновлённые файлы в свой GitHub-репозиторий.
6. Откройте **`https://jopus0.github.io/SkillHubWeb/`** → нажмите **«Аккаунт»** → **«Регистрация»** (или **«Войти»**).

Все сохранения привязаны к вашему аккаунту в Supabase и **не слетают при обновлении файлов на GitHub**.

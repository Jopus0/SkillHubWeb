# SkillHub

Минималистичный хаб навыков в тёмной теме для Cloudflare Pages.
Добавление, удаление и изменение навыков делается только через папки и JSON-файлы в коде.

## Структура проекта

```text
.
├── index.html
├── hub.css
├── hub.js
├── _headers
└── skills/
    ├── manifest.json          # список подключённых навыков
    └── push_ups/
        ├── config.json        # название, иконка, цвет, точка входа
        ├── skill.html         # интерфейс навыка
        ├── skill.css          # стили навыка
        ├── skill.js           # логика календаря и сохранения прогресса
        └── tasks/
            └── 2027.json      # задания по дням на весь 2027 год
```

## Как добавить новый навык (например, `chess`)

1. Создайте папку `skills/chess/` с файлами `config.json`, `skill.html`, `skill.css`, `skill.js` и подпапкой `tasks/` с JSON-заданиями по дням.
2. Добавьте `"chess"` в массив `skills` в файле `skills/manifest.json`.
3. Сделайте `git push` — Cloudflare Pages обновит сайт автоматически.

Чтобы удалить навык — удалите его папку из `skills/` и уберите имя из `skills/manifest.json`.

## Деплой на Cloudflare Pages

1. Загрузите содержимое архива в GitHub/GitLab репозиторий.
2. В Cloudflare Dashboard: **Workers & Pages → Create → Pages → Connect to Git**.
3. Настройки:
   - **Framework preset**: `None`
   - **Build command**: пусто
   - **Build output directory**: `/`

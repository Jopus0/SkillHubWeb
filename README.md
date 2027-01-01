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
        ├── config.json        # название, иконка, цвет, точка входа, путь к tasks JSON
        ├── skill.html         # интерфейс навыка
        ├── skill.css          # стили навыка
        ├── skill.js           # календарь, прогресс-бары за месяц/год и сохранение
        └── tasks/
            └── 2027.json      # задания по дням на весь 2027 год
```

## Деплой на Cloudflare Pages

1. Загрузите файлы из архива в корень GitHub/GitLab репозитория.
2. **Workers & Pages → Create → Pages → Connect to Git**.
3. Настройки: **Framework preset**: `None`, **Build command**: пусто, **Build output directory**: `/`.

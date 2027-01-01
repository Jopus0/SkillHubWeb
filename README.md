# SkillHub (Cloudflare Pages + D1)

Минималистичный хаб навыков в тёмной теме.
Добавление, удаление и изменение навыков делается только через папки и JSON-файлы в коде.
Сохранения работают локально (`localStorage`) и автоматически синхронизируются с **Cloudflare D1** после входа по паролю.

## Структура проекта

```text
.
├── index.html
├── hub.css
├── hub.js
├── schema.sql                 # SQL-запрос для создания таблицы в D1
├── _headers
├── functions/
│   └── api/
│       └── progress.js        # Cloudflare Pages Function (GET / POST / PUT)
└── skills/
    ├── manifest.json          # список подключённых навыков
    └── push_ups/
        ├── config.json        # название, иконка, цвет, точка входа
        ├── skill.html
        ├── skill.css
        ├── skill.js
        └── tasks/
            └── 2027.json      # задания по дням на весь 2027 год
```

## Деплой на Cloudflare Pages + D1 (5 минут)

1. Загрузите все файлы из архива в корень GitHub/GitLab репозитория.
2. В Cloudflare Dashboard создайте Pages-проект:
   - **Workers & Pages → Create → Pages → Connect to Git**
   - **Framework preset**: `None`, **Build command**: пусто, **Build output directory**: `/`.
3. Создайте базу **D1**:
   - **Storage & Databases → D1 → Create** (название любое, например `skillhub-db`).
   - Откройте вкладку **Console** и выполните SQL из файла `schema.sql`:
     ```sql
     CREATE TABLE IF NOT EXISTS progress (
       skill_id TEXT NOT NULL,
       date TEXT NOT NULL,
       value INTEGER NOT NULL,
       PRIMARY KEY (skill_id, date)
     );
     ```
4. Привяжите базу и пароль к сайту (в настройках вашего Pages-проекта):
   - **Settings → Functions → D1 database bindings → Add binding**:
     - Variable name: **`DB`**
     - D1 database: выберите `skillhub-db`
   - **Settings → Environment variables → Add variable** (в *Production*, тип *Encrypted/Secret*):
     - Variable name: **`APP_PASSWORD`**
     - Value: ваш личный пароль
5. Передеплойте проект (или сделайте `git push`). На сайте нажмите кнопку **«Облако»** в правом верхнем углу и введите `APP_PASSWORD`.

При последующих обновлениях файлов (`git push`) все сохранения в D1 и в `localStorage` остаются нетронутыми.

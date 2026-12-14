# kamelchuk.org.ua

Сайт команди Юрія Камельчука: збір заявок до команди (вибори та проєкти), ідеї, цінності, документи «Української Нації». Astro + Cloudflare, українська (`/`) та англійська (`/en/`) версії. Стиль — як у kamelchuk.org (рішення Юрія 22.11).

Бриф: Google Doc «02 Бриф — kamelchuk.org.ua». Тексти документів: Google Doc «Документи УН» (папка «Брифи сайтів екосистеми» на Drive).

## Розробка

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # статичний сайт у dist/
npx wrangler dev # сайт разом із Worker і /api/join: http://localhost:8787
```

## Структура

- `src/data/site.ts` — контакти, штаби (мапа), 5 стовпів, статуси, проєкти, організації, цілі донатів.
- `src/i18n.ts` — адреси сторінок і меню.
- `src/content/docs/uk/*.md` — документи УН дослівно. `hidden: true` — не публікується (зараз: «План розвитку партії на рік»).
- `src/content/news/{uk,en}/*.md` — новини кампанії (поле `pillar` — один із 5 стовпів, `key` пов'язує UA/EN).
- `src/views/*.astro` — сторінки (одна view на обидві мови), `src/pages/` — маршрути.
- `worker/index.ts` — Worker перед статикою: http → https, без www, заголовки безпеки (HSTS, CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy), маршрут `/api/join`.
- `worker/join.ts` — прийом заявок «Долучитися» (форма спільна з uanation.org: POST дозволено з обох сайтів).

## Заявки

`POST /api/join` присвоює номер `K{n}-{місяць}-{рік}`, зберігає в KV `JOINS` і розсилає:

| Канал | Змінні середовища Cloudflare |
|---|---|
| Telegram-бот (Юлія Бондар, Олег Рябикін) | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_IDS` |
| Google Таблиця | `SHEETS_WEBHOOK_URL` |
| Email команді + лист заявнику з документами | `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TO` |
| Запрошення до чату команди в листі | `TEAM_CHAT_URL` |
| Захист від ботів (Cloudflare Turnstile) | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` (Secret) |
| Інші сайти, з яких приймати форму | `ALLOWED_ORIGINS` (через кому) |

Захист від спаму: приховане поле `website` (honeypot), мінімум 3 секунди на заповнення, Turnstile (вмикається сам, коли задано обидва ключі). POST з чужих доменів відхиляється.

Якщо не налаштовано жодного каналу (KV, Telegram, таблиця або пошта), форма чесно показує помилку (503), а не губить заявку. KV `JOINS` підключається в `wrangler.jsonc` (`kv_namespaces`, id з дашборду); без KV номер має вигляд `K-XXXXXXX-міс-рік`.

## До запуску

- Реквізити рахунків для «Підтримати» (кнопка оплати вимкнена).
- Система відбору до команди, загальний чат команди.
- Англійські переклади документів.
- Прибрати `noindex` у `src/layouts/Base.astro`, підключити домен (canonical, og:url і sitemap уже на kamelchuk.org.ua).

# qr2.uz

Короткие ссылки и QR-коды со статистикой для бизнеса в Узбекистане (аналог bitly). Прод: https://qr2.uz

- Фронт: React + Vite + TypeScript + Tailwind v4, стили и токены дизайна v4 (`src/web/styles/globals.css` — токены shadcn, `qr2.css` — стили прототипа как есть, `app.css` — прод-слой). Поведение диалогов/меню — Radix (как в shadcn/ui).
- API и редиректор: Hono (`src/server`), БД через Drizzle. Сейчас Cloudflare Workers + D1 + Workers Assets; всё платформенное собрано в `src/server/worker.ts` и интерфейсе `Deps` (`src/server/deps.ts`) — для переноса на VPS (Node + PostgreSQL) нужен свой сборщик `Deps` и схема в `pg-core`.
- Документы: `docs/features.md` (функционал, тарифы, §5 персональные данные), `docs/designer-prompt.md`, `docs/forecast.md`, `docs/hosting-tasix.md`.

## Маршруты

| Путь | Что |
|---|---|
| `/<slug>` | короткая ссылка: 302 на адрес назначения, клик пишется в фоне (`waitUntil`) |
| `/<slug>?qr` | то же, переход помечается как скан QR |
| `/`, `/login`, `/signup`, `/pricing`, `/terms`, `/privacy` | публичные страницы |
| `/auth/google`, `/auth/telegram`, `/auth/email` | возврат после входа через Google/Telegram и ссылка из письма |
| `/app/…` | кабинет (дашборд, ссылки, статистика, QR, тарифы, настройки) |
| `root.qr2.uz/…` | админка (отдельный хост, см. «Администрирование») |
| `/api/…` | API (JSON) |

Все пути приложения зарезервированы и не могут быть слагами (`src/shared/slug.ts`). Заглушки редиректора (не найдена 404, истекла 410, пароль 401, заблокирована 451) — тот же SPA с меткой `window.__QR2_STUB__`.

## Данные и приватность

Сырой IP не хранится. При переходе определяются регион (по `request.cf`: 14 областей Узбекистана, иначе «вне Узбекистана» + страна), устройство, ОС, браузер и хост реферера (без пути и query). Уникальные посетители — хеш(суточная соль + IP + UA); соль случайная, хранится только текущие сутки. Боты и превью мессенджеров не считаются. Удаление аккаунта (Настройки) стирает ссылки, клики, сессии, счета и журнал действий пользователя.

## Разработка

```bash
npm install
npx wrangler d1 migrations apply qr2-uz --local
echo HASH_SECRET=local-dev-secret > .dev.vars
echo DEV_MAIL_LOG=1 >> .dev.vars  # вход по ссылке на почту: письмо не отправляется, ссылка — в логе wrangler
echo PUBLIC_ORIGIN=http://localhost:5178 >> .dev.vars  # куда ведут ссылки из писем и redirect_uri Google
npm run build                 # сборка фронта: сайт в dist/, админка в dist/_root
npm run dev:api               # wrangler dev на :8787 (API + редиректор + dist)
npm run dev:web               # vite на :5178, /api проксируется на :8787 (другой порт API — QR2_API_PORT)
node scripts/seed-local.mjs +998901112233 3000   # демо-клики в локальную БД для зарегистрированного номера
npm test                      # vitest: API через drizzle-orm/d1 поверх node:sqlite
```

Миграции: правка `src/server/db/schema.ts` → `npm run db:generate` → новая SQL-миграция в `migrations/`.

## Деплой

```bash
npm run deploy
```

`scripts/deploy.mjs`: тесты → typecheck и сборка → миграции D1 (remote) → `wrangler deploy` → секрет `HASH_SECRET` (создаётся один раз случайным, значение нигде не печатается) → смоук https://qr2.uz. Ключи Cloudflare берутся из `RemoteControl/runtime/secrets/cloudflare.env` только в окружение процесса (`scripts/wrangler.mjs`), в репозиторий не попадают. Любую команду wrangler с ключами: `node scripts/wrangler.mjs <args>`.

Ресурсы Cloudflare: Worker `qr2-uz` (custom domains `qr2.uz`, `www.qr2.uz` → 301 на `qr2.uz`), D1 `qr2-uz` (регион WEUR), cron раз в сутки — чистка сессий, окон rate limit, кликов старше 2 лет и событий пользователей старше 180 дней, журнала админа `admin_audit` старше 3 лет, пересчёт сегментов активности. Custom domain `root.qr2.uz` — админка.

## Администрирование (root.qr2.uz)

Админка живёт на отдельном поддомене **https://root.qr2.uz** (переменная `ADMIN_HOST`): там открывается только она — свой фронт (`src/web/admin.html` → `dist/_root`, отдельная сборка `vite.admin.config.ts`) и `/api/admin/*`. На qr2.uz путей `/admin`, `/_root` и `/api/admin/*` нет (404), на root.qr2.uz нет API сайта и редиректора коротких ссылок.

- **Вход**: телефон и пароль (только у кого `users.is_admin = 1`; для остальных — как неверный пароль), затем **обязательная 2FA** (TOTP, RFC 6238, любое приложение-аутентификатор). Сессия админки своя: host-only cookie `__Host-qr2_admin` (SameSite=Strict), живёт 12 часов без продления; cookie сайта к админке не подходит и наоборот.
- **2FA**: при первом входе — QR-код `otpauth://` и ключ текстом, подтверждение первым кодом, 10 одноразовых резервных кодов (в БД — только HMAC, показываются один раз; новые — в меню профиля). Секрет хранится зашифрованным AES-256-GCM ключом `ADMIN_TOTP_KEY` (32 байта base64; локально по http — фиксированный dev-ключ). Допуск ±1 шаг (30 с), тот же код дважды не принимается, после 5 неверных кодов ввод блокируется на 15 минут. Без подтверждённой в этой сессии 2FA (не старше 12 ч) все `/api/admin/*`, кроме входа и шагов 2FA, отвечают 403.
- **Разделы**: сводка (пользователи, новые, активные, платящие по тарифам, переходы, выручка, сегменты), пользователи (поиск, фильтры, сортировка, страницы на сервере, CSV для акций), карточка пользователя, «Что делают пользователи» (журнал `user_events`), жалобы и блокировка ссылок, журнал действий админа `admin_audit` (каждое изменение: кто, что, над кем, когда, было → стало; выгрузка CSV тоже).
- **Блокировка пользователя**: все сеансы закрываются, вход любым способом — 403 `user_blocked`; его ссылки отдают заглушку «Ссылка отключена» (404), страница bio — 404. Данные не удаляются, разблокировка возвращает всё как было.
- **Журнал действий пользователей** `user_events`: вход, регистрация, создание/изменение/удаление ссылки, публикация bio, смена тарифа, оплата — пишется в фоне (`waitUntil`), в `meta` только способ входа, слаг, тариф, сумма. Старше 180 дней удаляется cron; при удалении аккаунта стирается сразу целиком.
- **Сегменты активности** (новый, горячий, тёплый, остывает, спящий, ушёл) и признаки (платящий, тариф скоро истекает, упёрся в лимит): правила и пороги — `src/server/lib/segments.ts`; пересчёт раз в сутки (cron) и кнопкой на сводке, результат в `user_segments`.
- **Индексация и боты**: на всех ответах root.qr2.uz — `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` и `cache-control: no-store`, в HTML — `<meta name="robots">`, `/robots.txt` — `Disallow: /`. Запросы с User-Agent ботов (`bot|crawl|spider|slurp|preview`, превью мессенджеров), с пустым UA или помеченные платформой как проверенный бот — сразу 403. Всё это в коде приложения (переживёт переезд с Cloudflare).

Как стать админом (сначала зарегистрируйтесь на qr2.uz по телефону с паролем):

```bash
node scripts/make-admin.mjs +998XXXXXXXXX --remote          # прод; без --remote — локальная БД
node scripts/make-admin.mjs +998XXXXXXXXX --reset-2fa --remote   # потерян телефон и резервные коды
node scripts/make-admin.mjs +998XXXXXXXXX --revoke --remote      # снять права
```

Ключ 2FA на проде задаётся один раз (копию храните у себя: без него сохранённые секреты 2FA не расшифровать — тогда `--reset-2fa`):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # → node scripts/wrangler.mjs secret put ADMIN_TOTP_KEY
```

Локально: в `.dev.vars` — `PUBLIC_ORIGIN=http://localhost:5196`, `ADMIN_HOST=root.localhost`, `DEV_HOST_HEADER=1`; `npx wrangler dev --local --port 8796`, сайт — `QR2_API_PORT=8796 npx vite --port 5196`, админка — `QR2_API_PORT=8796 npm run dev:admin` → http://root.localhost:5197 (wrangler dev переписывает Host, поэтому vite-прокси передаёт хост админки в `x-qr2-host` — воркер верит ему только при `DEV_HOST_HEADER=1` и http).

## Что подключить (нужны ключи владельца)

| Что | Где | Переменные |
|---|---|---|
| Вход по SMS-коду (Eskiz / Playmobile) | `src/server/auth-providers.ts` | `SMS_PROVIDER`, `SMS_LOGIN`, `SMS_PASSWORD` |
| Вход через Telegram | там же, `src/server/routes/auth.ts` | `TELEGRAM_CLIENT_ID` (в `wrangler.toml`), `TELEGRAM_CLIENT_SECRET` (BotFather → Login Widget) |
| Вход через Google | там же | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Вход по ссылке на почту (Resend) | там же | `RESEND_API_KEY` (+ DNS-записи SPF/DKIM/DMARC) |
| Payme Merchant API | `src/server/payments.ts` (интерфейс `PaymentProvider`) | `PAYME_MERCHANT_ID`, `PAYME_KEY` |
| Click SHOP API | там же | `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY` |
| Uzum Merchant API | там же | ключи по договору |

Пошагово для Google, Telegram и Resend — `docs/auth-setup.md`. Секреты — `node scripts/wrangler.mjs secret put <NAME>`. Пока ключей нет, кнопки входа через SMS/Telegram/Google неактивны, поле почты скрыто, а оплата честно отвечает «скоро будет доступна» (`503 payments_unavailable`); тариф меняется только по подтверждению провайдера (`POST /api/billing/callback/:provider`).

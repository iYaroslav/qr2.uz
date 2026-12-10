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
| `/api/…` | API (JSON) |

Все пути приложения зарезервированы и не могут быть слагами (`src/shared/slug.ts`). Заглушки редиректора (не найдена 404, истекла 410, пароль 401, заблокирована 451) — тот же SPA с меткой `window.__QR2_STUB__`.

## Данные и приватность

Сырой IP не хранится. При переходе определяются регион (по `request.cf`: 14 областей Узбекистана, иначе «вне Узбекистана» + страна), устройство, ОС, браузер и хост реферера (без пути и query). Уникальные посетители — хеш(суточная соль + IP + UA); соль случайная, хранится только текущие сутки. Боты и превью мессенджеров не считаются. Удаление аккаунта (Настройки) стирает ссылки, клики, сессии и счета.

## Разработка

```bash
npm install
npx wrangler d1 migrations apply qr2-uz --local
echo HASH_SECRET=local-dev-secret > .dev.vars
echo DEV_MAIL_LOG=1 >> .dev.vars  # вход по ссылке на почту: письмо не отправляется, ссылка — в логе wrangler
echo PUBLIC_ORIGIN=http://localhost:5178 >> .dev.vars  # куда ведут ссылки из писем и redirect_uri Google
npm run build                 # сборка фронта в dist/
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

Ресурсы Cloudflare: Worker `qr2-uz` (custom domains `qr2.uz`, `www.qr2.uz` → 301 на `qr2.uz`), D1 `qr2-uz` (регион WEUR), cron раз в сутки — чистка сессий, окон rate limit и кликов старше 2 лет.

## Администрирование

Админ — флаг `users.is_admin`:

```bash
node scripts/wrangler.mjs d1 execute qr2-uz --remote --command "update users set is_admin = 1 where phone = '998XXXXXXXXX'"
```

API админа: `GET /api/admin/reports` (жалобы), `POST /api/admin/links/<slug>/block {reason}`, `POST /api/admin/links/<slug>/unblock`. Тариф вручную (пока нет оплаты): `update users set plan = 'start', plan_until = <unix> where phone = …`.

## Что подключить (нужны ключи владельца)

| Что | Где | Переменные |
|---|---|---|
| Вход по SMS-коду (Eskiz / Playmobile) | `src/server/auth-providers.ts` | `SMS_PROVIDER`, `SMS_LOGIN`, `SMS_PASSWORD` |
| Вход через Telegram | там же, `src/server/routes/auth.ts` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_NAME` (+ `/setdomain` в BotFather) |
| Вход через Google | там же | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Вход по ссылке на почту (Resend) | там же | `RESEND_API_KEY` (+ DNS-записи SPF/DKIM/DMARC) |
| Payme Merchant API | `src/server/payments.ts` (интерфейс `PaymentProvider`) | `PAYME_MERCHANT_ID`, `PAYME_KEY` |
| Click SHOP API | там же | `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY` |
| Uzum Merchant API | там же | ключи по договору |

Пошагово для Google, Telegram и Resend — `docs/auth-setup.md`. Секреты — `node scripts/wrangler.mjs secret put <NAME>`. Пока ключей нет, кнопки входа через SMS/Telegram/Google неактивны, поле почты скрыто, а оплата честно отвечает «скоро будет доступна» (`503 payments_unavailable`); тариф меняется только по подтверждению провайдера (`POST /api/billing/callback/:provider`).

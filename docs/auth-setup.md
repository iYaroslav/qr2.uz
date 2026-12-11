# Вход через Google, Telegram и почту — что настроить владельцу

Код уже на проде. Каждый способ включается сам, как только заданы его секреты: кнопка на `/login` становится активной, а в `https://qr2.uz/api/config` флаг `auth.google` / `auth.telegram` / `auth.email` меняется на `true`. Повторный деплой не нужен.

Секреты задаются из папки проекта (ключи Cloudflare подставляет обёртка, значение вводится в консоль и нигде не печатается):

```bash
node scripts/wrangler.mjs secret put ИМЯ_СЕКРЕТА
```

## 1. Google

1. Откройте https://console.cloud.google.com → вверху «Select a project» → **New project** → имя `QR2.uz` → Create.
2. Меню → **APIs & Services → OAuth consent screen** (в новом интерфейсе — **Google Auth Platform**) → Get started:
   - App name: `QR2.uz`, User support email — ваша почта;
   - Audience: **External**;
   - Contact information — ваша почта → Create.
3. **Branding**: логотип (`brand/` в репозитории, квадрат 120×120), App home page `https://qr2.uz`, Privacy policy `https://qr2.uz/privacy`, Terms of service `https://qr2.uz/terms`, Authorized domains — `qr2.uz` → Save.
4. **Data Access → Add or remove scopes**: отметьте `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` → Update → Save. Это «нечувствительные» права — отдельная проверка Google не нужна.
5. **Audience → Publish app** (статус *In production*). Пока приложение в режиме *Testing*, войти смогут только адреса из списка Test users.
6. **Clients → Create client**:
   - Application type: **Web application**, Name: `qr2.uz`;
   - Authorized JavaScript origins: `https://qr2.uz`;
   - Authorized redirect URIs: `https://qr2.uz/api/auth/google/callback` (ровно так, без `/` в конце);
   - Create → скопируйте **Client ID** и **Client secret** (secret показывается один раз — при потере создайте новый там же).
7. Секреты:
   ```bash
   node scripts/wrangler.mjs secret put GOOGLE_CLIENT_ID
   node scripts/wrangler.mjs secret put GOOGLE_CLIENT_SECRET
   ```
8. Проверка: `https://qr2.uz/login` → «Google» → выбор аккаунта → кабинет (новому аккаунту сайт предложит принять оферту).

## 2. Telegram

Вход идёт по OpenID Connect (https://core.telegram.org/bots/telegram-login): Client ID = id бота, id_token подписан RS256.

1. В Telegram откройте **@BotFather** → `/newbot` → имя `QR2.uz` → username бота, например `qr2uz_bot` (оканчивается на `bot`). Если бот уже есть — используйте его.
2. **@BotFather → ваш бот → Bot Settings → Login Widget** (в Mini App BotFather: бот → Login Widget). Подпись токена — RS256 (по умолчанию). Скопируйте **Client ID** (он же id бота; публичный, уже указан в `wrangler.toml` как `TELEGRAM_CLIENT_ID`) и **Client Secret**.
3. В списке разрешённых адресов (Redirect URI) добавьте `https://qr2.uz/api/auth/telegram/callback`. Для входа по ссылке без виджета Trusted Origin (`https://qr2.uz`) не обязателен, но его можно добавить.
   **Второй Redirect URI — для входа в админку:** `https://root.qr2.uz/api/admin/auth/telegram/callback` (тот же бот и секрет; без него кнопка «Войти через Telegram» на root.qr2.uz вернёт ошибку). Войти так сможет только существующий админ с привязанным Telegram (`node scripts/make-admin.mjs --list-telegram --remote`, `tg:<id>`); после входа всё равно запрашивается 2FA.
4. Секрет (никому не пересылайте и не коммитьте):
   ```bash
   node scripts/wrangler.mjs secret put TELEGRAM_CLIENT_SECRET
   ```
   Если Client ID другой — измените `TELEGRAM_CLIENT_ID` в `wrangler.toml`.
5. Проверка: `https://qr2.uz/login` → «Telegram» → подтвердите вход в Telegram → кабинет. Запрашиваются scope `openid profile` (id, имя, @username); телефон не запрашиваем.

Если секрет утёк — в BotFather → Login Widget выпустите новый Client Secret и задайте его через `secret put TELEGRAM_CLIENT_SECRET`.

## 3. Письма со ссылкой входа (Resend)

1. Зарегистрируйтесь на https://resend.com (бесплатно до 3 000 писем в месяц, 100 в сутки).
2. **Domains → Add domain** → `qr2.uz`, регион — **EU (Ireland)** (ближе к D1 в Европе).
3. Resend покажет DNS-записи. Если есть кнопка автонастройки для Cloudflare (**Auto configure**) — войдите через неё, записи добавятся сами. Вручную: Cloudflare → домен `qr2.uz` → **DNS → Records → Add record**, значения копируйте из Resend (ниже — какие записи будут):

   | Тип | Имя | Значение | Зачем |
   |---|---|---|---|
   | TXT | `resend._domainkey` | `p=MIGfMA0GCSq…` (ключ из Resend) | **DKIM** — подпись писем |
   | MX | `send` | `feedback-smtp.eu-west-1.amazonses.com`, приоритет 10 | возвраты (bounce) |
   | TXT | `send` | `v=spf1 include:amazonses.com ~all` | **SPF** — кто вправе отправлять |
   | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:ВАША_ПОЧТА` | **DMARC** — политика и отчёты |

   SPF и MX ставятся на поддомен `send.qr2.uz`, поэтому они не мешают будущей почте на самом `qr2.uz`. DMARC начните с `p=none`; через пару недель без проблем в отчётах можно ужесточить до `p=quarantine`. Если запись `_dmarc` уже есть — не создавайте вторую, оставьте одну.
4. Дождитесь статуса **Verified** у домена (обычно минуты, до пары часов).
5. **API Keys → Create API key**: имя `qr2-prod`, Permission — **Sending access**, Domain — `qr2.uz` → скопируйте ключ (показывается один раз).
6. Секрет:
   ```bash
   node scripts/wrangler.mjs secret put RESEND_API_KEY
   ```
   Отправитель уже задан в коде: `QR2.uz <noreply@qr2.uz>`.
7. Проверка: `https://qr2.uz/login` → поле «Почта» → «Получить ссылку для входа» → письмо приходит за несколько секунд, ссылка ведёт в кабинет и срабатывает один раз (живёт 15 минут). Если письма нет — Resend → **Emails** покажет статус и причину.

Пока `RESEND_API_KEY` не задан, поле почты на странице входа скрыто.

## Ограничения, которые уже работают

- Ссылка на почту: не больше 5 писем в час на один адрес и 20 в час с одного IP; ответ одинаковый для любого адреса (не раскрывает, есть ли аккаунт).
- Вход новым способом с тем же подтверждённым email (Google, ссылка на почту) попадает в тот же аккаунт; Telegram без привязки создаёт новый аккаунт — привязать Telegram к существующему можно в **Настройки → Профиль → Способы входа**.
- Последний способ входа отвязать нельзя.

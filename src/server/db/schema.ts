// Схема БД. Сейчас SQLite (Cloudflare D1); при переносе на VPS — тот же набор таблиц в PostgreSQL
// (типы простые: text/integer, время — unix-секунды, JSON — text).
import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  phone: text('phone'), // E.164 без «+»: 998901234567; null — вход без телефона
  email: text('email'), // контактный email из профиля (не обязательно подтверждён — подтверждённые в auth_identities)
  name: text('name').notNull().default(''),
  company: text('company').notNull().default(''),
  passwordHash: text('password_hash'), // null — вход только через внешние способы (Google, Telegram, почта)
  plan: text('plan').notNull().default('free'),
  planUntil: integer('plan_until'),
  lang: text('lang').notNull().default('ru'),
  isAdmin: integer('is_admin', { mode: 'boolean' }).notNull().default(false),
  consentVersion: text('consent_version').notNull(),
  consentAt: integer('consent_at').notNull(),
  createdAt: integer('created_at').notNull(),
}, (t) => [uniqueIndex('users_phone').on(t.phone), uniqueIndex('users_email').on(t.email)]);

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(), // SHA-256 от токена из cookie; сам токен не храним
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: integer('created_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
  device: text('device').notNull().default(''),
}, (t) => [index('sessions_user').on(t.userId)]);

/**
 * Способы входа. phone — subject = телефон (пароль в users.password_hash); google — sub из id_token;
 * telegram — id пользователя; email — адрес в нижнем регистре (подтверждён ссылкой из письма).
 * email — подтверждённый провайдером адрес (для связки аккаунтов по почте), label — подпись в настройках.
 */
export const authIdentities = sqliteTable('auth_identities', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(), // phone | google | telegram | email
  subject: text('subject').notNull(),
  email: text('email'),
  label: text('label').notNull().default(''),
  createdAt: integer('created_at').notNull(),
}, (t) => [uniqueIndex('auth_identities_provider_subject').on(t.provider, t.subject), index('auth_identities_user').on(t.userId), index('auth_identities_email').on(t.email)]);

/** Одноразовые ссылки входа на почту. Храним только SHA-256 токена; used_at — ссылка уже использована. */
export const emailTokens = sqliteTable('email_tokens', {
  id: text('id').primaryKey(), // SHA-256 от токена из письма
  email: text('email').notNull(),
  purpose: text('purpose').notNull(), // login | link
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }), // для link — кому привязать
  consent: integer('consent', { mode: 'boolean' }).notNull().default(false), // согласие с офертой дано при запросе
  lang: text('lang').notNull().default('ru'),
  next: text('next').notNull().default('/app'),
  createdAt: integer('created_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
}, (t) => [index('email_tokens_expires').on(t.expiresAt)]);

export const links = sqliteTable('links', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull(),
  slugKey: text('slug_key').notNull(), // slug в нижнем регистре — уникален
  customSlug: integer('custom_slug', { mode: 'boolean' }).notNull().default(false),
  url: text('url').notNull(),
  title: text('title').notNull().default(''),
  tags: text('tags').notNull().default('[]'), // JSON-массив строк
  passwordHash: text('password_hash'),
  expiresAt: integer('expires_at'),
  disabled: integer('disabled', { mode: 'boolean' }).notNull().default(false),
  blocked: integer('blocked', { mode: 'boolean' }).notNull().default(false),
  blockedReason: text('blocked_reason'),
  qr: text('qr'), // JSON настроек QR; null — QR не создан
  qrAt: integer('qr_at'),
  clicks: integer('clicks').notNull().default(0), // счётчик для списков (без агрегации)
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
}, (t) => [uniqueIndex('links_slug_key').on(t.slugKey), index('links_user_created').on(t.userId, t.createdAt)]);

export const clicks = sqliteTable('clicks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  linkId: text('link_id').notNull().references(() => links.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  ts: integer('ts').notNull(),
  day: text('day').notNull(), // YYYY-MM-DD по Ташкенту
  hour: integer('hour').notNull(), // 0–23 по Ташкенту
  source: text('source').notNull(), // link | qr
  region: text('region').notNull(), // ключ области UZ | uz | abroad | unknown
  country: text('country').notNull().default(''),
  device: text('device').notNull(), // mobile | tablet | desktop
  os: text('os').notNull(),
  browser: text('browser').notNull(),
  referrer: text('referrer').notNull().default(''), // только хост
  visitor: text('visitor').notNull(), // хеш(IP+UA+суточная соль); сырой IP не хранится
}, (t) => [index('clicks_link_ts').on(t.linkId, t.ts), index('clicks_user_ts').on(t.userId, t.ts)]);

/** Суточные соли для хеша посетителя. Удаляются после смены суток — восстановить хеш нельзя. */
export const salts = sqliteTable('salts', {
  day: text('day').primaryKey(),
  salt: text('salt').notNull(),
});

export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').notNull(),
  window: integer('window').notNull(),
  count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.window] })]);

export const reports = sqliteTable('reports', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull(),
  linkId: text('link_id'),
  reason: text('reason').notNull(),
  text: text('text').notNull().default(''),
  createdAt: integer('created_at').notNull(),
  resolved: integer('resolved', { mode: 'boolean' }).notNull().default(false),
});

export const subscriptions = sqliteTable('subscriptions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull(),
  period: text('period').notNull(), // month | year
  status: text('status').notNull(), // active | cancelled | expired
  currentPeriodEnd: integer('current_period_end').notNull(),
  createdAt: integer('created_at').notNull(),
}, (t) => [index('subscriptions_user').on(t.userId)]);

export const invoices = sqliteTable('invoices', {
  id: text('id').primaryKey(),
  number: text('number').notNull(), // QR2-2026-000001
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull(),
  period: text('period').notNull(),
  amount: integer('amount').notNull(), // тийины, с НДС
  status: text('status').notNull(), // pending | paid | failed | expired | cancelled
  provider: text('provider').notNull(), // click | payme | uzum | invoice
  providerTx: text('provider_tx'),
  createdAt: integer('created_at').notNull(),
  paidAt: integer('paid_at'),
}, (t) => [index('invoices_user').on(t.userId), uniqueIndex('invoices_number').on(t.number)]);

/** Страница link-in-bio (/b/<slug>). Черновик редактора — JSON как есть; published — готовый ответ GET /api/bio/:slug. */
export const bioPages = sqliteTable('bio_pages', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  draft: text('draft').notNull(), // JSON черновика редактора
  dirty: integer('dirty', { mode: 'boolean' }).notNull().default(true), // черновик отличается от опубликованного
  slug: text('slug'), // адрес опубликованной страницы
  slugKey: text('slug_key'), // slug в нижнем регистре — уникален среди опубликованных
  published: text('published'), // JSON BioPublic без branding; null — не опубликована
  publishedAt: integer('published_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
}, (t) => [uniqueIndex('bio_pages_slug_key').on(t.slugKey), index('bio_pages_user').on(t.userId)]);

// Админка: только на хосте ADMIN_HOST (root.qr2.uz), своя сессия (12 ч) и обязательная 2FA (TOTP).
//
// Вход:   POST /api/admin/auth/login {phone, password} — только у кого users.is_admin (иначе как неверный пароль).
//         Через Telegram: GET /api/admin/auth/telegram/start → oauth.telegram.org → GET /api/admin/auth/telegram/callback
//         (только существующий админ с привязанным Telegram; пользователей не создаёт) → тот же шаг 2FA, что и после пароля.
// 2FA:    GET /api/admin/session → state: setup | verify | ok.
//         setup:  POST /api/admin/2fa/setup → {secret, otpauth}; POST /api/admin/2fa/confirm {code} → 10 резервных кодов (один раз).
//         verify: POST /api/admin/2fa/verify {code} — код из приложения или резервный.
// Всё остальное под /api/admin/* — только админ И подтверждённая в этой сессии 2FA не старше 12 ч, иначе 403.
// Каждое изменяющее действие пишется в admin_audit.
import { Hono } from 'hono';
import { alias } from 'drizzle-orm/sqlite-core';
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, like, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import {
  adminAudit, adminBackupCodes, adminTotp, authIdentities, bioPages, clicks, invoices, links, reports, sessions, subscriptions, userEvents, userSegments, users,
} from '../db/schema';
import { ApiError, readJson, requireUser, str, type AppEnv, type C, type User } from '../http';
import { hmac, newId, randomToken, verifyPassword } from '../lib/crypto';
import { createSession, destroySession } from '../lib/session';
import { pkceChallenge } from '../lib/google';
import { avatarPath, saveAvatar } from '../lib/avatar';
import { exchangeTelegramCode, telegramAuthUrl, verifyTelegramIdToken } from '../lib/telegram';
import { clearSignedCookie, readSignedCookie, setSignedCookie } from '../lib/signed';
import { rateLimit } from '../lib/ratelimit';
import { addDays, dayStart, nowSec, tashkentDay } from '../lib/time';
import { base32Encode, otpauthUrl, verifyTotp } from '../lib/totp';
import { open, seal } from '../lib/secretbox';
import { audit } from '../lib/audit';
import { hasMfa } from '../lib/mfa';
import { BACKUP_CODES, newBackupCode, normBackup } from '../lib/backup-codes';
import { logEvent } from '../lib/events';
import { recomputeSegments, SEGMENTS } from '../lib/segments';
import { findBySlug } from './redirect';
import { effectivePlan, normalizePhone } from './account';
import { linkStatus } from './links';
import { PLAN_IDS, isPlanId } from '../../shared/plans';
import type { DB } from '../deps';

/** Повторный ввод кода 2FA — через 12 часов (совпадает со сроком сессии админки). */
export const MFA_TTL = 24 * 3600; // продлевается при активности (lib/session.ts)
/** 5 неверных кодов подряд — блокировка ввода на 15 минут. */
export const MFA_MAX_FAILS = 5;
export const MFA_LOCK = 15 * 60;
const DAY = 86400;

const r = new Hono<AppEnv>();

// ── 2FA: хранение и проверка ──────────────────────────────────
type TotpRow = typeof adminTotp.$inferSelect;

function totpKey(c: C): string {
  const k = c.env.adminTotpKey;
  if (!k) throw new ApiError(503, 'admin_key_missing');
  return k;
}

const totpOf = (db: DB, userId: string) => db.select().from(adminTotp).where(eq(adminTotp.userId, userId)).get();

const backupHash = (c: C, userId: string, code: string) => hmac(c.env.hashSecret, `backup|${userId}|${normBackup(code)}`);

/** Новые 10 резервных кодов (старые удаляются). В БД — только HMAC; сами коды показываются один раз. */
async function issueBackupCodes(c: C, userId: string): Promise<string[]> {
  const now = nowSec();
  const codes = Array.from({ length: BACKUP_CODES }, newBackupCode);
  await c.env.db.delete(adminBackupCodes).where(eq(adminBackupCodes.userId, userId));
  const rows = await Promise.all(codes.map(async (code) => ({ id: newId(), userId, codeHash: await backupHash(c, userId, code), createdAt: now })));
  for (let i = 0; i < rows.length; i += 5) await c.env.db.insert(adminBackupCodes).values(rows.slice(i, i + 5));
  return codes;
}

function checkLock(row: TotpRow, now: number): void {
  if (row.lockedUntil !== null && row.lockedUntil > now) throw new ApiError(429, 'mfa_locked', { retryAfter: row.lockedUntil - now });
}

/** Неверный код: счётчик, на пятом — блокировка на 15 минут. */
async function failAttempt(c: C, row: TotpRow, now: number): Promise<never> {
  const failed = row.failed + 1;
  if (failed >= MFA_MAX_FAILS) {
    await c.env.db.update(adminTotp).set({ failed: 0, lockedUntil: now + MFA_LOCK }).where(eq(adminTotp.userId, row.userId));
    throw new ApiError(429, 'mfa_locked', { retryAfter: MFA_LOCK });
  }
  await c.env.db.update(adminTotp).set({ failed }).where(eq(adminTotp.userId, row.userId));
  throw new ApiError(422, 'code_invalid', { attemptsLeft: MFA_MAX_FAILS - failed });
}

/**
 * Проверка кода: 6 цифр — TOTP (±1 шаг, только шаг новее последнего принятого — атомарно),
 * иначе — резервный код (помечается использованным атомарно). Возвращает способ.
 */
async function checkCode(c: C, row: TotpRow, codeRaw: unknown, now: number): Promise<'totp' | 'backup'> {
  const code = str(codeRaw, 40).replace(/\s/g, '');
  checkLock(row, now);
  if (/^\d{6}$/.test(code)) {
    const secret = await open(totpKey(c), row.secretEnc, row.userId);
    const step = await verifyTotp(secret, code, now, row.lastStep);
    if (step !== null) {
      // защита от гонки двух запросов с одним кодом: last_step двигается только вперёд
      const ok = await c.env.db.update(adminTotp).set({ lastStep: step, failed: 0, lockedUntil: null })
        .where(and(eq(adminTotp.userId, row.userId), lt(adminTotp.lastStep, step))).returning({ s: adminTotp.lastStep });
      if (ok.length) return 'totp';
    }
    return failAttempt(c, row, now);
  }
  if (row.confirmedAt !== null && normBackup(code).length === 8) {
    const h = await backupHash(c, row.userId, code);
    const used = await c.env.db.update(adminBackupCodes).set({ usedAt: now })
      .where(and(eq(adminBackupCodes.userId, row.userId), eq(adminBackupCodes.codeHash, h), isNull(adminBackupCodes.usedAt))).returning({ id: adminBackupCodes.id });
    if (used.length) {
      await c.env.db.update(adminTotp).set({ failed: 0, lockedUntil: null }).where(eq(adminTotp.userId, row.userId));
      return 'backup';
    }
  }
  return failAttempt(c, row, now);
}

async function markMfa(c: C, now: number): Promise<void> {
  const sid = c.get('sessionId');
  if (!sid) throw new ApiError(401, 'unauthorized');
  await c.env.db.update(sessions).set({ mfaAt: now }).where(eq(sessions.id, sid));
  c.set('mfaAt', now);
}

type MfaState = 'setup' | 'verify' | 'ok';
function mfaState(c: C, row: TotpRow | undefined, now: number): MfaState {
  if (!row || row.confirmedAt === null) return 'setup';
  const at = c.get('mfaAt');
  return at !== null && now - at < MFA_TTL ? 'ok' : 'verify';
}

/** Сессия админки: пользователь есть и всё ещё админ (флаг могли снять). */
function sessionAdmin(c: C): User {
  const u = requireUser(c);
  if (!u.isAdmin) throw new ApiError(403, 'forbidden');
  return u;
}

// ── Доступ ────────────────────────────────────────────────────
// Без подтверждённой 2FA открыты только вход, состояние сессии и шаги 2FA.
const OPEN_PATHS = new Set(['/api/admin/auth/config', '/api/admin/auth/telegram/start', '/api/admin/auth/telegram/callback', '/api/admin/auth/login', '/api/admin/auth/logout', '/api/admin/session', '/api/admin/2fa/setup', '/api/admin/2fa/confirm', '/api/admin/2fa/verify']);

r.use('/admin/*', async (c, next) => {
  if (!OPEN_PATHS.has(c.req.path)) {
    const u = sessionAdmin(c);
    const st = mfaState(c, await totpOf(c.env.db, u.id), nowSec());
    if (st === 'setup') throw new ApiError(403, 'mfa_setup_required');
    if (st === 'verify') throw new ApiError(403, 'mfa_required');
  }
  await next();
});

// ── Вход ──────────────────────────────────────────────────────
r.post('/admin/auth/login', async (c) => {
  const b = await readJson(c);
  const phone = normalizePhone(str(b.phone, 32));
  const password = typeof b.password === 'string' ? b.password : '';
  if (!phone) throw new ApiError(422, 'phone_invalid');
  await rateLimit(c.env, 'admin-login-ip', c.env.clientIp(c.req.raw), 10, 900);
  await rateLimit(c.env, 'admin-login-phone', phone, 5, 900);
  const row = await c.env.db.select({ user: users }).from(authIdentities)
    .innerJoin(users, eq(users.id, authIdentities.userId))
    .where(and(eq(authIdentities.provider, 'phone'), eq(authIdentities.subject, phone))).get();
  const u = row?.user;
  // не-админ и неверный пароль неотличимы
  if (!u || !u.isAdmin || u.blockedAt !== null || u.passwordHash === null || !(await verifyPassword(password, u.passwordHash))) throw new ApiError(401, 'bad_credentials');
  await createSession(c, u.id);
  await audit(c.env.db, u.id, 'admin.login', { type: 'admin', id: u.id });
  const t = await totpOf(c.env.db, u.id);
  return c.json({ state: t && t.confirmedAt !== null ? 'verify' : 'setup' });
});

// ── Вход через Telegram (OpenID Connect) ──────────────────────
// state/PKCE — подписанная cookie только этого хоста (без Domain), Lax (нужна при возврате с oauth.telegram.org), 10 минут.
const TG_COOKIE = 'qr2_admin_oauth';
const TG_COOKIE_PATH = '/api/admin/auth';
const TG_TTL = 600;
const adminTelegramRedirectUri = (c: C) => `${c.env.secureCookies ? 'https' : 'http'}://${c.env.adminHost}/api/admin/auth/telegram/callback`;
/** Куда вернуть браузер при неудаче: на экран входа с кодом ошибки (одинаковым для «нет такого», «не админ», «заблокирован»). */
const tgFail = (c: C, code: string) => c.redirect(`/?tg_error=${encodeURIComponent(code)}`);

r.get('/admin/auth/config', (c) => c.json({ telegram: !!c.env.authProviders.telegram }));

r.get('/admin/auth/telegram/start', async (c) => {
  const tg = c.env.authProviders.telegram;
  if (!tg) return tgFail(c, 'provider_disabled');
  try {
    await rateLimit(c.env, 'admin-login-ip', c.env.clientIp(c.req.raw), 10, 900);
  } catch (e) {
    if (e instanceof ApiError) return tgFail(c, e.code);
    throw e;
  }
  const state = randomToken(16), verifier = randomToken(32), nonce = randomToken(16);
  await setSignedCookie(c, TG_COOKIE, { p: 'admin-telegram', state, verifier, nonce }, TG_TTL, TG_COOKIE_PATH);
  return c.redirect(telegramAuthUrl({ clientId: tg.clientId, redirectUri: adminTelegramRedirectUri(c), state, challenge: await pkceChallenge(verifier), nonce }));
});

r.get('/admin/auth/telegram/callback', async (c) => {
  const st = await readSignedCookie<{ p?: string; state?: string; verifier?: string; nonce?: string }>(c, TG_COOKIE);
  clearSignedCookie(c, TG_COOKIE, TG_COOKIE_PATH);
  const tg = c.env.authProviders.telegram;
  if (!tg) return tgFail(c, 'provider_disabled');
  if (!st || st.p !== 'admin-telegram' || !st.state || st.state !== c.req.query('state') || !st.verifier || !st.nonce) return tgFail(c, 'state_invalid');
  if (c.req.query('error')) return tgFail(c, 'cancelled');
  const code = c.req.query('code');
  if (!code) return tgFail(c, 'state_invalid');
  try {
    await rateLimit(c.env, 'admin-login-ip', c.env.clientIp(c.req.raw), 10, 900);
    const idToken = await exchangeTelegramCode(c.env.fetch, { clientId: tg.clientId, clientSecret: tg.clientSecret, redirectUri: adminTelegramRedirectUri(c), code, verifier: st.verifier });
    const claims = await verifyTelegramIdToken(c.env.fetch, idToken, { clientId: tg.clientId, nonce: st.nonce, now: nowSec() });
    await rateLimit(c.env, 'admin-login-tg', claims.id, 5, 900);
    const row = await c.env.db.select({ user: users }).from(authIdentities)
      .innerJoin(users, eq(users.id, authIdentities.userId))
      .where(and(eq(authIdentities.provider, 'telegram'), eq(authIdentities.subject, claims.id))).get();
    const u = row?.user;
    // нет аккаунта, не админ, заблокирован — неотличимы; пользователей отсюда не создаём
    if (!u || !u.isAdmin || u.blockedAt !== null) return tgFail(c, 'bad_credentials');
    await createSession(c, u.id);
    await saveAvatar(c.env.db, u.id, claims.picture);
    await audit(c.env.db, u.id, 'admin.login', { type: 'admin', id: u.id }, null, { method: 'telegram' });
    // дальше — тот же шлюз 2FA, что и после пароля (setup / verify определяет GET /api/admin/session)
    return c.redirect('/');
  } catch (e) {
    if (e instanceof ApiError) return tgFail(c, e.code === 'rate_limited' ? 'rate_limited' : 'bad_credentials');
    console.error('admin telegram callback failed', e);
    return tgFail(c, 'telegram_invalid');
  }
});

r.post('/admin/auth/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

r.get('/admin/session', async (c) => {
  const u = sessionAdmin(c);
  const now = nowSec();
  const t = await totpOf(c.env.db, u.id);
  const left = t ? await c.env.db.select({ n: count() }).from(adminBackupCodes).where(and(eq(adminBackupCodes.userId, u.id), isNull(adminBackupCodes.usedAt))).get() : null;
  return c.json({
    user: { id: u.id, name: u.name, phone: u.phone, email: u.email, avatar: avatarPath(u) },
    state: mfaState(c, t, now),
    lockedUntil: t?.lockedUntil && t.lockedUntil > now ? t.lockedUntil : null,
    backupLeft: t?.confirmedAt ? (left?.n ?? 0) : null,
    mfaUntil: c.get('mfaAt') !== null ? (c.get('mfaAt') as number) + MFA_TTL : null,
  });
});

// ── 2FA ───────────────────────────────────────────────────────
/** Начало настройки: новый секрет (до подтверждения его можно перевыпустить). */
r.post('/admin/2fa/setup', async (c) => {
  const u = sessionAdmin(c);
  const key = totpKey(c);
  await rateLimit(c.env, 'admin-2fa-setup', u.id, 10, 3600);
  const cur = await totpOf(c.env.db, u.id);
  if (cur?.confirmedAt) throw new ApiError(409, 'mfa_already_set');
  if (cur) checkLock(cur, nowSec());
  const secret = crypto.getRandomValues(new Uint8Array(20));
  const secretEnc = await seal(key, secret, u.id);
  const now = nowSec();
  if (cur) await c.env.db.update(adminTotp).set({ secretEnc, lastStep: 0 }).where(eq(adminTotp.userId, u.id));
  else await c.env.db.insert(adminTotp).values({ userId: u.id, secretEnc, createdAt: now });
  const b32 = base32Encode(secret);
  return c.json({ secret: b32, otpauth: otpauthUrl(b32, u.phone ? '+' + u.phone : u.email || u.id) });
});

/** Подтверждение первым кодом: 2FA включена, сессия подтверждена, 10 резервных кодов — показываются один раз. */
r.post('/admin/2fa/confirm', async (c) => {
  const u = sessionAdmin(c);
  const b = await readJson(c);
  await rateLimit(c.env, 'admin-2fa-ip', c.env.clientIp(c.req.raw), 30, 900);
  const row = await totpOf(c.env.db, u.id);
  if (!row) throw new ApiError(409, 'mfa_not_started');
  if (row.confirmedAt) throw new ApiError(409, 'mfa_already_set');
  const now = nowSec();
  await checkCode(c, row, b.code, now);
  await c.env.db.update(adminTotp).set({ confirmedAt: now }).where(eq(adminTotp.userId, u.id));
  const codes = await issueBackupCodes(c, u.id);
  await markMfa(c, now);
  await audit(c.env.db, u.id, '2fa.enable', { type: 'admin', id: u.id });
  return c.json({ backupCodes: codes });
});

r.post('/admin/2fa/verify', async (c) => {
  const u = sessionAdmin(c);
  const b = await readJson(c);
  await rateLimit(c.env, 'admin-2fa-ip', c.env.clientIp(c.req.raw), 30, 900);
  const row = await totpOf(c.env.db, u.id);
  if (!row || row.confirmedAt === null) throw new ApiError(409, 'mfa_not_set');
  const now = nowSec();
  const how = await checkCode(c, row, b.code, now);
  await markMfa(c, now);
  if (how === 'backup') await audit(c.env.db, u.id, '2fa.backup_used', { type: 'admin', id: u.id });
  return c.json({ ok: true, method: how });
});

/** Новые резервные коды (старые перестают действовать). */
r.post('/admin/2fa/backup-codes', async (c) => {
  const u = sessionAdmin(c);
  const codes = await issueBackupCodes(c, u.id);
  await audit(c.env.db, u.id, '2fa.backup_regenerate', { type: 'admin', id: u.id });
  return c.json({ backupCodes: codes });
});

// ── Сводка ────────────────────────────────────────────────────
const periodDays = (v: string | undefined) => (v === '7' ? 7 : v === '90' ? 90 : 30);

/** Платный тариф действует: не free и срок не истёк. */
const payingCond = (now: number) => and(ne(users.plan, 'free'), or(isNull(users.planUntil), gte(users.planUntil, now)));

r.get('/admin/summary', async (c) => {
  const db = c.env.db;
  const now = nowSec();
  const days = periodDays(c.req.query('days'));
  const today = tashkentDay(now);
  const fromDay = addDays(today, -(days - 1));
  const from = dayStart(fromDay);
  const u = await db.select({
    total: count(),
    new7: sql<number>`coalesce(sum(case when ${users.createdAt} >= ${now - 7 * DAY} then 1 else 0 end), 0)`,
    new30: sql<number>`coalesce(sum(case when ${users.createdAt} >= ${now - 30 * DAY} then 1 else 0 end), 0)`,
    newPeriod: sql<number>`coalesce(sum(case when ${users.createdAt} >= ${from} then 1 else 0 end), 0)`,
    active7: sql<number>`coalesce(sum(case when ${users.lastSeenAt} >= ${now - 7 * DAY} then 1 else 0 end), 0)`,
    blocked: sql<number>`coalesce(sum(case when ${users.blockedAt} is not null then 1 else 0 end), 0)`,
  }).from(users).get();
  const paying = await db.select({ plan: users.plan, n: count() }).from(users).where(payingCond(now)).groupBy(users.plan);
  const series = await db.select({ day: clicks.day, n: count(), qr: sql<number>`coalesce(sum(case when ${clicks.source} = 'qr' then 1 else 0 end), 0)` })
    .from(clicks).where(gte(clicks.ts, from)).groupBy(clicks.day);
  const byDay = new Map(series.map((s) => [s.day, s]));
  const out: { day: string; clicks: number; scans: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(fromDay, i);
    const s = byDay.get(d);
    out.push({ day: d, clicks: s?.n ?? 0, scans: Number(s?.qr ?? 0) });
  }
  const rev = await db.select({
    total: sql<number>`coalesce(sum(${invoices.amount}), 0)`,
    period: sql<number>`coalesce(sum(case when ${invoices.paidAt} >= ${from} then ${invoices.amount} else 0 end), 0)`,
    n: count(),
  }).from(invoices).where(eq(invoices.status, 'paid')).get();
  const seg = await db.select({ segment: userSegments.segment, n: count(), at: sql<number>`max(${userSegments.computedAt})` }).from(userSegments).groupBy(userSegments.segment);
  const flags = await db.select({
    expiring: sql<number>`coalesce(sum(case when ${userSegments.expiring} = 1 then 1 else 0 end), 0)`,
    atLimit: sql<number>`coalesce(sum(case when ${userSegments.atLimit} = 1 then 1 else 0 end), 0)`,
  }).from(userSegments).get();
  const open = await db.select({ n: count() }).from(reports).where(eq(reports.resolved, false)).get();
  return c.json({
    period: { days, from: fromDay },
    users: { total: u?.total ?? 0, new7: Number(u?.new7), new30: Number(u?.new30), newPeriod: Number(u?.newPeriod), active7: Number(u?.active7), blocked: Number(u?.blocked) },
    paying: PLAN_IDS.filter((p) => p !== 'free').map((p) => ({ plan: p, n: paying.find((x) => x.plan === p)?.n ?? 0 })),
    clicks: { total: out.reduce((s, d) => s + d.clicks, 0), series: out },
    // тийины → сумы
    revenue: { total: Number(rev?.total) / 100, period: Number(rev?.period) / 100, invoices: rev?.n ?? 0 },
    segments: SEGMENTS.map((s) => ({ segment: s, n: seg.find((x) => x.segment === s)?.n ?? 0 })),
    segmentsAt: seg.reduce<number | null>((m, x) => Math.max(m ?? 0, Number(x.at) || 0) || null, null),
    flags: { expiring: Number(flags?.expiring ?? 0), atLimit: Number(flags?.atLimit ?? 0) },
    reportsOpen: open?.n ?? 0,
  });
});

// ── Пользователи ──────────────────────────────────────────────
type Q = (k: string) => string | undefined;

const linksCount = sql<number>`(select count(*) from links l where l.user_id = ${users.id})`;
const clicksSum = sql<number>`(select coalesce(sum(l.clicks), 0) from links l where l.user_id = ${users.id})`;

/** Фильтры списка (общие для таблицы и выгрузки CSV). */
function userWhere(q: Q, now: number): SQL | undefined {
  const cond: (SQL | undefined)[] = [];
  const text = (q('q') || '').trim().toLowerCase().slice(0, 100);
  if (text) {
    const pat = `%${text.replace(/[%_]/g, '')}%`;
    const digits = text.replace(/\D/g, '');
    cond.push(or(
      like(sql`lower(${users.name})`, pat), like(sql`lower(${users.email})`, pat), like(sql`lower(${users.company})`, pat), eq(users.id, text),
      digits.length >= 3 ? like(users.phone, `%${digits}%`) : undefined,
    ));
  }
  const plan = q('plan');
  if (plan === 'free') cond.push(or(eq(users.plan, 'free'), lt(users.planUntil, now)));
  else if (isPlanId(plan)) cond.push(and(eq(users.plan, plan), or(isNull(users.planUntil), gte(users.planUntil, now))));
  const status = q('status');
  if (status === 'blocked') cond.push(isNotNull(users.blockedAt));
  if (status === 'active') cond.push(isNull(users.blockedAt));
  const provider = q('provider');
  if (provider === 'phone' || provider === 'google' || provider === 'telegram' || provider === 'email') {
    cond.push(sql`exists (select 1 from auth_identities ai where ai.user_id = ${users.id} and ai.provider = ${provider})`);
  }
  const from = q('from'), to = q('to');
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) cond.push(gte(users.createdAt, dayStart(from)));
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) cond.push(lt(users.createdAt, dayStart(to) + DAY));
  const seg = q('segment');
  if (seg && (SEGMENTS as string[]).includes(seg)) cond.push(eq(userSegments.segment, seg));
  const flag = q('flag');
  if (flag === 'paying') cond.push(payingCond(now));
  if (flag === 'free') cond.push(or(eq(users.plan, 'free'), lt(users.planUntil, now)));
  if (flag === 'expiring') cond.push(eq(userSegments.expiring, true));
  if (flag === 'at_limit') cond.push(eq(userSegments.atLimit, true));
  const active = q('active');
  if (active === '7' || active === '30') cond.push(gte(users.lastSeenAt, now - Number(active) * DAY));
  if (active === 'idle30') cond.push(or(isNull(users.lastSeenAt), lt(users.lastSeenAt, now - 30 * DAY)));
  const list = cond.filter((x): x is SQL => !!x);
  return list.length ? and(...list) : undefined;
}

function userOrder(sort: string | undefined): SQL[] {
  switch (sort) {
    case 'old': return [asc(users.createdAt)];
    case 'seen': return [desc(sql`coalesce(${users.lastSeenAt}, 0)`), desc(users.createdAt)];
    case 'links': return [desc(linksCount), desc(users.createdAt)];
    case 'clicks': return [desc(clicksSum), desc(users.createdAt)];
    case 'name': return [asc(sql`lower(${users.name})`), desc(users.createdAt)];
    default: return [desc(users.createdAt)];
  }
}

const listCols = {
  id: users.id, name: users.name, avatarUrl: users.avatarUrl, phone: users.phone, email: users.email, company: users.company, plan: users.plan, planUntil: users.planUntil,
  createdAt: users.createdAt, lastSeenAt: users.lastSeenAt, blockedAt: users.blockedAt, isAdmin: users.isAdmin,
  segment: userSegments.segment, paying: userSegments.paying, expiring: userSegments.expiring, atLimit: userSegments.atLimit, lastActiveAt: userSegments.lastActiveAt,
  links: linksCount, clicks: clicksSum,
};

function planNow(row: { plan: string; planUntil: number | null }, now: number): string {
  return row.plan !== 'free' && row.planUntil !== null && row.planUntil < now ? 'free' : row.plan;
}

r.get('/admin/users', async (c) => {
  const db = c.env.db;
  const now = nowSec();
  const q: Q = (k) => c.req.query(k);
  const pageSize = Math.min(100, Math.max(5, Number(q('pageSize')) || 25));
  const page = Math.max(1, Math.floor(Number(q('page')) || 1));
  const where = userWhere(q, now);
  const tot = await db.select({ n: count() }).from(users).leftJoin(userSegments, eq(userSegments.userId, users.id)).where(where).get();
  const rows = await db.select(listCols).from(users).leftJoin(userSegments, eq(userSegments.userId, users.id))
    .where(where).orderBy(...userOrder(q('sort'))).limit(pageSize).offset((page - 1) * pageSize);
  const ids = rows.map((x) => x.id);
  const prov = ids.length ? await db.select({ userId: authIdentities.userId, provider: authIdentities.provider }).from(authIdentities).where(inArray(authIdentities.userId, ids)) : [];
  return c.json({
    total: tot?.n ?? 0, page, pageSize,
    items: rows.map((x) => ({
      id: x.id, name: x.name, avatar: avatarPath(x), phone: x.phone, email: x.email, company: x.company, plan: planNow(x, now), planUntil: x.planUntil,
      createdAt: x.createdAt, lastSeenAt: x.lastSeenAt, blocked: x.blockedAt !== null, isAdmin: x.isAdmin,
      segment: x.segment, flags: { paying: !!x.paying, expiring: !!x.expiring, atLimit: !!x.atLimit },
      links: Number(x.links), clicks: Number(x.clicks),
      providers: [...new Set(prov.filter((p) => p.userId === x.id).map((p) => p.provider))],
    })),
  });
});

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // защита от формул в Excel: =, +, -, @ в начале
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",;\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
};
const isoDate = (ts: number | null) => (ts ? tashkentDay(ts) : '');

/** Выгрузка отфильтрованного списка для акций (CSV, до 10 000 строк). Пишется в журнал админа. */
r.post('/admin/users/export', async (c) => {
  const u = sessionAdmin(c);
  const b = await readJson<Record<string, unknown>>(c);
  const filters: Record<string, string> = {};
  for (const k of ['q', 'plan', 'status', 'provider', 'from', 'to', 'segment', 'flag', 'active', 'sort']) if (typeof b[k] === 'string' && b[k]) filters[k] = (b[k] as string).slice(0, 100);
  const now = nowSec();
  const rows = await c.env.db.select(listCols).from(users).leftJoin(userSegments, eq(userSegments.userId, users.id))
    .where(userWhere((k) => filters[k], now)).orderBy(...userOrder(filters.sort)).limit(10_000);
  const head = ['name', 'phone', 'email', 'company', 'plan', 'plan_until', 'segment', 'flags', 'last_active', 'registered', 'status'];
  const lines = [head.join(',')];
  for (const x of rows) {
    const flags = [x.paying ? 'paying' : 'free', x.expiring ? 'expiring' : '', x.atLimit ? 'at_limit' : ''].filter(Boolean).join(' ');
    lines.push([x.name, x.phone ? '+' + x.phone : '', x.email, x.company, planNow(x, now), isoDate(x.planUntil), x.segment ?? '', flags,
      isoDate(Math.max(x.lastSeenAt ?? 0, x.lastActiveAt ?? 0) || null), isoDate(x.createdAt), x.blockedAt ? 'blocked' : 'active'].map(csvCell).join(','));
  }
  await audit(c.env.db, u.id, 'users.export', { type: 'users', id: '' }, null, { filters, count: rows.length });
  return new Response('﻿' + lines.join('\r\n') + '\r\n', {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="qr2-users-${tashkentDay(now)}.csv"`, 'cache-control': 'no-store' },
  });
});

async function userOr404(db: DB, id: string): Promise<User> {
  const u = await db.select().from(users).where(eq(users.id, id)).get();
  if (!u) throw new ApiError(404, 'not_found');
  return u;
}

r.get('/admin/users/:id', async (c) => {
  const db = c.env.db;
  const u = await userOr404(db, c.req.param('id'));
  const now = nowSec();
  const ids = await db.select({ provider: authIdentities.provider, label: authIdentities.label, createdAt: authIdentities.createdAt }).from(authIdentities).where(eq(authIdentities.userId, u.id)).orderBy(authIdentities.createdAt);
  const seg = await db.select().from(userSegments).where(eq(userSegments.userId, u.id)).get();
  const sub = await db.select().from(subscriptions).where(eq(subscriptions.userId, u.id)).orderBy(desc(subscriptions.createdAt)).get();
  const inv = await db.select().from(invoices).where(eq(invoices.userId, u.id)).orderBy(desc(invoices.createdAt)).limit(50);
  const lc = await db.select({
    total: count(),
    blocked: sql<number>`coalesce(sum(case when ${links.blocked} = 1 then 1 else 0 end), 0)`,
    disabled: sql<number>`coalesce(sum(case when ${links.disabled} = 1 then 1 else 0 end), 0)`,
    qr: sql<number>`coalesce(sum(case when ${links.qr} is not null then 1 else 0 end), 0)`,
    clicks: sql<number>`coalesce(sum(${links.clicks}), 0)`,
  }).from(links).where(eq(links.userId, u.id)).get();
  const top = await db.select().from(links).where(eq(links.userId, u.id)).orderBy(desc(links.clicks), desc(links.createdAt)).limit(10);
  const fromDay = addDays(tashkentDay(now), -29);
  const cs = await db.select({ day: clicks.day, n: count() }).from(clicks).where(and(eq(clicks.userId, u.id), gte(clicks.ts, dayStart(fromDay)))).groupBy(clicks.day);
  const csM = new Map(cs.map((x) => [x.day, x.n]));
  const series = Array.from({ length: 30 }, (_, i) => { const d = addDays(fromDay, i); return { day: d, clicks: csM.get(d) ?? 0 }; });
  const ss = await db.select().from(sessions).where(and(eq(sessions.userId, u.id), gte(sessions.expiresAt, now))).orderBy(desc(sessions.createdAt));
  const ev = await db.select().from(userEvents).where(eq(userEvents.userId, u.id)).orderBy(desc(userEvents.ts), desc(userEvents.id)).limit(50);
  const bio = await db.select({ slug: bioPages.slug, publishedAt: bioPages.publishedAt }).from(bioPages).where(eq(bioPages.userId, u.id)).get();
  const adm = alias(users, 'adm');
  const au = await db.select({ id: adminAudit.id, ts: adminAudit.ts, action: adminAudit.action, before: adminAudit.before, after: adminAudit.after, adminName: adm.name, adminPhone: adm.phone })
    .from(adminAudit).leftJoin(adm, eq(adm.id, adminAudit.adminId))
    .where(and(eq(adminAudit.targetType, 'user'), eq(adminAudit.targetId, u.id))).orderBy(desc(adminAudit.ts), desc(adminAudit.id)).limit(20);
  return c.json({
    user: {
      id: u.id, name: u.name, avatar: avatarPath(u), phone: u.phone, email: u.email, company: u.company, lang: u.lang, createdAt: u.createdAt, lastSeenAt: u.lastSeenAt,
      plan: u.plan, planUntil: u.planUntil, effectivePlan: effectivePlan(u), isAdmin: u.isAdmin, hasPassword: u.passwordHash !== null,
      twoFa: await hasMfa(db, u.id), blockedAt: u.blockedAt, blockedReason: u.blockedReason, consentVersion: u.consentVersion, consentAt: u.consentAt,
    },
    identities: ids,
    segment: seg ? { segment: seg.segment, flags: { paying: seg.paying, expiring: seg.expiring, atLimit: seg.atLimit }, lastActiveAt: seg.lastActiveAt, events7: seg.events7, events30: seg.events30, clicks30: seg.clicks30, clicksPrev30: seg.clicksPrev30, computedAt: seg.computedAt } : null,
    billing: {
      subscription: sub ? { plan: sub.plan, period: sub.period, status: sub.status, currentPeriodEnd: sub.currentPeriodEnd } : null,
      invoices: inv.map((i) => ({ id: i.id, number: i.number, plan: i.plan, period: i.period, amount: i.amount / 100, status: i.status, provider: i.provider, createdAt: i.createdAt, paidAt: i.paidAt })),
    },
    links: {
      total: lc?.total ?? 0, blocked: Number(lc?.blocked), disabled: Number(lc?.disabled), qr: Number(lc?.qr), clicks: Number(lc?.clicks),
      top: top.map((l) => ({ id: l.id, slug: l.slug, title: l.title, url: l.url, clicks: l.clicks, status: linkStatus(l, now), createdAt: l.createdAt })),
    },
    bio: bio?.slug ? { slug: bio.slug, publishedAt: bio.publishedAt } : null,
    clicks30: { total: series.reduce((s, d) => s + d.clicks, 0), series },
    sessions: ss.map((s) => ({ kind: s.kind, device: s.device, createdAt: s.createdAt, expiresAt: s.expiresAt, mfa: s.mfaAt !== null })),
    events: ev.map((e) => ({ id: e.id, ts: e.ts, type: e.type, meta: JSON.parse(e.meta) as Record<string, unknown> })),
    audit: au.map((a) => ({ id: a.id, ts: a.ts, action: a.action, before: a.before ? JSON.parse(a.before) : null, after: a.after ? JSON.parse(a.after) : null, admin: a.adminName || (a.adminPhone ? '+' + a.adminPhone : '') })),
  });
});

r.patch('/admin/users/:id/plan', async (c) => {
  const admin = sessionAdmin(c);
  const u = await userOr404(c.env.db, c.req.param('id'));
  const b = await readJson(c);
  if (!isPlanId(b.plan)) throw new ApiError(422, 'plan_invalid');
  let until: number | null = null;
  if (b.plan !== 'free' && b.until !== null && b.until !== undefined) {
    if (typeof b.until !== 'number' || !Number.isFinite(b.until)) throw new ApiError(422, 'until_invalid');
    until = Math.floor(b.until);
    if (until <= nowSec()) throw new ApiError(422, 'until_past');
  }
  const before = { plan: u.plan, planUntil: u.planUntil };
  const after = { plan: b.plan, planUntil: until };
  await c.env.db.update(users).set({ plan: b.plan, planUntil: until }).where(eq(users.id, u.id));
  await audit(c.env.db, admin.id, 'user.plan', { type: 'user', id: u.id }, before, after);
  logEvent(c.env, u.id, 'plan_change', { plan: b.plan, until, by: 'admin' });
  return c.json({ ok: true, ...after });
});

r.post('/admin/users/:id/block', async (c) => {
  const admin = sessionAdmin(c);
  const u = await userOr404(c.env.db, c.req.param('id'));
  if (u.id === admin.id) throw new ApiError(409, 'cannot_block_self');
  const b = await readJson(c);
  const reason = str(b.reason, 200);
  if (u.blockedAt !== null) throw new ApiError(409, 'already_blocked');
  const now = nowSec();
  await c.env.db.update(users).set({ blockedAt: now, blockedReason: reason || null }).where(eq(users.id, u.id));
  // все сеансы закрываются: вход и кабинет недоступны сразу
  const gone = await c.env.db.delete(sessions).where(eq(sessions.userId, u.id)).returning({ id: sessions.id });
  await audit(c.env.db, admin.id, 'user.block', { type: 'user', id: u.id }, { blocked: false }, { blocked: true, reason, sessionsClosed: gone.length });
  return c.json({ ok: true });
});

r.post('/admin/users/:id/unblock', async (c) => {
  const admin = sessionAdmin(c);
  const u = await userOr404(c.env.db, c.req.param('id'));
  if (u.blockedAt === null) throw new ApiError(409, 'not_blocked');
  await c.env.db.update(users).set({ blockedAt: null, blockedReason: null }).where(eq(users.id, u.id));
  await audit(c.env.db, admin.id, 'user.unblock', { type: 'user', id: u.id }, { blocked: true, reason: u.blockedReason }, { blocked: false });
  return c.json({ ok: true });
});

/** Завершить все сеансы пользователя (у себя — кроме текущего сеанса админки). */
r.post('/admin/users/:id/revoke-sessions', async (c) => {
  const admin = sessionAdmin(c);
  const u = await userOr404(c.env.db, c.req.param('id'));
  const sid = c.get('sessionId') ?? '';
  const gone = await c.env.db.delete(sessions).where(and(eq(sessions.userId, u.id), ne(sessions.id, sid))).returning({ id: sessions.id });
  await audit(c.env.db, admin.id, 'user.revoke_sessions', { type: 'user', id: u.id }, null, { count: gone.length });
  return c.json({ ok: true, count: gone.length });
});

r.post('/admin/segments/recompute', async (c) => {
  const admin = sessionAdmin(c);
  const n = await recomputeSegments(c.env.db, nowSec());
  await audit(c.env.db, admin.id, 'segments.recompute', { type: 'segments', id: '' }, null, { count: n });
  return c.json({ ok: true, count: n });
});

// ── Что делают пользователи ───────────────────────────────────
const EVENT_TYPES = ['login', 'register', 'link_create', 'link_update', 'link_delete', 'bio_publish', 'plan_change', 'payment', '2fa_enable', '2fa_disable', '2fa_backup_login', '2fa_backup_regen'];

r.get('/admin/events', async (c) => {
  const type = c.req.query('type');
  const before = Number(c.req.query('before')) || 0;
  const limit = Math.min(100, Math.max(10, Number(c.req.query('limit')) || 50));
  const cond: SQL[] = [];
  if (type && EVENT_TYPES.includes(type)) cond.push(eq(userEvents.type, type));
  if (before > 0) cond.push(lt(userEvents.id, before));
  const rows = await c.env.db.select({ id: userEvents.id, ts: userEvents.ts, type: userEvents.type, meta: userEvents.meta, userId: userEvents.userId, name: users.name, phone: users.phone, email: users.email })
    .from(userEvents).leftJoin(users, eq(users.id, userEvents.userId))
    .where(cond.length ? and(...cond) : undefined).orderBy(desc(userEvents.id)).limit(limit);
  return c.json({
    items: rows.map((e) => ({ id: e.id, ts: e.ts, type: e.type, meta: JSON.parse(e.meta) as Record<string, unknown>, user: { id: e.userId, name: e.name ?? '', phone: e.phone, email: e.email } })),
    next: rows.length === limit ? rows[rows.length - 1].id : null,
  });
});

// ── Жалобы и блокировка ссылок ────────────────────────────────
r.get('/admin/reports', async (c) => {
  const status = c.req.query('status') || 'open';
  const where = status === 'all' ? undefined : eq(reports.resolved, status === 'resolved');
  const rows = await c.env.db.select({ r: reports, url: links.url, blocked: links.blocked, blockedReason: links.blockedReason, ownerId: links.userId })
    .from(reports).leftJoin(links, eq(links.id, reports.linkId)).where(where).orderBy(desc(reports.createdAt)).limit(200);
  return c.json({
    items: rows.map((x) => ({
      id: x.r.id, slug: x.r.slug, reason: x.r.reason, text: x.r.text, createdAt: x.r.createdAt, resolved: x.r.resolved,
      link: x.url !== null ? { url: x.url, blocked: !!x.blocked, blockedReason: x.blockedReason, ownerId: x.ownerId } : null,
    })),
  });
});

r.post('/admin/reports/:id/resolve', async (c) => {
  const admin = sessionAdmin(c);
  const rep = await c.env.db.select().from(reports).where(eq(reports.id, c.req.param('id'))).get();
  if (!rep) throw new ApiError(404, 'not_found');
  await c.env.db.update(reports).set({ resolved: true }).where(eq(reports.id, rep.id));
  await audit(c.env.db, admin.id, 'report.resolve', { type: 'report', id: rep.id }, { resolved: rep.resolved }, { resolved: true, slug: rep.slug });
  return c.json({ ok: true });
});

r.get('/admin/links', async (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase().slice(0, 80);
  const cond: SQL[] = [];
  if (c.req.query('blocked') === '1') cond.push(eq(links.blocked, true));
  if (q) cond.push(or(like(links.slugKey, `%${q.replace(/[%_]/g, '')}%`), like(sql`lower(${links.url})`, `%${q.replace(/[%_]/g, '')}%`)) as SQL);
  const rows = await c.env.db.select({ l: links, name: users.name, phone: users.phone, email: users.email }).from(links).innerJoin(users, eq(users.id, links.userId))
    .where(cond.length ? and(...cond) : undefined).orderBy(desc(links.updatedAt)).limit(50);
  return c.json({ items: rows.map((x) => ({ id: x.l.id, slug: x.l.slug, url: x.l.url, title: x.l.title, clicks: x.l.clicks, blocked: x.l.blocked, blockedReason: x.l.blockedReason, status: linkStatus(x.l), owner: { id: x.l.userId, name: x.name, phone: x.phone, email: x.email } })) });
});

r.post('/admin/links/:slug/block', async (c) => {
  const admin = sessionAdmin(c);
  const b = await readJson(c);
  const link = await findBySlug(c.env, c.req.param('slug'));
  if (!link) throw new ApiError(404, 'not_found');
  const reason = str(b.reason, 200) || 'abuse';
  await c.env.db.update(links).set({ blocked: true, blockedReason: reason, updatedAt: nowSec() }).where(eq(links.id, link.id));
  await c.env.db.update(reports).set({ resolved: true }).where(eq(reports.linkId, link.id));
  await audit(c.env.db, admin.id, 'link.block', { type: 'link', id: link.id }, { slug: link.slug, blocked: link.blocked, reason: link.blockedReason }, { slug: link.slug, blocked: true, reason });
  return c.json({ ok: true });
});

r.post('/admin/links/:slug/unblock', async (c) => {
  const admin = sessionAdmin(c);
  const link = await findBySlug(c.env, c.req.param('slug'));
  if (!link) throw new ApiError(404, 'not_found');
  await c.env.db.update(links).set({ blocked: false, blockedReason: null, updatedAt: nowSec() }).where(eq(links.id, link.id));
  await audit(c.env.db, admin.id, 'link.unblock', { type: 'link', id: link.id }, { slug: link.slug, blocked: link.blocked, reason: link.blockedReason }, { slug: link.slug, blocked: false });
  return c.json({ ok: true });
});

// ── Журнал действий админа ────────────────────────────────────
r.get('/admin/audit', async (c) => {
  const before = Number(c.req.query('before')) || 0;
  const limit = Math.min(100, Math.max(10, Number(c.req.query('limit')) || 50));
  const adm = alias(users, 'adm');
  const tgt = alias(users, 'tgt');
  const rows = await c.env.db.select({
    a: adminAudit, adminName: adm.name, adminPhone: adm.phone, targetName: tgt.name, targetPhone: tgt.phone, targetEmail: tgt.email,
  }).from(adminAudit).leftJoin(adm, eq(adm.id, adminAudit.adminId))
    .leftJoin(tgt, and(eq(adminAudit.targetType, 'user'), eq(tgt.id, adminAudit.targetId)))
    .where(before > 0 ? lt(adminAudit.id, before) : undefined).orderBy(desc(adminAudit.id)).limit(limit);
  return c.json({
    items: rows.map((x) => ({
      id: x.a.id, ts: x.a.ts, action: x.a.action, targetType: x.a.targetType, targetId: x.a.targetId,
      admin: x.adminName || (x.adminPhone ? '+' + x.adminPhone : x.a.adminId),
      target: x.a.targetType === 'user' ? (x.targetName || (x.targetPhone ? '+' + x.targetPhone : x.targetEmail) || x.a.targetId) : null,
      before: x.a.before ? JSON.parse(x.a.before) : null, after: x.a.after ? JSON.parse(x.a.after) : null,
    })),
    next: rows.length === limit ? rows[rows.length - 1].a.id : null,
  });
});

// неизвестный путь под /admin — 404 (после проверки доступа)
r.all('/admin/*', () => { throw new ApiError(404, 'not_found'); });

export default r;

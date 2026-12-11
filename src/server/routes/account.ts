import { Hono } from 'hono';
import { and, count, eq, gte, ne, sql } from 'drizzle-orm';
import { links, sessions, users, invoices, subscriptions, clicks, bioPages, authIdentities, emailTokens, userEvents, userSegments, adminTotp, adminBackupCodes, userTotp, userBackupCodes } from '../db/schema';
import { ApiError, readJson, requireUser, str, type AppEnv, type User } from '../http';
import { hashPassword, newId, verifyPassword } from '../lib/crypto';
import { createSession, destroySession } from '../lib/session';
import { CONSENT_VERSION } from '../lib/identity';
import { avatarPath } from '../lib/avatar';
import { hasMfa, startMfa } from '../lib/mfa';
import { rateLimit } from '../lib/ratelimit';
import { monthStart, nowSec } from '../lib/time';
import { PLANS, isPlanId, limitsForJson, type PlanId } from '../../shared/plans';
import type { DB } from '../deps';

export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  const full = d.length === 9 ? '998' + d : d;
  return /^998\d{9}$/.test(full) ? full : null;
}

export function effectivePlan(u: User): PlanId {
  if (!isPlanId(u.plan)) throw new Error(`user ${u.id} has unknown plan ${u.plan}`);
  if (u.plan !== 'free' && u.planUntil !== null && u.planUntil < nowSec()) return 'free';
  return u.plan;
}

export async function usage(db: DB, userId: string) {
  const ms = monthStart(nowSec());
  const r = await db
    .select({
      total: count(),
      month: sql<number>`coalesce(sum(case when ${links.createdAt} >= ${ms} then 1 else 0 end), 0)`,
      customMonth: sql<number>`coalesce(sum(case when ${links.createdAt} >= ${ms} and ${links.customSlug} = 1 then 1 else 0 end), 0)`,
      qrMonth: sql<number>`coalesce(sum(case when ${links.qrAt} >= ${ms} then 1 else 0 end), 0)`,
      qrTotal: sql<number>`coalesce(sum(case when ${links.qr} is not null then 1 else 0 end), 0)`,
    })
    .from(links)
    .where(eq(links.userId, userId))
    .get();
  if (!r) throw new Error('usage query returned nothing');
  return { linksTotal: r.total, linksMonth: Number(r.month), customSlugsMonth: Number(r.customMonth), qrMonth: Number(r.qrMonth), qrTotal: Number(r.qrTotal) };
}

export async function meJson(db: DB, u: User) {
  const plan = effectivePlan(u);
  return {
    user: { id: u.id, phone: u.phone, email: u.email, name: u.name, company: u.company, lang: u.lang, isAdmin: u.isAdmin, createdAt: u.createdAt, plan, planUntil: u.planUntil, hasPassword: u.passwordHash !== null, avatar: avatarPath(u) },
    limits: limitsForJson(PLANS[plan].limits),
    usage: await usage(db, u.id),
  };
}

const account = new Hono<AppEnv>();

account.post('/auth/register', async (c) => {
  const b = await readJson(c);
  await rateLimit(c.env, 'register', c.env.clientIp(c.req.raw), 5, 3600);
  const phone = normalizePhone(str(b.phone, 32));
  const password = typeof b.password === 'string' ? b.password : '';
  const name = str(b.name, 80);
  if (!phone) throw new ApiError(422, 'phone_invalid');
  if (password.length < 8 || password.length > 128) throw new ApiError(422, 'password_short');
  if (b.consent !== true) throw new ApiError(422, 'consent_required');
  const exists = await c.env.db.select({ id: users.id }).from(users).where(eq(users.phone, phone)).get();
  const linked = await c.env.db.select({ id: authIdentities.id }).from(authIdentities).where(and(eq(authIdentities.provider, 'phone'), eq(authIdentities.subject, phone))).get();
  if (exists || linked) throw new ApiError(409, 'phone_taken');
  const now = nowSec();
  const id = newId();
  await c.env.db.insert(users).values({
    id, phone, name, passwordHash: await hashPassword(password), lang: b.lang === 'uz' ? 'uz' : 'ru',
    consentVersion: CONSENT_VERSION, consentAt: now, createdAt: now,
  });
  await c.env.db.insert(authIdentities).values({ id: newId(), userId: id, provider: 'phone', subject: phone, label: phone, createdAt: now });
  await createSession(c, id, { type: 'register', provider: 'phone' });
  const u = await c.env.db.select().from(users).where(eq(users.id, id)).get();
  if (!u) throw new Error('user vanished after insert');
  return c.json(await meJson(c.env.db, u), 201);
});

account.post('/auth/login', async (c) => {
  const b = await readJson(c);
  const phone = normalizePhone(str(b.phone, 32));
  const password = typeof b.password === 'string' ? b.password : '';
  if (!phone) throw new ApiError(422, 'phone_invalid');
  await rateLimit(c.env, 'login-ip', c.env.clientIp(c.req.raw), 20, 900);
  await rateLimit(c.env, 'login-phone', phone, 10, 900);
  // вход по телефону — только если способ phone привязан (его можно отвязать в настройках)
  const row = await c.env.db.select({ user: users }).from(authIdentities)
    .innerJoin(users, eq(users.id, authIdentities.userId))
    .where(and(eq(authIdentities.provider, 'phone'), eq(authIdentities.subject, phone))).get();
  const u = row?.user;
  if (!u || u.passwordHash === null || !(await verifyPassword(password, u.passwordHash))) throw new ApiError(401, 'bad_credentials');
  if (await hasMfa(c.env.db, u.id)) {
    await startMfa(c, { uid: u.id, provider: 'phone', next: '/app', created: false });
    return c.json({ mfa: true, next: '/app' });
  }
  await createSession(c, u.id, { type: 'login', provider: 'phone' });
  return c.json(await meJson(c.env.db, u));
});

account.post('/auth/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

account.get('/me', async (c) => {
  const u = requireUser(c);
  return c.json(await meJson(c.env.db, u));
});

account.patch('/me', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  const patch: Partial<typeof users.$inferInsert> = {};
  if ('name' in b) patch.name = str(b.name, 80);
  if ('company' in b) patch.company = str(b.company, 120);
  if ('lang' in b) patch.lang = b.lang === 'uz' ? 'uz' : 'ru';
  if ('email' in b) {
    const email = str(b.email, 200).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(422, 'email_invalid');
    if (email) {
      const other = await c.env.db.select({ id: users.id }).from(users).where(and(eq(users.email, email), ne(users.id, u.id))).get();
      if (other) throw new ApiError(409, 'email_taken');
    }
    patch.email = email || null;
  }
  if (Object.keys(patch).length) await c.env.db.update(users).set(patch).where(eq(users.id, u.id));
  const fresh = await c.env.db.select().from(users).where(eq(users.id, u.id)).get();
  if (!fresh) throw new Error('user vanished');
  return c.json(await meJson(c.env.db, fresh));
});

account.post('/me/password', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  await rateLimit(c.env, 'password', u.id, 10, 900);
  const current = typeof b.current === 'string' ? b.current : '';
  const next = typeof b.next === 'string' ? b.next : '';
  if (u.passwordHash === null) throw new ApiError(409, 'no_password');
  if (!(await verifyPassword(current, u.passwordHash))) throw new ApiError(403, 'bad_password');
  if (next.length < 8 || next.length > 128) throw new ApiError(422, 'password_short');
  await c.env.db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, u.id));
  // выходим со всех других устройств
  const sid = c.get('sessionId');
  if (sid) await c.env.db.delete(sessions).where(and(eq(sessions.userId, u.id), ne(sessions.id, sid)));
  return c.json({ ok: true });
});

account.get('/me/sessions', async (c) => {
  const u = requireUser(c);
  const sid = c.get('sessionId');
  const rows = await c.env.db.select().from(sessions).where(and(eq(sessions.userId, u.id), gte(sessions.expiresAt, nowSec())));
  return c.json({ items: rows.map((s) => ({ id: s.id.slice(0, 12), current: s.id === sid, device: s.device, createdAt: s.createdAt })) });
});

account.post('/me/sessions/revoke-others', async (c) => {
  const u = requireUser(c);
  const sid = c.get('sessionId');
  if (!sid) throw new ApiError(401, 'unauthorized');
  await c.env.db.delete(sessions).where(and(eq(sessions.userId, u.id), ne(sessions.id, sid)));
  return c.json({ ok: true });
});

/**
 * Удаление аккаунта. Пароль — если он задан. Ссылки, клики, bio-страницы, сессии и способы входа стираются сразу.
 * Счета и подписки — бухгалтерские документы, их хранят 5 лет (ЗРУ-404 ст. 29): если они есть, строка users
 * остаётся псевдонимизированной (без телефона, почты, имени, пароля и способов входа — войти в неё нельзя), иначе удаляется.
 */
account.delete('/me', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  await rateLimit(c.env, 'delete-account', u.id, 5, 900);
  const password = typeof b.password === 'string' ? b.password : '';
  if (u.passwordHash !== null && !(await verifyPassword(password, u.passwordHash))) throw new ApiError(403, 'bad_password');
  const db = c.env.db;
  await db.delete(clicks).where(eq(clicks.userId, u.id));
  await db.delete(links).where(eq(links.userId, u.id));
  await db.delete(bioPages).where(eq(bioPages.userId, u.id));
  await db.delete(sessions).where(eq(sessions.userId, u.id));
  await db.delete(authIdentities).where(eq(authIdentities.userId, u.id));
  await db.delete(emailTokens).where(eq(emailTokens.userId, u.id));
  // журнал действий пользователя стирается целиком: с жалобами он не связан (жалобы ссылаются на ссылки, не на события);
  // явно, а не каскадом — при сохранении счетов строка users остаётся (псевдонимизированной)
  await db.delete(userEvents).where(eq(userEvents.userId, u.id));
  await db.delete(userSegments).where(eq(userSegments.userId, u.id));
  await db.delete(adminBackupCodes).where(eq(adminBackupCodes.userId, u.id));
  await db.delete(adminTotp).where(eq(adminTotp.userId, u.id));
  await db.delete(userBackupCodes).where(eq(userBackupCodes.userId, u.id));
  await db.delete(userTotp).where(eq(userTotp.userId, u.id));
  const hasInvoices = await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.userId, u.id)).limit(1).get();
  const hasSubs = await db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.userId, u.id)).limit(1).get();
  if (hasInvoices || hasSubs) {
    await db.update(subscriptions).set({ status: 'cancelled' }).where(and(eq(subscriptions.userId, u.id), eq(subscriptions.status, 'active')));
    await db.update(users).set({ phone: null, email: null, name: '', company: '', passwordHash: null, avatarUrl: null, isAdmin: false, plan: 'free', planUntil: null }).where(eq(users.id, u.id));
  } else {
    await db.delete(users).where(eq(users.id, u.id));
  }
  await destroySession(c);
  return c.json({ ok: true });
});


export default account;

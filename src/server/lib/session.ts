import { and, eq, gt } from 'drizzle-orm';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { MiddlewareHandler } from 'hono';
import { sessions, users } from '../db/schema';
import { randomToken, sha256 } from './crypto';
import { nowSec } from './time';
import { parseUa } from './ua';
import { logEvent } from './events';
import { ApiError, type AppEnv, type C } from '../http';

export const SESSION_COOKIE = 'qr2_sid';
const TTL = 30 * 86400;
/** Сессия админки: истекает после суток без активности, своя host-only cookie (на https — с префиксом __Host-). */
export const ADMIN_TTL = 24 * 3600;
/** Как часто продлевать сессию админки (и подтверждение 2FA) при активности. */
const ADMIN_TOUCH_EVERY = 300;
const LAST_SEEN_EVERY = 3600;

type Kind = 'site' | 'admin';
const kindOf = (c: C): Kind => (c.get('admin') ? 'admin' : 'site');
export const cookieName = (c: C): string => (kindOf(c) === 'admin' ? (c.env.secureCookies ? '__Host-qr2_admin' : 'qr2_admin') : SESSION_COOKIE);
const ttlOf = (k: Kind) => (k === 'admin' ? ADMIN_TTL : TTL);

/**
 * Новая сессия для хоста запроса (кабинет или админка). Заблокированный пользователь не входит (403 user_blocked).
 * ev — событие для журнала пользователя (вход / регистрация и способ).
 */
export async function createSession(c: C, userId: string, ev?: { type: 'login' | 'register'; provider: string }): Promise<void> {
  const u = await c.env.db.select({ blockedAt: users.blockedAt }).from(users).where(eq(users.id, userId)).get();
  if (!u) throw new Error('createSession: user missing');
  if (u.blockedAt !== null) throw new ApiError(403, 'user_blocked');
  const kind = kindOf(c);
  const token = randomToken(32);
  const now = nowSec();
  const ua = parseUa(c.req.header('user-agent') || '');
  await c.env.db.insert(sessions).values({ id: await sha256(token), userId, createdAt: now, expiresAt: now + ttlOf(kind), device: `${ua.os}/${ua.browser}`, kind });
  setCookie(c, cookieName(c), token, { httpOnly: true, secure: c.env.secureCookies, sameSite: kind === 'admin' ? 'Strict' : 'Lax', path: '/', maxAge: ttlOf(kind) });
  if (ev) logEvent(c.env, userId, ev.type, { provider: ev.provider });
  if (kind === 'site') c.env.defer(c.env.db.update(users).set({ lastSeenAt: now }).where(eq(users.id, userId)).then(() => undefined, (e) => console.error('lastSeen', e)));
}

export async function destroySession(c: C): Promise<void> {
  const sid = c.get('sessionId');
  if (sid) await c.env.db.delete(sessions).where(eq(sessions.id, sid));
  deleteCookie(c, cookieName(c), { path: '/', secure: c.env.secureCookies });
}

export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null);
  c.set('sessionId', null);
  c.set('mfaAt', null);
  const kind = kindOf(c);
  const token = getCookie(c, cookieName(c));
  if (token && token.length >= 32 && token.length <= 64) {
    const id = await sha256(token);
    const now = nowSec();
    // сессия подходит только своему хосту: cookie кабинета не открывает админку и наоборот
    const row = await c.env.db
      .select({ user: users, expiresAt: sessions.expiresAt, mfaAt: sessions.mfaAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, id), eq(sessions.kind, kind), gt(sessions.expiresAt, now)))
      .get();
    if (row && row.user.blockedAt === null) {
      c.set('user', row.user);
      c.set('sessionId', id);
      c.set('mfaAt', row.mfaAt);
      // админка: сутки без активности — выход; пока админ активен, продлеваются и сессия, и подтверждение 2FA
      if (kind === 'admin' && now - (row.expiresAt - ADMIN_TTL) >= ADMIN_TOUCH_EVERY) {
        const mfaLive = row.mfaAt !== null && now - row.mfaAt < ADMIN_TTL;
        await c.env.db.update(sessions).set(mfaLive ? { expiresAt: now + ADMIN_TTL, mfaAt: now } : { expiresAt: now + ADMIN_TTL }).where(eq(sessions.id, id));
        if (mfaLive) c.set('mfaAt', now);
        setCookie(c, cookieName(c), token, { httpOnly: true, secure: c.env.secureCookies, sameSite: 'Strict', path: '/', maxAge: ADMIN_TTL });
      }
      // скользящее продление кабинета
      if (kind === 'site' && row.expiresAt - now < TTL / 2) {
        await c.env.db.update(sessions).set({ expiresAt: now + TTL }).where(eq(sessions.id, id));
        setCookie(c, SESSION_COOKIE, token, { httpOnly: true, secure: c.env.secureCookies, sameSite: 'Lax', path: '/', maxAge: TTL });
      }
      if (kind === 'site' && (row.user.lastSeenAt ?? 0) < now - LAST_SEEN_EVERY) {
        c.env.defer(c.env.db.update(users).set({ lastSeenAt: now }).where(eq(users.id, row.user.id)).then(() => undefined, (e) => console.error('lastSeen', e)));
      }
    }
  }
  await next();
};

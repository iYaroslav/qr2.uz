import { and, eq, gt } from 'drizzle-orm';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { MiddlewareHandler } from 'hono';
import { sessions, users } from '../db/schema';
import { randomToken, sha256 } from './crypto';
import { nowSec } from './time';
import { parseUa } from './ua';
import type { AppEnv, C } from '../http';

export const SESSION_COOKIE = 'qr2_sid';
const TTL = 30 * 86400;

export async function createSession(c: C, userId: string): Promise<void> {
  const token = randomToken(32);
  const now = nowSec();
  const ua = parseUa(c.req.header('user-agent') || '');
  await c.env.db.insert(sessions).values({ id: await sha256(token), userId, createdAt: now, expiresAt: now + TTL, device: `${ua.os}/${ua.browser}` });
  setCookie(c, SESSION_COOKIE, token, { httpOnly: true, secure: c.env.secureCookies, sameSite: 'Lax', path: '/', maxAge: TTL });
}

export async function destroySession(c: C): Promise<void> {
  const sid = c.get('sessionId');
  if (sid) await c.env.db.delete(sessions).where(eq(sessions.id, sid));
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: c.env.secureCookies });
}

export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null);
  c.set('sessionId', null);
  const token = getCookie(c, SESSION_COOKIE);
  if (token && token.length >= 32 && token.length <= 64) {
    const id = await sha256(token);
    const now = nowSec();
    const row = await c.env.db
      .select({ user: users, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now)))
      .get();
    if (row) {
      c.set('user', row.user);
      c.set('sessionId', id);
      // скользящее продление: если осталось меньше половины срока
      if (row.expiresAt - now < TTL / 2) {
        await c.env.db.update(sessions).set({ expiresAt: now + TTL }).where(eq(sessions.id, id));
        setCookie(c, SESSION_COOKIE, token, { httpOnly: true, secure: c.env.secureCookies, sameSite: 'Lax', path: '/', maxAge: TTL });
      }
    }
  }
  await next();
};

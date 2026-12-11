import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { harness } from './harness';
import { adminAudit, adminTotp, authIdentities, sessions, users } from '../src/server/db/schema';
import { TELEGRAM_JWKS_URL, TELEGRAM_TOKEN_URL } from '../src/server/lib/telegram';
import { b64url } from '../src/server/lib/crypto';

const TG_ID = '9025793269';
const now = () => Math.floor(Date.now() / 1000);
const keyPair = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
const pubJwk = { ...(await crypto.subtle.exportKey('jwk', keyPair.publicKey)), kid: 'test-kid', alg: 'RS256', use: 'sig' };
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
async function idToken(claims: Record<string, unknown>) {
  const h = enc({ alg: 'RS256', kid: 'test-kid', typ: 'JWT' });
  const b = enc(claims);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(`${h}.${b}`)));
  return `${h}.${b}.${b64url(sig)}`;
}

function setup() {
  const h = harness();
  h.deps.authProviders.telegram = { clientId: TG_ID, clientSecret: 'tg-secret' };
  let tgId = 777;
  let nonce = '';
  h.setFetch(async (url, init) => {
    if (url === TELEGRAM_JWKS_URL) return Response.json({ keys: [pubJwk] });
    if (url === TELEGRAM_TOKEN_URL) {
      expect(new URLSearchParams(String(init?.body)).get('redirect_uri')).toBe('https://root.qr2.uz/api/admin/auth/telegram/callback');
      return Response.json({ id_token: await idToken({ iss: 'https://oauth.telegram.org', aud: TG_ID, sub: 'opaque', id: tgId, name: 'Азиз', nonce, exp: now() + 600, iat: now() }) });
    }
    throw new Error('unexpected fetch ' + url);
  });
  /** start → Telegram → callback; возвращает редирект callback. */
  async function login(id = 777, state?: string) {
    tgId = id;
    const start = await h.adminReq('GET', '/api/admin/auth/telegram/start');
    expect(start.status).toBe(302);
    const loc = new URL(start.headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://oauth.telegram.org/auth');
    expect(loc.searchParams.get('redirect_uri')).toBe('https://root.qr2.uz/api/admin/auth/telegram/callback');
    nonce = loc.searchParams.get('nonce')!;
    const cb = await h.adminReq('GET', `/api/admin/auth/telegram/callback?code=abc&state=${state ?? loc.searchParams.get('state')}`);
    expect(cb.status).toBe(302);
    return { to: cb.headers.get('location')!, start };
  }
  /** Пользователь с привязанным Telegram. */
  async function tgUser(o: { admin: boolean; blocked?: boolean; tg?: number }) {
    const me = await h.register();
    await h.deps.db.update(users).set({ isAdmin: o.admin, blockedAt: o.blocked ? now() : null }).where(eq(users.id, me.user.id));
    await h.deps.db.insert(authIdentities).values({ id: 'tg-' + me.user.id, userId: me.user.id, provider: 'telegram', subject: String(o.tg ?? 777), label: '@x', createdAt: now() });
    return me.user.id as string;
  }
  return { h, login, tgUser };
}

describe('админка: вход через Telegram', () => {
  it('кнопка видна только при настроенном Telegram; state-cookie — только на root, Lax, Secure', async () => {
    const { h } = setup();
    expect((await h.admin('GET', '/api/admin/auth/config')).body).toEqual({ telegram: true });
    const off = harness();
    expect((await off.admin('GET', '/api/admin/auth/config')).body).toEqual({ telegram: false });
    expect((await off.adminReq('GET', '/api/admin/auth/telegram/start')).headers.get('location')).toBe('/?tg_error=provider_disabled');
    const start = await h.adminReq('GET', '/api/admin/auth/telegram/start');
    const cookie = start.headers.getSetCookie().find((s) => s.startsWith('qr2_admin_oauth='))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api\/admin\/auth/i);
    expect(cookie).not.toMatch(/Domain=/i);
    // на сайте этих маршрутов нет
    expect((await h.json('GET', '/api/admin/auth/telegram/start')).status).toBe(404);
  });

  it('не-админ, заблокированный и чужой Telegram — одинаковый отказ, сессии и новых пользователей нет', async () => {
    const { h, login, tgUser } = setup();
    await tgUser({ admin: false });
    const before = (await h.deps.db.select().from(users)).length;
    expect((await login(777)).to).toBe('/?tg_error=bad_credentials');
    expect((await login(555)).to).toBe('/?tg_error=bad_credentials'); // нет такого аккаунта
    expect((await h.deps.db.select().from(users)).length).toBe(before);
    expect(await h.deps.db.select().from(sessions).where(eq(sessions.kind, 'admin'))).toHaveLength(0);
    expect((await h.admin('GET', '/api/admin/session')).status).toBe(401);

    const h2 = setup();
    await h2.tgUser({ admin: true, blocked: true });
    expect((await h2.login(777)).to).toBe('/?tg_error=bad_credentials');
    expect((await h2.h.admin('GET', '/api/admin/session')).status).toBe(401);
  });

  it('админ получает сессию, но только шаг 2FA: setup без 2FA, данные закрыты', async () => {
    const { h, login, tgUser } = setup();
    const id = await tgUser({ admin: true });
    expect((await login(777)).to).toBe('/');
    const s = await h.admin('GET', '/api/admin/session');
    expect(s.status).toBe(200);
    expect(s.body.state).toBe('setup');
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(403);
    const log = await h.deps.db.select().from(adminAudit).where(eq(adminAudit.adminId, id));
    expect(log.map((r) => r.action)).toEqual(['admin.login']);
  });

  it('при включённой 2FA после Telegram требуется код (verify)', async () => {
    const { h, login, tgUser } = setup();
    const id = await tgUser({ admin: true });
    await h.deps.db.insert(adminTotp).values({ userId: id, secretEnc: 'x', confirmedAt: now(), createdAt: now() });
    await login(777);
    const s = await h.admin('GET', '/api/admin/session');
    expect(s.body.state).toBe('verify');
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(403);
  });

  it('неверный или отсутствующий state отклоняется', async () => {
    const { h, login, tgUser } = setup();
    await tgUser({ admin: true });
    expect((await login(777, 'forged')).to).toBe('/?tg_error=state_invalid');
    const noCookie = await h.adminReq('GET', '/api/admin/auth/telegram/callback?code=abc&state=x', undefined, { cookie: '' });
    expect(noCookie.headers.get('location')).toBe('/?tg_error=state_invalid');
    expect((await h.admin('GET', '/api/admin/session')).status).toBe(401);
  });

  it('лимит попыток по IP общий с входом по паролю', async () => {
    const { h } = setup();
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) seen.push((await h.adminReq('GET', '/api/admin/auth/telegram/start')).headers.get('location')!);
    expect(seen.at(-1)).toBe('/?tg_error=rate_limited');
    expect((await h.admin('POST', '/api/admin/auth/login', { phone: '+998901234567', password: 'x' })).status).toBe(429);
  });
});

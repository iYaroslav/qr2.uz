import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { harness } from './harness';
import { authIdentities, emailTokens, users } from '../src/server/db/schema';
import { TELEGRAM_JWKS_URL, TELEGRAM_TOKEN_URL, verifyTelegramIdToken } from '../src/server/lib/telegram';
import { GOOGLE_JWKS_URL, GOOGLE_TOKEN_URL, verifyGoogleIdToken } from '../src/server/lib/google';
import { b64url } from '../src/server/lib/crypto';
import { safeNext } from '../src/server/lib/signed';

const TG_ID = '9025793269';
const CLIENT_ID = 'client-1.apps.googleusercontent.com';
const now = () => Math.floor(Date.now() / 1000);

// ── помощники Google: свой RSA-ключ вместо JWKS Google ─────────
const keyPair = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
const pubJwk = { ...(await crypto.subtle.exportKey('jwk', keyPair.publicKey)), kid: 'test-kid', alg: 'RS256', use: 'sig' };
const otherPair = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;

const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
async function idToken(claims: Record<string, unknown>, key: CryptoKey = keyPair.privateKey, kid = 'test-kid') {
  const h = enc({ alg: 'RS256', kid, typ: 'JWT' });
  const b = enc(claims);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${h}.${b}`)));
  return `${h}.${b}.${b64url(sig)}`;
}
const goodClaims = (o: Record<string, unknown> = {}) => ({ iss: 'https://accounts.google.com', aud: CLIENT_ID, sub: 'g-111', email: 'Dilnoza@Example.uz', email_verified: true, name: 'Дилноза', nonce: 'n1', exp: now() + 600, iat: now(), ...o });
const jwksFetch = (async (url: string) => {
  if (url === GOOGLE_JWKS_URL || url === TELEGRAM_JWKS_URL) return Response.json({ keys: [pubJwk] });
  throw new Error('unexpected ' + url);
}) as unknown as typeof fetch;

function googleHarness() {
  const h = harness();
  h.deps.authProviders.google = { clientId: CLIENT_ID, clientSecret: 'secret' };
  let claims: Record<string, unknown> = {};
  h.setFetch(async (url, init) => {
    if (url === GOOGLE_JWKS_URL) return Response.json({ keys: [pubJwk] });
    if (url === GOOGLE_TOKEN_URL) {
      const form = new URLSearchParams(String(init?.body));
      expect(form.get('code_verifier')).toMatch(/^[\w-]{43}$/);
      expect(form.get('redirect_uri')).toBe('https://qr2.uz/api/auth/google/callback');
      return Response.json({ id_token: await idToken(claims) });
    }
    throw new Error('unexpected fetch ' + url);
  });
  /** Полный круг: start → (Google) → callback. Возвращает адрес, куда отправили браузер. */
  async function googleLogin(c: Record<string, unknown> = {}, query = '') {
    const start = await h.req('GET', '/api/auth/google/start' + query);
    expect(start.status).toBe(302);
    const loc = new URL(start.headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
    claims = goodClaims({ nonce: loc.searchParams.get('nonce'), ...c });
    const cb = await h.req('GET', `/api/auth/google/callback?code=abc&state=${loc.searchParams.get('state')}`);
    expect(cb.status).toBe(302);
    return cb.headers.get('location')!;
  }
  return { h, googleLogin };
}

const tgClaims = (o: Record<string, unknown> = {}) => ({ iss: 'https://oauth.telegram.org', aud: TG_ID, sub: 'opaque-1', id: 777, name: 'Азиз Каримов', preferred_username: 'aziz_uz', nonce: 'n1', exp: now() + 600, iat: now(), ...o });

function telegramHarness() {
  const h = harness();
  h.deps.authProviders.telegram = { clientId: TG_ID, clientSecret: 'tg-secret' };
  let claims: Record<string, unknown> = {};
  h.setFetch(async (url, init) => {
    if (url === TELEGRAM_JWKS_URL) return Response.json({ keys: [pubJwk] });
    if (url === TELEGRAM_TOKEN_URL) {
      const form = new URLSearchParams(String(init?.body));
      expect(form.get('code_verifier')).toMatch(/^[\w-]{43}$/);
      expect(form.get('redirect_uri')).toBe('https://qr2.uz/api/auth/telegram/callback');
      expect((init?.headers as Record<string, string>).authorization).toBe(`Basic ${btoa(`${TG_ID}:tg-secret`)}`);
      return Response.json({ id_token: await idToken(claims) });
    }
    throw new Error('unexpected fetch ' + url);
  });
  /** start → (Telegram) → callback; возвращает адрес редиректа. */
  async function tgLogin(c: Record<string, unknown> = {}, query = '') {
    const start = await h.req('GET', '/api/auth/telegram/start' + query);
    expect(start.status).toBe(302);
    const loc = new URL(start.headers.get('location')!);
    claims = tgClaims({ nonce: loc.searchParams.get('nonce'), ...c });
    const cb = await h.req('GET', `/api/auth/telegram/callback?code=abc&state=${loc.searchParams.get('state')}`);
    expect(cb.status).toBe(302);
    return cb.headers.get('location')!;
  }
  return { h, tgLogin };
}

/** Ссылка из последнего письма → токен. */
function lastToken(h: ReturnType<typeof harness>): string {
  const m = h.mails.at(-1);
  if (!m) throw new Error('no mail');
  const t = /\/auth\/email\?token=([\w-]+)/.exec(m.text)?.[1];
  if (!t) throw new Error('no link in mail');
  return t;
}

describe('Telegram: OpenID Connect', () => {
  it('id_token: подпись по JWKS, iss, aud, exp, nonce, числовой id', async () => {
    const p = { clientId: TG_ID, nonce: 'n1', now: now() };
    const ok = await verifyTelegramIdToken(jwksFetch, await idToken(tgClaims()), p);
    expect(ok).toEqual({ id: '777', name: 'Азиз Каримов', username: 'aziz_uz', picture: null });
    // nonce, которого Telegram не вернул, не ошибка; а чужой — ошибка
    expect((await verifyTelegramIdToken(jwksFetch, await idToken(tgClaims({ nonce: undefined })), p)).id).toBe('777');
    // id нет — берём числовой sub
    expect((await verifyTelegramIdToken(jwksFetch, await idToken(tgClaims({ id: undefined, sub: '555' })), p)).id).toBe('555');
    const fails: [string, Record<string, unknown>, CryptoKey?, string?][] = [
      ['aud', tgClaims({ aud: '1' })],
      ['iss', tgClaims({ iss: 'https://evil.example' })],
      ['exp', tgClaims({ exp: now() - 3600 })],
      ['nonce', tgClaims({ nonce: 'other' })],
      ['sub', tgClaims({ id: 'abc', sub: 'abc' })],
      ['signature', tgClaims(), otherPair.privateKey],
      ['unknown kid', tgClaims(), keyPair.privateKey, 'nope'],
    ];
    for (const [why, claims, key, kid] of fails) await expect(verifyTelegramIdToken(jwksFetch, await idToken(claims, key, kid), p), why).rejects.toThrow(why);
  });

  it('вход: state из чужого браузера отклоняется; новый аккаунт — после согласия; повторный вход — тот же аккаунт', async () => {
    const { h, tgLogin } = telegramHarness();
    const start = await h.req('GET', '/api/auth/telegram/start?next=/app/links');
    expect(start.status).toBe(302);
    const loc = new URL(start.headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://oauth.telegram.org/auth');
    expect(loc.searchParams.get('client_id')).toBe(TG_ID);
    expect(loc.searchParams.get('redirect_uri')).toBe('https://qr2.uz/api/auth/telegram/callback');
    expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
    const state = loc.searchParams.get('state');
    // без cookie и с чужим state
    const noCookie = await h.req('GET', `/api/auth/telegram/callback?code=abc&state=${state}`, undefined, { cookie: '' });
    expect(noCookie.headers.get('location')).toMatch(/^\/auth\/telegram\?error=state_invalid/);
    await h.req('GET', '/api/auth/telegram/start');
    const wrong = await h.req('GET', '/api/auth/telegram/callback?code=abc&state=forged');
    expect(wrong.headers.get('location')).toMatch(/^\/auth\/telegram\?error=state_invalid/);
    // id_token с чужим nonce — отказ
    expect(await tgLogin({ nonce: 'evil' })).toMatch(/^\/auth\/telegram\?error=telegram_invalid/);
    expect((await h.json('GET', '/api/me')).status).toBe(401);

    expect(await tgLogin({}, '?next=/app/links')).toBe('/auth/telegram?result=pending&next=%2Fapp%2Flinks');
    expect((await h.json('GET', '/api/me')).status).toBe(401);
    expect((await h.json('GET', '/api/auth/pending')).body).toMatchObject({ provider: 'telegram', label: '@aziz_uz' });
    expect((await h.json('POST', '/api/auth/complete', {})).body.error).toBe('consent_required');
    const done = await h.json('POST', '/api/auth/complete', { consent: true, lang: 'uz' });
    expect(done.body).toEqual({ result: 'new', next: '/app/links' });
    const me = await h.json('GET', '/api/me');
    expect(me.body.user).toMatchObject({ name: 'Азиз Каримов', phone: null, lang: 'uz', hasPassword: false });

    h.logout();
    expect(await tgLogin({}, '?next=/app/links')).toBe('/app/links');
    expect((await h.json('GET', '/api/me')).body.user.id).toBe(me.body.user.id);
    expect(await h.deps.db.select().from(users).all()).toHaveLength(1);
  });
});

describe('Google: id_token', () => {
  it('проверяет подпись по JWKS, iss, aud, exp и nonce', async () => {
    const p = { clientId: CLIENT_ID, nonce: 'n1', now: now() };
    const ok = await verifyGoogleIdToken(jwksFetch, await idToken(goodClaims()), p);
    expect(ok).toEqual({ sub: 'g-111', email: 'dilnoza@example.uz', emailVerified: true, name: 'Дилноза', picture: null });
    const unverified = await verifyGoogleIdToken(jwksFetch, await idToken(goodClaims({ email_verified: false })), p);
    expect(unverified.emailVerified).toBe(false);
    const fails: [string, Record<string, unknown>, CryptoKey?, string?][] = [
      ['aud', goodClaims({ aud: 'other' })],
      ['iss', goodClaims({ iss: 'https://evil.example' })],
      ['exp', goodClaims({ exp: now() - 3600 })],
      ['nonce', goodClaims({ nonce: 'other' })],
      ['signature', goodClaims(), otherPair.privateKey],
      ['unknown kid', goodClaims(), keyPair.privateKey, 'nope'],
    ];
    for (const [why, claims, key, kid] of fails) await expect(verifyGoogleIdToken(jwksFetch, await idToken(claims, key, kid), p), why).rejects.toThrow(why);
  });

  it('вход с согласием создаёт аккаунт, state из чужого браузера отклоняется', async () => {
    const { h, googleLogin } = googleHarness();
    const to = await googleLogin({}, '?consent=1&next=/app/qr');
    expect(to).toBe('/auth/google?result=new&next=%2Fapp%2Fqr');
    const me = await h.json('GET', '/api/me');
    expect(me.body.user).toMatchObject({ email: 'dilnoza@example.uz', name: 'Дилноза', hasPassword: false });

    // callback без cookie этого браузера (CSRF) — отказ
    h.logout();
    const start = await h.req('GET', '/api/auth/google/start');
    const state = new URL(start.headers.get('location')!).searchParams.get('state');
    const cb = await h.req('GET', `/api/auth/google/callback?code=abc&state=${state}`, undefined, { cookie: '' });
    expect(cb.headers.get('location')).toMatch(/^\/auth\/google\?error=state_invalid/);
    const wrong = await h.req('GET', `/api/auth/google/callback?code=abc&state=forged`);
    expect(wrong.headers.get('location')).toMatch(/error=state_invalid/);
  });

  it('next на чужой сайт не принимается', async () => {
    expect(safeNext('//evil.example')).toBe('/app');
    expect(safeNext('/\\evil.example')).toBe('/app');
    expect(safeNext('/\t/evil.example')).toBe('/app');
    expect(safeNext('https://evil.example')).toBe('/app');
    expect(safeNext('/app/links?x=1')).toBe('/app/links?x=1');
    const { googleLogin } = googleHarness();
    expect(await googleLogin({}, '?consent=1&next=//evil.example')).toBe('/auth/google?result=new&next=%2Fapp');
  });
});

describe('ссылка на почту', () => {
  it('ответ одинаковый для любого адреса, ссылка одноразовая', async () => {
    const h = harness();
    const r1 = await h.json('POST', '/api/auth/email', { email: 'Nobody@Example.uz', lang: 'uz' });
    expect(r1).toEqual({ status: 200, body: { ok: true } });
    await h.settle();
    expect(h.mails).toHaveLength(1);
    expect(h.mails[0]).toMatchObject({ to: 'nobody@example.uz', subject: 'QR2.uz’ga kirish' });
    expect(h.mails[0]!.html).toContain('https://qr2.uz/auth/email?token=');
    const token = lastToken(h);
    // в БД только хэш токена
    const rows = await h.deps.db.select().from(emailTokens).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).not.toBe(token);
    expect(rows[0]!.expiresAt - rows[0]!.createdAt).toBe(900);

    const c1 = await h.json('POST', '/api/auth/email/confirm', { token });
    expect(c1.body.result).toBe('pending'); // нет аккаунта и не было согласия
    const c2 = await h.json('POST', '/api/auth/email/confirm', { token });
    expect(c2).toEqual({ status: 410, body: { error: 'token_used' } });
    expect((await h.json('POST', '/api/auth/email/confirm', { token: 'x'.repeat(43) })).body.error).toBe('token_invalid');
    const done = await h.json('POST', '/api/auth/complete', { consent: true });
    expect(done.body.result).toBe('new');
    expect((await h.json('GET', '/api/me')).body.user.email).toBe('nobody@example.uz');
  });

  it('с согласием — сразу аккаунт; просроченная ссылка не работает', async () => {
    const h = harness();
    await h.json('POST', '/api/auth/email', { email: 'a@b.uz', consent: true, next: '/app/links' });
    expect((await h.json('POST', '/api/auth/email/confirm', { token: lastToken(h) })).body).toEqual({ result: 'new', next: '/app/links' });
    h.logout();
    await h.json('POST', '/api/auth/email', { email: 'a@b.uz' });
    const token = lastToken(h);
    await h.deps.db.update(emailTokens).set({ expiresAt: now() - 1 });
    expect((await h.json('POST', '/api/auth/email/confirm', { token })).body.error).toBe('token_expired');
    expect((await h.json('GET', '/api/me')).status).toBe(401);
  });

  it('лимиты: 5 писем в час на адрес, 20 в час с IP', async () => {
    const h = harness();
    const st: number[] = [];
    for (let i = 0; i < 6; i++) st.push((await h.json('POST', '/api/auth/email', { email: 'spam@b.uz' }, { 'x-test-ip': '198.51.100.' + i })).status);
    expect(st).toEqual([200, 200, 200, 200, 200, 429]);
    const ip: number[] = [];
    for (let i = 0; i < 21; i++) ip.push((await h.json('POST', '/api/auth/email', { email: `u${i}@b.uz` }, { 'x-test-ip': '198.51.100.99' })).status);
    expect(ip.slice(0, 20).every((s) => s === 200)).toBe(true);
    expect(ip[20]).toBe(429);
    expect((await h.json('POST', '/api/auth/email', { email: 'not-an-email' })).body.error).toBe('email_invalid');
  });

  it('без отправителя писем вход по почте выключен', async () => {
    const h = harness();
    h.deps.mail = null;
    expect((await h.json('GET', '/api/config')).body.auth).toMatchObject({ email: false, google: false, telegram: false, phonePassword: true });
    expect((await h.json('POST', '/api/auth/email', { email: 'a@b.uz' })).status).toBe(503);
  });
});

describe('связка аккаунтов', () => {
  it('Google с подтверждённым email и ссылка на тот же email — один аккаунт', async () => {
    const { h, googleLogin } = googleHarness();
    await googleLogin({}, '?consent=1');
    const id = (await h.json('GET', '/api/me')).body.user.id;
    h.logout();
    await h.json('POST', '/api/auth/email', { email: 'dilnoza@example.uz' });
    const r = await h.json('POST', '/api/auth/email/confirm', { token: lastToken(h) });
    expect(r.body.result).toBe('ok');
    expect((await h.json('GET', '/api/me')).body.user.id).toBe(id);
    const ids = await h.json('GET', '/api/me/identities');
    expect(ids.body.items.map((x: { provider: string }) => x.provider).sort()).toEqual(['email', 'google']);
  });

  it('Google без email_verified не входит в чужой аккаунт с этой почтой', async () => {
    const { h, googleLogin } = googleHarness();
    await h.json('POST', '/api/auth/email', { email: 'dilnoza@example.uz', consent: true });
    await h.json('POST', '/api/auth/email/confirm', { token: lastToken(h) });
    const id = (await h.json('GET', '/api/me')).body.user.id;
    h.logout();
    expect(await googleLogin({ email_verified: false })).toMatch(/result=pending/);
    expect((await h.json('GET', '/api/me')).status).toBe(401);
    await h.json('POST', '/api/auth/complete', { consent: true });
    expect((await h.json('GET', '/api/me')).body.user.id).not.toBe(id);
  });

  it('телефон + привязка почты и Telegram в настройках; чужой способ не привязать', async () => {
    const { h, tgLogin } = telegramHarness();
    const me = await h.register();
    const r = await h.json('POST', '/api/me/identities/email', { email: 'Owner@Biz.uz' });
    expect(r.body).toEqual({ ok: true });
    await h.settle();
    expect(h.mails.at(-1)!.subject).toBe('Привязка почты к QR2.uz');
    expect((await h.json('POST', '/api/auth/email/confirm', { token: lastToken(h) })).body).toEqual({ result: 'linked', next: '/app/settings' });
    expect((await h.json('POST', '/api/me/identities/email', { email: 'owner@biz.uz' })).body.error).toBe('already_linked');

    expect(await tgLogin({}, '?link=1')).toBe('/app/settings?linked=telegram');
    const ids = (await h.json('GET', '/api/me/identities')).body.items as { provider: string; label: string }[];
    expect(ids.map((x) => x.provider)).toEqual(['phone', 'email', 'telegram']);
    expect(ids.find((x) => x.provider === 'telegram')!.label).toBe('@aziz_uz');

    // по ссылке на эту почту входим в тот же аккаунт
    h.logout();
    await h.json('POST', '/api/auth/email', { email: 'owner@biz.uz' });
    expect((await h.json('POST', '/api/auth/email/confirm', { token: lastToken(h) })).body.result).toBe('ok');
    expect((await h.json('GET', '/api/me')).body.user.id).toBe(me.user.id);

    // другой пользователь не может привязать тот же Telegram
    h.logout();
    await h.register('+998 91 000-00-01');
    expect(await tgLogin({}, '?link=1')).toBe('/app/settings?link_error=identity_taken');
  });

  it('нельзя отвязать последний способ; отвязка телефона выключает вход по паролю', async () => {
    const h = harness();
    await h.register();
    const only = (await h.json('GET', '/api/me/identities')).body.items;
    expect(only).toHaveLength(1);
    const last = await h.json('DELETE', `/api/me/identities/${only[0].id}`);
    expect(last).toEqual({ status: 409, body: { error: 'last_identity' } });

    await h.json('POST', '/api/me/identities/email', { email: 'x@y.uz' });
    await h.json('POST', '/api/auth/email/confirm', { token: lastToken(h) });
    const items = (await h.json('GET', '/api/me/identities')).body.items as { id: string; provider: string }[];
    const phone = items.find((x) => x.provider === 'phone')!;
    const del = await h.json('DELETE', `/api/me/identities/${phone.id}`);
    expect(del.status).toBe(200);
    expect(del.body.items.map((x: { provider: string }) => x.provider)).toEqual(['email']);
    const me = (await h.json('GET', '/api/me')).body.user;
    expect(me).toMatchObject({ phone: null, hasPassword: false });
    const email = del.body.items[0].id;
    expect((await h.json('DELETE', `/api/me/identities/${email}`)).body.error).toBe('last_identity');
    expect((await h.json('DELETE', '/api/me/identities/nope')).status).toBe(404);

    h.logout();
    const login = await h.json('POST', '/api/auth/login', { phone: '+998901234567', password: 'secret-pass-1' });
    expect(login.body.error).toBe('bad_credentials');
    // номер свободен — можно зарегистрировать заново
    expect((await h.json('POST', '/api/auth/register', { phone: '+998901234567', password: 'secret-pass-2', consent: true })).status).toBe(201);
  });

  it('удаление аккаунта без пароля стирает и способы входа', async () => {
    const h = harness();
    await h.json('POST', '/api/auth/email', { email: 'a@b.uz', consent: true });
    await h.json('POST', '/api/auth/email/confirm', { token: lastToken(h) });
    expect((await h.json('DELETE', '/api/me', {})).status).toBe(200);
    expect(await h.deps.db.select().from(authIdentities).where(eq(authIdentities.subject, 'a@b.uz')).all()).toHaveLength(0);
  });
});

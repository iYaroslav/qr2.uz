import { describe, it, expect } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { harness } from './harness';
import { userBackupCodes, userEvents, userTotp } from '../src/server/db/schema';
import { TELEGRAM_JWKS_URL, TELEGRAM_TOKEN_URL } from '../src/server/lib/telegram';
import { b64url } from '../src/server/lib/crypto';
import { base32Decode, totp } from '../src/server/lib/totp';
import { nowSec } from '../src/server/lib/time';

const PHONE = '+998 90 123-45-67';
const PASS = 'secret-pass-1';
const TG_ID = '9025793269';
const now = () => Math.floor(Date.now() / 1000);

const keyPair = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
const pubJwk = { ...(await crypto.subtle.exportKey('jwk', keyPair.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
async function idToken(claims: Record<string, unknown>) {
  const h = enc({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const b = enc(claims);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(`${h}.${b}`)));
  return `${h}.${b}.${b64url(sig)}`;
}

/** Пользователь с телефоном+паролем и привязанным Telegram; 2FA включена. Секрет и резервные коды — для тестов. */
async function setup() {
  const h = harness();
  h.deps.authProviders.telegram = { clientId: TG_ID, clientSecret: 'tg-secret' };
  let claims: Record<string, unknown> = {};
  h.setFetch(async (url) => {
    if (url === TELEGRAM_JWKS_URL) return Response.json({ keys: [pubJwk] });
    if (url === TELEGRAM_TOKEN_URL) return Response.json({ id_token: await idToken(claims) });
    throw new Error('unexpected fetch ' + url);
  });
  async function tg(query = '') {
    const start = await h.req('GET', '/api/auth/telegram/start' + query);
    const loc = new URL(start.headers.get('location')!);
    claims = { iss: 'https://oauth.telegram.org', aud: TG_ID, sub: 'o1', id: 777, name: 'Азиз', preferred_username: 'aziz', nonce: loc.searchParams.get('nonce'), exp: now() + 600, iat: now() };
    const cb = await h.req('GET', `/api/auth/telegram/callback?code=abc&state=${loc.searchParams.get('state')}`);
    return cb.headers.get('location')!;
  }
  const me = await h.register(PHONE, PASS);
  expect(await tg('?link=1')).toBe('/app/settings?linked=telegram');
  const s = await h.json('POST', '/api/me/2fa/setup');
  expect(s.status).toBe(200);
  const secret = base32Decode(s.body.secret);
  const conf = await h.json('POST', '/api/me/2fa/confirm', { code: await totp(secret, nowSec()) });
  expect(conf.status).toBe(200);
  const uid = me.user.id as string;
  /** Следующий код: сбрасываем «последний принятый шаг», чтобы код текущего шага снова годился. */
  const code = async () => { await h.deps.db.update(userTotp).set({ lastStep: 0 }).where(eq(userTotp.userId, uid)); return totp(secret, nowSec()); };
  return { h, tg, uid, secret, code, backup: conf.body.backupCodes as string[], s: s.body };
}

describe('2FA пользователя: включение и отключение', () => {
  it('setup → confirm → резервные коды; секрет зашифрован; событие в журнале', async () => {
    const { h, uid, backup, s } = await setup();
    expect(s.otpauth).toMatch(/^otpauth:\/\/totp\/QR2\.uz:%2B998901234567\?secret=[A-Z2-7]{32}&issuer=QR2\.uz/);
    expect(backup).toHaveLength(10);
    expect(backup[0]).toMatch(/^[a-z0-9]{4}-[a-z0-9]{4}$/);
    expect((await h.json('GET', '/api/me/2fa')).body).toEqual({ enabled: true, backupLeft: 10, available: true });
    const row = await h.deps.db.select().from(userTotp).where(eq(userTotp.userId, uid)).get();
    expect(row!.secretEnc).toMatch(/^v1\./);
    expect(row!.secretEnc).not.toContain(s.secret);
    const hashes = await h.deps.db.select().from(userBackupCodes).where(eq(userBackupCodes.userId, uid));
    expect(hashes).toHaveLength(10);
    expect(hashes.some((x) => backup.some((b) => x.codeHash.includes(b.replace('-', ''))))).toBe(false);
    await h.settle();
    const ev = await h.deps.db.select().from(userEvents).where(and(eq(userEvents.userId, uid), eq(userEvents.type, '2fa_enable'))).all();
    expect(ev).toHaveLength(1);
    expect((await h.json('POST', '/api/me/2fa/setup')).status).toBe(409);
  });

  it('неверный код при подтверждении не включает 2FA', async () => {
    const h = harness();
    await h.register();
    await h.json('POST', '/api/me/2fa/setup');
    expect((await h.json('POST', '/api/me/2fa/confirm', { code: '000000' })).body.error).toBe('code_invalid');
    expect((await h.json('GET', '/api/me/2fa')).body.enabled).toBe(false);
  });

  it('отключение — только с кодом; перевыпуск резервных кодов — с кодом, старые перестают работать', async () => {
    const { h, uid, code, backup } = await setup();
    expect((await h.json('POST', '/api/me/2fa/disable', { code: '123456' })).status).toBe(422);
    expect((await h.json('POST', '/api/me/2fa/disable', {})).status).toBe(422);
    expect((await h.json('POST', '/api/me/2fa/backup-codes', { code: '123456' })).status).toBe(422);
    const re = await h.json('POST', '/api/me/2fa/backup-codes', { code: await code() });
    expect(re.status).toBe(200);
    expect(re.body.backupCodes).toHaveLength(10);
    expect(re.body.backupCodes).not.toContain(backup[0]);
    h.logout();
    await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    expect((await h.json('POST', '/api/auth/2fa', { code: backup[0] })).status).toBe(422);
    expect((await h.json('POST', '/api/auth/2fa', { code: re.body.backupCodes[0] })).status).toBe(200);
    expect((await h.json('POST', '/api/me/2fa/disable', { code: await code() })).status).toBe(200);
    expect((await h.json('GET', '/api/me/2fa')).body.enabled).toBe(false);
    expect(await h.deps.db.select().from(userTotp).where(eq(userTotp.userId, uid)).get()).toBeUndefined();
    await h.settle();
    const types = (await h.deps.db.select({ t: userEvents.type }).from(userEvents).where(eq(userEvents.userId, uid))).map((x) => x.t);
    expect(types).toEqual(expect.arrayContaining(['2fa_enable', '2fa_backup_regen', '2fa_backup_login', '2fa_disable']));
  });
});

describe('2FA пользователя: вход', () => {
  it('телефон и пароль: сессии нет, пока не введён код', async () => {
    const { h, code } = await setup();
    h.logout();
    const r = await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ mfa: true, next: '/app' });
    expect(h.jar.has('qr2_sid')).toBe(false);
    expect((await h.json('GET', '/api/me')).status).toBe(401);
    expect((await h.json('GET', '/api/auth/2fa')).body).toMatchObject({ provider: 'phone' });
    expect((await h.json('POST', '/api/auth/2fa', { code: '111111' })).body.error).toBe('code_invalid');
    const ok = await h.json('POST', '/api/auth/2fa', { code: await code() });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ result: 'ok', method: 'totp' });
    expect((await h.json('GET', '/api/me')).status).toBe(200);
    // cookie 2FA использована — повторно не сработает
    expect((await h.json('POST', '/api/auth/2fa', { code: await code() })).status).toBe(404);
  });

  it('неверный пароль по-прежнему 401, без шага 2FA', async () => {
    const { h } = await setup();
    h.logout();
    expect((await h.json('POST', '/api/auth/login', { phone: PHONE, password: 'wrong-pass-1' })).status).toBe(401);
    expect(h.jar.has('qr2_mfa')).toBe(false);
  });

  it('Telegram: callback ведёт на шаг 2FA, а не создаёт сессию; код завершает вход', async () => {
    const { h, tg, code } = await setup();
    h.logout();
    expect(await tg('?next=/app/links')).toBe('/auth/telegram?result=mfa&next=%2Fapp%2Flinks');
    expect(h.jar.has('qr2_sid')).toBe(false);
    expect((await h.json('GET', '/api/me')).status).toBe(401);
    const ok = await h.json('POST', '/api/auth/2fa', { code: await code() });
    expect(ok.body).toMatchObject({ result: 'ok', next: '/app/links' });
    expect((await h.json('GET', '/api/me')).status).toBe(200);
  });

  it('ссылка на почту: confirm возвращает result mfa', async () => {
    const { h, code } = await setup();
    await h.json('POST', '/api/me/identities/email', { email: 'a@example.uz' });
    const tok = /\/auth\/email\?token=([\w-]+)/.exec(h.mails.at(-1)!.text)![1];
    expect((await h.json('POST', '/api/auth/email/confirm', { token: tok })).body.result).toBe('linked');
    h.logout();
    await h.json('POST', '/api/auth/email', { email: 'a@example.uz' });
    const tok2 = /\/auth\/email\?token=([\w-]+)/.exec(h.mails.at(-1)!.text)![1];
    const r = await h.json('POST', '/api/auth/email/confirm', { token: tok2 });
    expect(r.body).toMatchObject({ result: 'mfa' });
    expect((await h.json('GET', '/api/me')).status).toBe(401);
    expect((await h.json('POST', '/api/auth/2fa', { code: await code() })).status).toBe(200);
  });

  it('привязка способа входа при включённой 2FA не требует код', async () => {
    const { h } = await setup();
    await h.json('POST', '/api/me/identities/email', { email: 'b@example.uz' });
    const tok = /\/auth\/email\?token=([\w-]+)/.exec(h.mails.at(-1)!.text)![1];
    expect((await h.json('POST', '/api/auth/email/confirm', { token: tok })).body.result).toBe('linked');
  });

  it('резервный код работает один раз и пишется в журнал', async () => {
    const { h, uid, backup } = await setup();
    h.logout();
    await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    const ok = await h.json('POST', '/api/auth/2fa', { code: backup[3]!.toUpperCase().replace('-', ' ') });
    expect(ok.body).toMatchObject({ result: 'ok', method: 'backup' });
    expect((await h.json('GET', '/api/me/2fa')).body.backupLeft).toBe(9);
    h.logout();
    await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    expect((await h.json('POST', '/api/auth/2fa', { code: backup[3] })).body.error).toBe('code_invalid');
    await h.settle();
    const ev = await h.deps.db.select().from(userEvents).where(and(eq(userEvents.userId, uid), eq(userEvents.type, '2fa_backup_login'))).all();
    expect(ev).toHaveLength(1);
  });

  it('тот же TOTP-код дважды не принимается', async () => {
    const { h, code } = await setup();
    h.logout();
    await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    const c = await code();
    expect((await h.json('POST', '/api/auth/2fa', { code: c })).status).toBe(200);
    h.logout();
    await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    expect((await h.json('POST', '/api/auth/2fa', { code: c })).body.error).toBe('code_invalid');
  });

  it('перебор кодов ограничен (429)', async () => {
    const { h, code } = await setup();
    h.logout();
    await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await h.json('POST', '/api/auth/2fa', { code: '000000' }, { 'x-test-ip': '198.51.100.' + i })).status;
    expect(last).toBe(422);
    const blocked = await h.json('POST', '/api/auth/2fa', { code: await code() }, { 'x-test-ip': '198.51.100.99' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('rate_limited');
    expect(h.jar.has('qr2_sid')).toBe(false);
  });

  it('без 2FA вход и регистрация работают как раньше', async () => {
    const h = harness();
    await h.register();
    h.logout();
    const r = await h.json('POST', '/api/auth/login', { phone: PHONE, password: PASS });
    expect(r.status).toBe(200);
    expect(r.body.user).toBeTruthy();
    expect((await h.json('GET', '/api/me')).status).toBe(200);
  });

  it('удаление аккаунта стирает данные 2FA', async () => {
    const { h, uid } = await setup();
    expect((await h.json('DELETE', '/api/me', { password: PASS })).status).toBe(200);
    expect(await h.deps.db.select().from(userTotp).where(eq(userTotp.userId, uid)).get()).toBeUndefined();
    expect(await h.deps.db.select().from(userBackupCodes).where(eq(userBackupCodes.userId, uid))).toHaveLength(0);
  });
});

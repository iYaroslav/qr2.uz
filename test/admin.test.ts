import { describe, it, expect } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { harness } from './harness';
import { adminAudit, adminBackupCodes, adminTotp, invoices, reports, sessions, userEvents, userSegments, users } from '../src/server/db/schema';
import { dailyCleanup } from '../src/server/lib/cleanup';
import { base32Decode, base32Encode, hotp, totp, verifyTotp } from '../src/server/lib/totp';
import { open, seal } from '../src/server/lib/secretbox';
import { flagsOf, segmentOf } from '../src/server/lib/segments';
import { nowSec } from '../src/server/lib/time';

const ascii = (s: string) => new TextEncoder().encode(s);
const PHONE = '998901234567';
const PASS = 'secret-pass-1';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

type H = ReturnType<typeof harness>;

/** Зарегистрированный пользователь с флагом админа, вошедший в админку (2FA ещё не настроена). */
async function adminLoggedIn(h: H) {
  const me = await h.register();
  await h.deps.db.update(users).set({ isAdmin: true }).where(eq(users.id, me.user.id));
  const r = await h.admin('POST', '/api/admin/auth/login', { phone: PHONE, password: PASS });
  expect(r.status).toBe(200);
  expect(r.body.state).toBe('setup');
  return me.user.id as string;
}

/** Админ с настроенной 2FA и подтверждённой сессией. */
async function adminReady(h: H) {
  const id = await adminLoggedIn(h);
  const s = await h.admin('POST', '/api/admin/2fa/setup');
  expect(s.status).toBe(200);
  const secret = base32Decode(s.body.secret);
  const conf = await h.admin('POST', '/api/admin/2fa/confirm', { code: await totp(secret, nowSec()) });
  expect(conf.status).toBe(200);
  return { id, secret, backup: conf.body.backupCodes as string[] };
}

async function relogin(h: H) {
  await h.admin('POST', '/api/admin/auth/logout');
  h.adminJar.clear();
  const r = await h.admin('POST', '/api/admin/auth/login', { phone: PHONE, password: PASS });
  expect(r.status).toBe(200);
  return r.body.state as string;
}

describe('TOTP (RFC 6238) и шифрование секрета', () => {
  it('совпадает с тестовыми векторами RFC 6238 (SHA-1/256/512, 8 цифр)', async () => {
    const s1 = ascii('12345678901234567890');
    const s256 = ascii('12345678901234567890123456789012');
    const s512 = ascii('1234567890123456789012345678901234567890123456789012345678901234');
    const V: [number, string, string, string][] = [
      [59, '94287082', '46119246', '90693936'],
      [1111111109, '07081804', '68084774', '25091201'],
      [1111111111, '14050471', '67062674', '99943326'],
      [1234567890, '89005924', '91819424', '93441116'],
      [2000000000, '69279037', '90698825', '38618901'],
      [20000000000, '65353130', '77737706', '47863826'],
    ];
    for (const [t, a, b, c] of V) {
      expect(await totp(s1, t, { digits: 8 })).toBe(a);
      expect(await totp(s256, t, { digits: 8, alg: 'SHA-256' })).toBe(b);
      expect(await totp(s512, t, { digits: 8, alg: 'SHA-512' })).toBe(c);
    }
  });

  it('HOTP RFC 4226 и base32 RFC 4648', async () => {
    const s = ascii('12345678901234567890');
    expect(await hotp(s, 0)).toBe('755224');
    expect(await hotp(s, 9)).toBe('520489');
    expect(base32Encode(ascii('foobar'))).toBe('MZXW6YTBOI');
    expect(new TextDecoder().decode(base32Decode('MZXW6YTBOI'))).toBe('foobar');
    const rnd = crypto.getRandomValues(new Uint8Array(20));
    expect(base32Decode(base32Encode(rnd))).toEqual(rnd);
  });

  it('допуск ±1 шаг и тот же шаг дважды не принимается', async () => {
    const s = crypto.getRandomValues(new Uint8Array(20));
    const now = 1_800_000_015;
    const step = Math.floor(now / 30);
    expect(await verifyTotp(s, await totp(s, now - 30), now, 0)).toBe(step - 1);
    expect(await verifyTotp(s, await totp(s, now + 30), now, 0)).toBe(step + 1);
    expect(await verifyTotp(s, await totp(s, now - 90), now, 0)).toBeNull();
    expect(await verifyTotp(s, await totp(s, now), now, step)).toBeNull(); // уже использован
    expect(await verifyTotp(s, 'abcdef', now, 0)).toBeNull();
  });

  it('AES-GCM: расшифровка только тем же ключом и для того же владельца', async () => {
    const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
    const other = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
    const sec = crypto.getRandomValues(new Uint8Array(20));
    const box = await seal(key, sec, 'u1');
    expect(box).not.toContain(base32Encode(sec));
    expect(await open(key, box, 'u1')).toEqual(sec);
    await expect(open(key, box, 'u2')).rejects.toThrow();
    await expect(open(other, box, 'u1')).rejects.toThrow();
  });
});

describe('админка на отдельном хосте', () => {
  it('на qr2.uz админки нет: /admin и /api/admin/* — 404 даже у админа', async () => {
    const h = harness();
    const me = await h.register();
    await h.deps.db.update(users).set({ isAdmin: true }).where(eq(users.id, me.user.id));
    expect((await h.json('GET', '/api/admin/reports')).status).toBe(404);
    expect((await h.json('GET', '/api/admin/session')).status).toBe(404);
    expect((await h.req('GET', '/admin')).status).toBe(404);
    expect((await h.req('GET', '/admin/users')).status).toBe(404);
    expect((await h.req('GET', '/_root/admin.html')).status).toBe(404);
  });

  it('на root.qr2.uz нет API сайта и редиректора, есть robots.txt Disallow и noindex на всём', async () => {
    const h = harness();
    await h.register();
    await h.json('POST', '/api/links', { url: 'https://example.uz', slug: 'promo' });
    expect((await h.admin('GET', '/api/me')).status).toBe(404);
    expect((await h.admin('GET', '/api/config')).status).toBe(404);
    const slug = await h.adminReq('GET', '/promo');
    expect(slug.status).toBe(200); // SPA админки, не 302 на адрес ссылки
    expect(slug.headers.get('location')).toBeNull();
    expect(slug.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive, nosnippet');
    const robots = await h.adminReq('GET', '/robots.txt');
    expect(await robots.text()).toBe('User-agent: *\nDisallow: /\n');
    expect(robots.headers.get('x-robots-tag')).toContain('noindex');
    const api = await h.adminReq('GET', '/api/admin/reports');
    expect(api.status).toBe(401);
    expect(api.headers.get('x-robots-tag')).toContain('noindex');
    expect(api.headers.get('cache-control')).toBe('no-store');
    expect((await h.adminReq('GET', '/api/nope')).headers.get('x-robots-tag')).toContain('nofollow');
  });

  it('боты на root.qr2.uz — 403 без рендера, на qr2.uz — как обычно', async () => {
    const h = harness();
    for (const ua of [GOOGLEBOT, 'TelegramBot (like TwitterBot)', 'Mozilla/5.0 (compatible; GPTBot/1.0)', 'facebookexternalhit/1.1', 'Slack-ImgProxy (+https://api.slack.com/robots)', '']) {
      const r = await h.adminReq('GET', '/', undefined, { 'user-agent': ua });
      expect(r.status, ua).toBe(403);
      expect(r.headers.get('x-robots-tag')).toContain('noindex');
    }
    expect((await h.adminReq('GET', '/api/admin/session', undefined, { 'user-agent': GOOGLEBOT })).status).toBe(403);
    expect((await h.req('GET', '/', undefined, { 'user-agent': GOOGLEBOT })).status).toBe(200);
    // помеченный платформой проверенный бот
    h.deps.verifiedBot = () => true;
    expect((await h.adminReq('GET', '/')).status).toBe(403);
  });

  it('cookie сайта не открывает админку и наоборот; cookie админки — host-only __Host-, Strict, сутки', async () => {
    const h = harness();
    const me = await h.register();
    await h.deps.db.update(users).set({ isAdmin: true }).where(eq(users.id, me.user.id));
    // сессия кабинета, предъявленная на root.qr2.uz
    expect((await h.admin('GET', '/api/admin/session', undefined, { cookie: h.cookie })).status).toBe(401);
    const res = await h.adminReq('POST', '/api/admin/auth/login', { phone: PHONE, password: PASS });
    expect(res.status).toBe(200);
    const set = res.headers.get('set-cookie') || '';
    expect(set).toMatch(/^__Host-qr2_admin=/);
    expect(set).toMatch(/SameSite=Strict/i);
    expect(set).toMatch(/Max-Age=86400/i);
    expect(set).toMatch(/HttpOnly/i);
    expect(set).not.toMatch(/Domain=/i);
    const token = /^__Host-qr2_admin=([^;]+)/.exec(set)?.[1];
    // токен админки под именем cookie кабинета на qr2.uz не работает
    expect((await h.json('GET', '/api/me', undefined, { cookie: `qr2_sid=${token}` })).status).toBe(401);
    const row = await h.deps.db.select().from(sessions).where(eq(sessions.kind, 'admin')).get();
    expect(row && row.expiresAt - row.createdAt).toBe(24 * 3600);
  });

  it('не-админ не входит в админку (как неверный пароль); снятый флаг админа — 403', async () => {
    const h = harness();
    const me = await h.register();
    const r = await h.admin('POST', '/api/admin/auth/login', { phone: PHONE, password: PASS });
    expect(r.status).toBe(401);
    expect(r.body.error).toBe('bad_credentials');
    await h.deps.db.update(users).set({ isAdmin: true }).where(eq(users.id, me.user.id));
    expect((await h.admin('POST', '/api/admin/auth/login', { phone: PHONE, password: 'wrong-pass' })).status).toBe(401);
    expect((await h.admin('POST', '/api/admin/auth/login', { phone: PHONE, password: PASS })).status).toBe(200);
    await h.deps.db.update(users).set({ isAdmin: false }).where(eq(users.id, me.user.id));
    expect((await h.admin('GET', '/api/admin/session')).status).toBe(403);
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(403);
  });

  it('без входа — 401, чужой Origin — 403', async () => {
    const h = harness();
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(401);
    expect((await h.admin('GET', '/api/admin/users')).status).toBe(401);
    await adminReady(h);
    const bad = await h.admin('POST', '/api/admin/segments/recompute', {}, { origin: 'https://qr2.uz' });
    expect(bad.status).toBe(403);
    expect(bad.body.error).toBe('bad_origin');
  });
});

describe('2FA админа', () => {
  const DATA: [string, string, unknown?][] = [
    ['GET', '/api/admin/summary'], ['GET', '/api/admin/users'], ['GET', '/api/admin/users/x'], ['GET', '/api/admin/events'],
    ['GET', '/api/admin/reports'], ['GET', '/api/admin/links'], ['GET', '/api/admin/audit'],
    ['POST', '/api/admin/users/export', {}], ['PATCH', '/api/admin/users/x/plan', { plan: 'pro' }], ['POST', '/api/admin/users/x/block', {}],
    ['POST', '/api/admin/users/x/unblock', {}], ['POST', '/api/admin/users/x/revoke-sessions', {}], ['POST', '/api/admin/links/x/block', {}],
    ['POST', '/api/admin/reports/x/resolve', {}], ['POST', '/api/admin/segments/recompute', {}], ['POST', '/api/admin/2fa/backup-codes', {}],
  ];

  it('без настроенной 2FA ни один админский эндпоинт не отдаёт данные (403 mfa_setup_required)', async () => {
    const h = harness();
    await adminLoggedIn(h);
    for (const [m, p, b] of DATA) {
      const r = await h.admin(m, p, b);
      expect(r.status, `${m} ${p}`).toBe(403);
      expect(r.body.error).toBe('mfa_setup_required');
    }
    const st = await h.admin('GET', '/api/admin/session');
    expect(st.body.state).toBe('setup');
  });

  it('настройка: QR otpauth, подтверждение первым кодом, 10 резервных кодов; секрет в БД зашифрован', async () => {
    const h = harness();
    await adminLoggedIn(h);
    const s = await h.admin('POST', '/api/admin/2fa/setup');
    expect(s.body.otpauth).toMatch(/^otpauth:\/\/totp\/QR2\.uz:%2B998901234567\?secret=[A-Z2-7]{32}&issuer=QR2\.uz&algorithm=SHA1&digits=6&period=30$/);
    const row = await h.deps.db.select().from(adminTotp).get();
    expect(row?.secretEnc).toMatch(/^v1\./);
    expect(row?.secretEnc).not.toContain(s.body.secret);
    expect(row?.confirmedAt).toBeNull();
    // до подтверждения данные закрыты
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(403);
    expect((await h.admin('POST', '/api/admin/2fa/confirm', { code: '000000' })).status).toBe(422);
    const code = await totp(base32Decode(s.body.secret), nowSec());
    const conf = await h.admin('POST', '/api/admin/2fa/confirm', { code });
    expect(conf.status).toBe(200);
    expect(conf.body.backupCodes).toHaveLength(10);
    expect(new Set(conf.body.backupCodes).size).toBe(10);
    for (const c of conf.body.backupCodes) expect(c).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}$/);
    const hashes = await h.deps.db.select().from(adminBackupCodes);
    expect(hashes).toHaveLength(10);
    expect(hashes.some((x) => conf.body.backupCodes.includes(x.codeHash))).toBe(false);
    const sum = await h.admin('GET', '/api/admin/summary');
    expect(sum.status).toBe(200);
    expect(sum.body.users.total).toBe(1);
    expect((await h.admin('POST', '/api/admin/2fa/setup')).status).toBe(409); // перенастроить нельзя
    expect((await h.deps.db.select().from(adminAudit)).map((a) => a.action)).toEqual(expect.arrayContaining(['admin.login', '2fa.enable']));
  });

  it('новый вход требует код; тот же TOTP-код повторно не принимается', async () => {
    const h = harness();
    const a = await adminReady(h);
    expect(await relogin(h)).toBe('verify');
    const r1 = await h.admin('GET', '/api/admin/users');
    expect(r1.status).toBe(403);
    expect(r1.body.error).toBe('mfa_required');
    // код того же шага уже принят при подтверждении
    const same = await h.admin('POST', '/api/admin/2fa/verify', { code: await totp(a.secret, nowSec()) });
    expect(same.status).toBe(422);
    const next = await h.admin('POST', '/api/admin/2fa/verify', { code: await totp(a.secret, nowSec() + 30) });
    expect(next.status).toBe(200);
    expect((await h.admin('GET', '/api/admin/users')).status).toBe(200);
  });

  it('резервные коды одноразовые', async () => {
    const h = harness();
    const a = await adminReady(h);
    await relogin(h);
    const ok = await h.admin('POST', '/api/admin/2fa/verify', { code: a.backup[0].toUpperCase().replace('-', ' ') });
    expect(ok.status).toBe(200);
    expect(ok.body.method).toBe('backup');
    expect((await h.admin('GET', '/api/admin/session')).body.backupLeft).toBe(9);
    await relogin(h);
    const again = await h.admin('POST', '/api/admin/2fa/verify', { code: a.backup[0] });
    expect(again.status).toBe(422);
    expect((await h.admin('POST', '/api/admin/2fa/verify', { code: a.backup[1] })).status).toBe(200);
  });

  it('5 неверных кодов — блокировка на 15 минут, даже верный код не проходит', async () => {
    const h = harness();
    const a = await adminReady(h);
    await relogin(h);
    const st: number[] = [];
    for (let i = 0; i < 5; i++) st.push((await h.admin('POST', '/api/admin/2fa/verify', { code: '00000' + i })).status);
    expect(st).toEqual([422, 422, 422, 422, 429]);
    const locked = await h.admin('POST', '/api/admin/2fa/verify', { code: await totp(a.secret, nowSec() + 30) });
    expect(locked.status).toBe(429);
    expect(locked.body.error).toBe('mfa_locked');
    expect(locked.body.retryAfter).toBeGreaterThan(800);
    expect((await h.admin('POST', '/api/admin/2fa/verify', { code: a.backup[0] })).status).toBe(429);
    // блокировка снята по времени
    await h.deps.db.update(adminTotp).set({ lockedUntil: nowSec() - 1 });
    expect((await h.admin('POST', '/api/admin/2fa/verify', { code: await totp(a.secret, nowSec() + 30) })).status).toBe(200);
  });

  it('подтверждение 2FA истекает после суток без активности', async () => {
    const h = harness();
    await adminReady(h);
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(200);
    await h.deps.db.update(sessions).set({ mfaAt: nowSec() - 24 * 3600 - 1, expiresAt: nowSec() + 60 }).where(eq(sessions.kind, 'admin'));
    const r = await h.admin('GET', '/api/admin/summary');
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('mfa_required');
  });

  it('активность продлевает сессию админки и 2FA ещё на сутки', async () => {
    const h = harness();
    await adminReady(h);
    const old = nowSec() - 20 * 3600;
    await h.deps.db.update(sessions).set({ mfaAt: old, expiresAt: old + 24 * 3600 }).where(eq(sessions.kind, 'admin'));
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(200);
    const row = await h.deps.db.select().from(sessions).where(eq(sessions.kind, 'admin')).get();
    expect(row!.mfaAt).toBeGreaterThan(nowSec() - 60);
    expect(row!.expiresAt).toBeGreaterThan(nowSec() + 24 * 3600 - 60);
  });

  it('без ADMIN_TOTP_KEY настройка 2FA недоступна (503)', async () => {
    const h = harness();
    h.deps.adminTotpKey = null;
    await adminLoggedIn(h);
    expect((await h.admin('POST', '/api/admin/2fa/setup')).status).toBe(503);
  });
});

describe('действия админа', () => {
  async function withUser(h: H) {
    const a = await adminReady(h);
    h.logout();
    const u = await h.register('+998 91 555-44-33', 'client-pass-1');
    await h.json('POST', '/api/links', { url: 'https://shop.uz/sale', slug: 'client-sale' });
    await h.settle();
    return { a, uid: u.user.id as string };
  }

  it('смена тарифа пишет аудит (было/стало) и событие пользователя', async () => {
    const h = harness();
    const { a, uid } = await withUser(h);
    const until = nowSec() + 30 * 86400;
    const r = await h.admin('PATCH', `/api/admin/users/${uid}/plan`, { plan: 'business', until });
    expect(r.status).toBe(200);
    expect((await h.deps.db.select().from(users).where(eq(users.id, uid)).get())?.plan).toBe('business');
    const log = await h.deps.db.select().from(adminAudit).where(eq(adminAudit.action, 'user.plan')).get();
    expect(log?.adminId).toBe(a.id);
    expect(log?.targetId).toBe(uid);
    expect(JSON.parse(log?.before ?? '')).toEqual({ plan: 'free', planUntil: null });
    expect(JSON.parse(log?.after ?? '')).toEqual({ plan: 'business', planUntil: until });
    await h.settle();
    const ev = await h.deps.db.select().from(userEvents).where(and(eq(userEvents.userId, uid), eq(userEvents.type, 'plan_change'))).get();
    expect(JSON.parse(ev?.meta ?? '{}')).toMatchObject({ plan: 'business', by: 'admin' });
    expect((await h.admin('PATCH', `/api/admin/users/${uid}/plan`, { plan: 'gold' })).status).toBe(422);
    const audit = await h.admin('GET', '/api/admin/audit');
    expect(audit.body.items[0]).toMatchObject({ action: 'user.plan', target: 'Тест', before: { plan: 'free' } });
  });

  it('блокировка закрывает вход и сеансы, ссылки — заглушка «отключена»; разблокировка возвращает', async () => {
    const h = harness();
    const { uid } = await withUser(h);
    expect((await h.json('GET', '/api/me')).status).toBe(200);
    const b = await h.admin('POST', `/api/admin/users/${uid}/block`, { reason: 'спам' });
    expect(b.status).toBe(200);
    expect((await h.json('GET', '/api/me')).status).toBe(401); // сеанс закрыт
    expect(await h.deps.db.select().from(sessions).where(eq(sessions.userId, uid))).toHaveLength(0);
    h.logout();
    const login = await h.json('POST', '/api/auth/login', { phone: '+998915554433', password: 'client-pass-1' });
    expect(login.status).toBe(403);
    expect(login.body.error).toBe('user_blocked');
    const link = await h.req('GET', '/client-sale');
    expect(link.status).toBe(404);
    expect(await link.text()).toContain('"kind":"disabled"');
    expect((await h.admin('POST', `/api/admin/users/${uid}/block`, {})).status).toBe(409);
    const card = await h.admin('GET', `/api/admin/users/${uid}`);
    expect(card.body.user.blockedReason).toBe('спам');
    expect((await h.admin('POST', `/api/admin/users/${uid}/unblock`, {})).status).toBe(200);
    expect((await h.json('POST', '/api/auth/login', { phone: '+998915554433', password: 'client-pass-1' })).status).toBe(200);
    expect((await h.req('GET', '/client-sale')).status).toBe(302);
    const actions = (await h.deps.db.select().from(adminAudit)).map((x) => x.action);
    expect(actions).toEqual(expect.arrayContaining(['user.block', 'user.unblock']));
  });

  it('себя заблокировать нельзя; завершение сеансов пользователя', async () => {
    const h = harness();
    const { a, uid } = await withUser(h);
    expect((await h.admin('POST', `/api/admin/users/${a.id}/block`, {})).status).toBe(409);
    const r = await h.admin('POST', `/api/admin/users/${uid}/revoke-sessions`, {});
    expect(r.body.count).toBe(1);
    expect((await h.json('GET', '/api/me')).status).toBe(401);
    // у себя — кроме текущего сеанса админки
    await h.admin('POST', `/api/admin/users/${a.id}/revoke-sessions`, {});
    expect((await h.admin('GET', '/api/admin/summary')).status).toBe(200);
  });

  it('список: поиск, фильтры, пагинация на сервере; карточка; CSV пишется в аудит', async () => {
    const h = harness();
    const { uid } = await withUser(h);
    const all = await h.admin('GET', '/api/admin/users?pageSize=5');
    expect(all.body.total).toBe(2);
    const byPhone = await h.admin('GET', '/api/admin/users?q=555-44');
    expect(byPhone.body.items.map((x: { id: string }) => x.id)).toEqual([uid]);
    expect(byPhone.body.items[0]).toMatchObject({ links: 1, providers: ['phone'], plan: 'free', blocked: false });
    expect(byPhone.body.items[0]).not.toHaveProperty('passwordHash');
    expect((await h.admin('GET', '/api/admin/users?status=blocked')).body.total).toBe(0);
    expect((await h.admin('GET', '/api/admin/users?provider=google')).body.total).toBe(0);
    expect((await h.admin('GET', '/api/admin/users?pageSize=5&page=2')).body.items).toHaveLength(0);
    await h.admin('POST', '/api/admin/segments/recompute', {});
    expect((await h.admin('GET', '/api/admin/users?segment=new')).body.total).toBe(2);
    expect((await h.admin('GET', '/api/admin/users?segment=sleeping')).body.total).toBe(0);
    const card = await h.admin('GET', `/api/admin/users/${uid}`);
    expect(card.status).toBe(200);
    expect(card.body.links.top[0].slug).toBe('client-sale');
    expect(card.body.events.map((e: { type: string }) => e.type)).toEqual(['link_create', 'register']);
    expect(card.body.sessions[0]).not.toHaveProperty('id');
    expect(card.body.segment.segment).toBe('new');
    const csv = await h.adminReq('POST', '/api/admin/users/export', { q: '555' });
    expect(csv.headers.get('content-type')).toContain('text/csv');
    const bytes = new Uint8Array(await csv.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM — Excel откроет UTF-8
    const text = new TextDecoder().decode(bytes);
    expect(text.split('\r\n')[0]).toBe('name,phone,email,company,plan,plan_until,segment,flags,last_active,registered,status');
    expect(text).toContain('+998915554433');
    expect(text.trim().split('\r\n')).toHaveLength(2);
    const log = await h.deps.db.select().from(adminAudit).where(eq(adminAudit.action, 'users.export')).get();
    expect(JSON.parse(log?.after ?? '')).toEqual({ filters: { q: '555' }, count: 1 });
  });

  it('жалобы и блокировка ссылки через админку, лента событий', async () => {
    const h = harness();
    await withUser(h);
    await h.json('POST', '/api/report', { slug: 'client-sale', reason: 'phishing' });
    const reps = await h.admin('GET', '/api/admin/reports');
    expect(reps.body.items).toHaveLength(1);
    expect(reps.body.items[0].link.url).toBe('https://shop.uz/sale');
    expect((await h.admin('POST', '/api/admin/links/client-sale/block', { reason: 'phishing' })).status).toBe(200);
    expect((await h.req('GET', '/client-sale')).status).toBe(451);
    expect((await h.admin('GET', '/api/admin/reports')).body.items).toHaveLength(0);
    expect((await h.admin('GET', '/api/admin/links?blocked=1')).body.items[0].slug).toBe('client-sale');
    const ev = await h.admin('GET', '/api/admin/events?type=register');
    expect(ev.body.items).toHaveLength(2);
    expect(ev.body.items[0].meta).toEqual({ provider: 'phone' });
  });
});

describe('сегменты активности', () => {
  const D = 86400;
  const now = 2_000_000_000;
  const base = { createdAt: now - 400 * D, lastActiveAt: now - D, clicks30: 0, clicksPrev30: 0, paying: false };

  it('правила сегментов', () => {
    expect(segmentOf({ ...base, createdAt: now - 3 * D, lastActiveAt: null }, now)).toBe('new');
    expect(segmentOf({ ...base, lastActiveAt: now - 2 * D }, now)).toBe('hot');
    // давно не заходил, но переходы растут
    expect(segmentOf({ ...base, lastActiveAt: now - 50 * D, clicks30: 500, clicksPrev30: 200 }, now)).toBe('hot');
    expect(segmentOf({ ...base, lastActiveAt: now - 20 * D }, now)).toBe('warm');
    // ссылки живые — тёплый, даже без входа
    expect(segmentOf({ ...base, lastActiveAt: now - 90 * D, clicks30: 60, clicksPrev30: 70 }, now)).toBe('warm');
    expect(segmentOf({ ...base, lastActiveAt: now - 45 * D }, now)).toBe('cooling');
    // активен 20 дней назад, но переходы упали больше чем вдвое
    expect(segmentOf({ ...base, lastActiveAt: now - 20 * D, clicks30: 20, clicksPrev30: 200 }, now)).toBe('cooling');
    expect(segmentOf({ ...base, lastActiveAt: now - 90 * D, clicks30: 3 }, now)).toBe('sleeping');
    expect(segmentOf({ ...base, lastActiveAt: now - 200 * D }, now)).toBe('churned');
    // платящий не «ушёл», а спит
    expect(segmentOf({ ...base, lastActiveAt: now - 200 * D, paying: true }, now)).toBe('sleeping');
    // ни разу не был активен после регистрации — считаем от даты регистрации
    expect(segmentOf({ ...base, createdAt: now - 10 * D, lastActiveAt: null }, now)).toBe('warm');
  });

  it('признаки: платящий, скоро истекает, упёрся в лимит', () => {
    expect(flagsOf({ plan: 'free', planUntil: null, linksMonth: 5, qrMonth: 0 }, now)).toEqual({ paying: false, expiring: false, atLimit: false });
    expect(flagsOf({ plan: 'free', planUntil: null, linksMonth: 18, qrMonth: 0 }, now).atLimit).toBe(true);
    expect(flagsOf({ plan: 'start', planUntil: now + 3 * D, linksMonth: 0, qrMonth: 0 }, now)).toEqual({ paying: true, expiring: true, atLimit: false });
    expect(flagsOf({ plan: 'start', planUntil: now + 30 * D, linksMonth: 0, qrMonth: 48 }, now)).toEqual({ paying: true, expiring: false, atLimit: true });
    // истёкший тариф — бесплатный с его лимитами
    expect(flagsOf({ plan: 'pro', planUntil: now - D, linksMonth: 20, qrMonth: 0 }, now)).toEqual({ paying: false, expiring: false, atLimit: true });
  });

  it('пересчёт сохраняет сегмент в таблицу, сводка показывает распределение', async () => {
    const h = harness();
    await adminReady(h);
    await h.deps.db.update(users).set({ createdAt: nowSec() - 300 * D, lastSeenAt: nowSec() - 200 * D });
    await h.deps.db.delete(userEvents);
    const r = await h.admin('POST', '/api/admin/segments/recompute', {});
    expect(r.body.count).toBe(1);
    expect((await h.deps.db.select().from(userSegments).get())?.segment).toBe('churned');
    const sum = await h.admin('GET', '/api/admin/summary');
    expect(sum.body.segments.find((s: { segment: string }) => s.segment === 'churned').n).toBe(1);
  });
});

describe('сроки хранения и удаление аккаунта', () => {
  const D = 86400;

  it('удаление аккаунта стирает все события пользователя — и при сохранении счетов (обезличивание), и без них; жалобы остаются', async () => {
    const h = harness();
    const a = await h.register();
    await h.json('POST', '/api/links', { url: 'https://example.uz', slug: 'gone-link' });
    await h.json('POST', '/api/report', { slug: 'gone-link', reason: 'spam' });
    await h.settle();
    expect((await h.deps.db.select().from(userEvents).where(eq(userEvents.userId, a.user.id))).length).toBeGreaterThan(0);
    expect((await h.json('DELETE', '/api/me', { password: PASS })).status).toBe(200);
    await h.settle();
    expect(await h.deps.db.select().from(userEvents).where(eq(userEvents.userId, a.user.id))).toHaveLength(0);
    expect(await h.deps.db.select().from(reports)).toHaveLength(1);

    // со счётом: строка users остаётся псевдонимизированной, события всё равно стёрты
    h.logout();
    const b = await h.register('+998 91 222-33-44', 'other-pass-1');
    await h.deps.db.insert(invoices).values({ id: 'inv1', number: 'QR2-T-1', userId: b.user.id, plan: 'start', period: 'month', amount: 4_900_000, status: 'paid', provider: 'click', createdAt: nowSec(), paidAt: nowSec() });
    await h.json('POST', '/api/links', { url: 'https://example.uz/b', slug: 'b-link' });
    await h.settle();
    await h.deps.db.insert(userSegments).values({ userId: b.user.id, segment: 'hot', computedAt: nowSec() });
    expect((await h.json('DELETE', '/api/me', { password: 'other-pass-1' })).status).toBe(200);
    await h.settle();
    expect(await h.deps.db.select().from(users).where(eq(users.id, b.user.id))).toHaveLength(1);
    expect(await h.deps.db.select().from(userEvents).where(eq(userEvents.userId, b.user.id))).toHaveLength(0);
    expect(await h.deps.db.select().from(userSegments).where(eq(userSegments.userId, b.user.id))).toHaveLength(0);
  });

  it('cron: журнал админа хранится 3 года, события пользователей — 180 дней', async () => {
    const h = harness();
    const me = await h.register();
    const now = nowSec();
    await h.deps.db.insert(adminAudit).values([
      { adminId: 'a', ts: now - (3 * 365 + 2) * D, action: 'user.plan' },
      { adminId: 'a', ts: now - (3 * 365 - 5) * D, action: 'user.block' },
      { adminId: 'a', ts: now - D, action: 'user.unblock' },
    ]);
    await h.deps.db.insert(userEvents).values([
      { userId: me.user.id, ts: now - 181 * D, type: 'login' },
      { userId: me.user.id, ts: now - 179 * D, type: 'login' },
    ]);
    await h.settle();
    const r = await dailyCleanup(h.deps.db, now);
    expect(r.segments).toBe(1);
    expect((await h.deps.db.select().from(adminAudit)).map((x) => x.action).sort()).toEqual(['user.block', 'user.unblock']);
    const ev = await h.deps.db.select().from(userEvents).where(eq(userEvents.userId, me.user.id));
    expect(ev.every((e) => e.ts >= now - 180 * D)).toBe(true);
    expect(ev.some((e) => e.ts === now - 179 * D)).toBe(true);
  });
});

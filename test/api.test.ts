import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { harness, UA_IPHONE } from './harness';
import { authIdentities, clicks, invoices, links, reports, subscriptions, users } from '../src/server/db/schema';

describe('регистрация и вход', () => {
  it('регистрирует по телефону и паролю, ставит HttpOnly Secure SameSite=Lax cookie', async () => {
    const h = harness();
    const res = await h.req('POST', '/api/auth/register', { phone: '+998 90 123-45-67', password: 'secret-pass-1', name: 'Дилноза', consent: true });
    expect(res.status).toBe(201);
    const set = res.headers.get('set-cookie') || '';
    expect(set).toMatch(/qr2_sid=/);
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/Secure/i);
    expect(set).toMatch(/SameSite=Lax/i);
    const me = await h.json('GET', '/api/me');
    expect(me.status).toBe(200);
    expect(me.body.user.phone).toBe('998901234567');
    expect(me.body.user.plan).toBe('free');
    const row = await h.deps.db.select().from(users).where(eq(users.phone, '998901234567')).get();
    expect(row?.passwordHash).toMatch(/^pbkdf2-sha256\$100000\$/);
  });

  it('требует согласие и корректный телефон, не даёт занять телефон дважды', async () => {
    const h = harness();
    expect((await h.json('POST', '/api/auth/register', { phone: '+998 90 123-45-67', password: 'secret-pass-1', consent: false })).body.error).toBe('consent_required');
    expect((await h.json('POST', '/api/auth/register', { phone: '12345', password: 'secret-pass-1', consent: true })).body.error).toBe('phone_invalid');
    await h.register();
    h.logout();
    const dup = await h.json('POST', '/api/auth/register', { phone: '998901234567', password: 'other-pass-2', consent: true });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('phone_taken');
  });

  it('входит с верным паролем, отказывает с неверным, выходит', async () => {
    const h = harness();
    await h.register();
    h.logout();
    const bad = await h.json('POST', '/api/auth/login', { phone: '+998901234567', password: 'wrong-password' });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toBe('bad_credentials');
    const ok = await h.json('POST', '/api/auth/login', { phone: '+998901234567', password: 'secret-pass-1' });
    expect(ok.status).toBe(200);
    expect((await h.json('GET', '/api/me')).status).toBe(200);
    await h.json('POST', '/api/auth/logout');
    expect((await h.json('GET', '/api/me')).status).toBe(401);
  });

  it('ограничивает перебор пароля (429)', async () => {
    const h = harness();
    await h.register();
    h.logout();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await h.json('POST', '/api/auth/login', { phone: '+998901234567', password: 'wrong-' + i })).status);
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('отклоняет мутирующий запрос с чужого Origin', async () => {
    const h = harness();
    const r = await h.json('POST', '/api/auth/register', { phone: '+998901234567', password: 'secret-pass-1', consent: true }, { origin: 'https://evil.example' });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('bad_origin');
  });
});

describe('ссылки', () => {
  it('создаёт ссылку только после входа', async () => {
    const h = harness();
    const anon = await h.json('POST', '/api/links', { url: 'https://example.uz' });
    expect(anon.status).toBe(401);
    await h.register();
    const r = await h.json('POST', '/api/links', { url: 'example.uz/page?x=1', title: 'Пример' });
    expect(r.status).toBe(201);
    expect(r.body.url).toBe('https://example.uz/page?x=1');
    expect(r.body.slug).toMatch(/^[a-z2-9]{6}$/);
    expect(r.body.shortUrl).toBe(`https://qr2.uz/${r.body.slug}`);
    const list = await h.json('GET', '/api/links');
    expect(list.body.total).toBe(1);
  });

  it('проверяет адрес: только http/https, без петель на qr2.uz', async () => {
    const h = harness();
    await h.register();
    expect((await h.json('POST', '/api/links', { url: 'javascript:alert(1)' })).body.error).toBe('url_scheme');
    expect((await h.json('POST', '/api/links', { url: 'ftp://example.uz/file' })).body.error).toBe('url_scheme');
    expect((await h.json('POST', '/api/links', { url: 'https://qr2.uz/abc' })).body.error).toBe('url_loop');
    expect((await h.json('POST', '/api/links', { url: 'https://www.qr2.uz/abc' })).body.error).toBe('url_loop');
    expect((await h.json('POST', '/api/links', { url: 'http://localhost:8080' })).body.error).toBe('url_local');
  });

  it('свой слаг: конфликт 409 (без учёта регистра), зарезервированные и короткие — 422', async () => {
    const h = harness();
    await h.register();
    const a = await h.json('POST', '/api/links', { url: 'https://bahor.uz/menu.pdf', slug: 'menu-cafe' });
    expect(a.status).toBe(201);
    expect(a.body.slug).toBe('menu-cafe');
    const dup = await h.json('POST', '/api/links', { url: 'https://other.uz', slug: 'Menu-Cafe' });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('slug_taken');
    expect((await h.json('POST', '/api/links', { url: 'https://other.uz', slug: 'login' })).body.error).toBe('slug_reserved');
    expect((await h.json('POST', '/api/links', { url: 'https://other.uz', slug: 'app' })).body.error).toBe('slug_reserved');
    expect((await h.json('POST', '/api/links', { url: 'https://other.uz', slug: 'ab' })).body.error).toBe('slug_short');
    expect((await h.json('POST', '/api/links', { url: 'https://other.uz', slug: 'меню' })).body.error).toBe('slug_chars');
    const check = await h.json('GET', '/api/links/check-slug?slug=menu-cafe');
    expect(check.body).toEqual({ ok: false, problem: 'taken' });
    expect((await h.json('GET', '/api/links/check-slug?slug=free-slug')).body).toEqual({ ok: true, problem: null });
  });

  it('лимит тарифа: на бесплатном 20 ссылок в месяц, 21-я — 402', async () => {
    const h = harness();
    await h.register();
    for (let i = 0; i < 20; i++) {
      const r = await h.json('POST', '/api/links', { url: `https://example.uz/${i}` });
      expect(r.status).toBe(201);
    }
    const over = await h.json('POST', '/api/links', { url: 'https://example.uz/over' });
    expect(over.status).toBe(402);
    expect(over.body).toEqual({ error: 'limit_links', limit: 20 });
  });

  it('пароль и срок жизни на бесплатном тарифе недоступны (402), на «Старт» — работают', async () => {
    const h = harness();
    const me = await h.register();
    const r = await h.json('POST', '/api/links', { url: 'https://example.uz', password: 'p' });
    expect(r.status).toBe(402);
    expect(r.body.feature).toBe('expiry_password');
    await h.deps.db.update(users).set({ plan: 'start' }).where(eq(users.id, me.user.id));
    const ok = await h.json('POST', '/api/links', { url: 'https://example.uz', password: 'p', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
    expect(ok.status).toBe(201);
    expect(ok.body.hasPassword).toBe(true);
  });

  it('владелец видит только свои ссылки', async () => {
    const h = harness();
    await h.register('+998901111111');
    const a = await h.json('POST', '/api/links', { url: 'https://example.uz' });
    h.logout();
    await h.register('+998902222222');
    expect((await h.json('GET', `/api/links/${a.body.id}`)).status).toBe(404);
    expect((await h.json('DELETE', `/api/links/${a.body.id}`)).status).toBe(404);
  });
});

describe('редирект и статистика', () => {
  it('302 на адрес назначения, клик пишется без сырого IP и виден в статистике', async () => {
    const h = harness();
    await h.register();
    const link = (await h.json('POST', '/api/links', { url: 'https://dilnoza-shop.uz/katalog', slug: 'sale-dec' })).body;
    h.setGeo({ country: 'UZ', regionCode: 'SA' });
    const res = await h.req('GET', '/sale-dec', undefined, { 'user-agent': UA_IPHONE, referer: 'https://www.instagram.com/p/xyz?utm=1', 'x-test-ip': '198.51.100.23' });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://dilnoza-shop.uz/katalog');
    expect(res.headers.get('cache-control')).toMatch(/no-store/);
    await h.settle();
    const rows = await h.deps.db.select().from(clicks);
    expect(rows).toHaveLength(1);
    const c = rows[0];
    expect(c.region).toBe('sa');
    expect(c.device).toBe('mobile');
    expect(c.os).toBe('ios');
    expect(c.browser).toBe('safari');
    expect(c.referrer).toBe('instagram.com');
    expect(c.source).toBe('link');
    expect(JSON.stringify(c)).not.toContain('198.51.100.23');
    const st = await h.json('GET', `/api/links/${link.id}/stats?days=7`);
    expect(st.status).toBe(200);
    expect(st.body.totals.clicks).toBe(1);
    expect(st.body.totals.unique).toBe(1);
    expect(st.body.regions).toEqual([{ key: 'sa', count: 1 }]);
    expect(st.body.series).toHaveLength(7);
    expect(st.body.series[6].clicks).toBe(1);
  });

  it('QR-скан помечается отдельно, слаг без учёта регистра, HEAD не считается, боты не считаются', async () => {
    const h = harness();
    await h.register();
    const link = (await h.json('POST', '/api/links', { url: 'https://bahor.uz/menu', slug: 'menu-cafe' })).body;
    h.setGeo({ country: 'KZ', regionCode: 'ALA' });
    expect((await h.req('GET', '/MENU-CAFE?qr', undefined, { 'user-agent': UA_IPHONE })).status).toBe(302);
    expect((await h.req('HEAD', '/menu-cafe', undefined, { 'user-agent': UA_IPHONE })).status).toBe(302);
    expect((await h.req('GET', '/menu-cafe', undefined, { 'user-agent': 'TelegramBot (like TwitterBot)' })).status).toBe(302);
    await h.settle();
    const st = await h.json('GET', `/api/links/${link.id}/stats?days=7`);
    expect(st.body.totals.clicks).toBe(1);
    expect(st.body.totals.scans).toBe(1);
    expect(st.body.regions).toEqual([{ key: 'abroad', count: 1 }]);
    expect(st.body.countries).toEqual([{ key: 'KZ', count: 1 }]);
  });

  it('несуществующий слаг — заглушка 404, зарезервированный путь — не редиректор', async () => {
    const h = harness();
    const res = await h.req('GET', '/nope-nope');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('"kind":"notfound"');
    const app = await h.req('GET', '/login');
    expect(app.status).toBe(200);
    expect(await app.text()).not.toContain('__QR2_STUB__');
  });

  it('истёкшая ссылка — 410 с заглушкой, клик не пишется', async () => {
    const h = harness();
    const me = await h.register();
    await h.deps.db.update(users).set({ plan: 'start' }).where(eq(users.id, me.user.id));
    const link = (await h.json('POST', '/api/links', { url: 'https://example.uz', slug: 'old-promo', expiresAt: Math.floor(Date.now() / 1000) + 60 })).body;
    const { links } = await import('../src/server/db/schema');
    await h.deps.db.update(links).set({ expiresAt: Math.floor(Date.now() / 1000) - 1 }).where(eq(links.id, link.id));
    const res = await h.req('GET', '/old-promo', undefined, { 'user-agent': UA_IPHONE });
    expect(res.status).toBe(410);
    expect(await res.text()).toContain('"kind":"expired"');
    await h.settle();
    expect(await h.deps.db.select().from(clicks)).toHaveLength(0);
  });

  it('ссылка с паролем: заглушка 401, неверный пароль — 403, верный — адрес и клик', async () => {
    const h = harness();
    const me = await h.register();
    await h.deps.db.update(users).set({ plan: 'start' }).where(eq(users.id, me.user.id));
    const link = (await h.json('POST', '/api/links', { url: 'https://secret.uz/doc', slug: 'secret-doc', password: 'open-sesame' })).body;
    const stub = await h.req('GET', '/secret-doc', undefined, { 'user-agent': UA_IPHONE });
    expect(stub.status).toBe(401);
    expect(await stub.text()).toContain('"kind":"password"');
    expect(stub.headers.get('location')).toBeNull();
    const bad = await h.json('POST', '/api/r/secret-doc/unlock', { password: 'nope' }, { 'user-agent': UA_IPHONE });
    expect(bad.status).toBe(403);
    const ok = await h.json('POST', '/api/r/secret-doc/unlock', { password: 'open-sesame' }, { 'user-agent': UA_IPHONE });
    expect(ok.status).toBe(200);
    expect(ok.body.url).toBe('https://secret.uz/doc');
    await h.settle();
    const st = await h.json('GET', `/api/links/${link.id}/stats?days=7`);
    expect(st.body.totals.clicks).toBe(1);
  });

  it('заблокированная админом ссылка — 451 с заглушкой; жалоба сохраняется', async () => {
    const h = harness();
    const me = await h.register();
    await h.json('POST', '/api/links', { url: 'https://phish.example', slug: 'bad-link' });
    expect((await h.json('POST', '/api/report', { slug: 'bad-link', reason: 'phishing', text: 'fake bank' })).status).toBe(201);
    // на сайте API админки нет вовсе (оно на root.qr2.uz) — даже у админа
    expect((await h.json('POST', '/api/admin/links/bad-link/block', { reason: 'phishing' })).status).toBe(404);
    await h.deps.db.update(users).set({ isAdmin: true }).where(eq(users.id, me.user.id));
    expect((await h.json('GET', '/api/admin/reports')).status).toBe(404);
    expect(await h.deps.db.select().from(reports)).toHaveLength(1);
    await h.deps.db.update(links).set({ blocked: true, blockedReason: 'phishing' }).where(eq(links.slug, 'bad-link'));
    const res = await h.req('GET', '/bad-link');
    expect(res.status).toBe(451);
    expect(await res.text()).toContain('"kind":"blocked"');
  });
});

describe('аккаунт и оплата', () => {
  it('удаление аккаунта стирает ссылки и клики', async () => {
    const h = harness();
    await h.register();
    await h.json('POST', '/api/links', { url: 'https://example.uz', slug: 'to-delete' });
    await h.req('GET', '/to-delete', undefined, { 'user-agent': UA_IPHONE });
    await h.settle();
    expect(await h.deps.db.select().from(clicks)).toHaveLength(1);
    expect((await h.json('DELETE', '/api/me', { password: 'wrong' })).status).toBe(403);
    expect((await h.json('DELETE', '/api/me', { password: 'secret-pass-1' })).status).toBe(200);
    expect(await h.deps.db.select().from(clicks)).toHaveLength(0);
    expect(await h.deps.db.select().from(users)).toHaveLength(0);
    expect((await h.req('GET', '/to-delete')).status).toBe(404);
  });

  it('язык профиля: PATCH /api/me сохраняет uz/ru, мусор сводится к ru', async () => {
    const h = harness();
    await h.register();
    expect((await h.json('PATCH', '/api/me', { lang: 'uz' })).body.user.lang).toBe('uz');
    expect((await h.json('GET', '/api/me')).body.user.lang).toBe('uz');
    expect((await h.json('PATCH', '/api/me', { lang: 'xx' })).body.user.lang).toBe('ru');
  });

  it('удаление аккаунта со счетами: счета и подписки остаются 5 лет, пользователь псевдонимизирован', async () => {
    const h = harness();
    const me = await h.register();
    const uid = me.user.id as string;
    await h.json('PATCH', '/api/me', { email: 'boss@firma.uz', company: 'ООО Фирма' });
    const now = Math.floor(Date.now() / 1000);
    await h.deps.db.insert(invoices).values({ id: 'inv1', number: 'QR2-2026-INV1', userId: uid, plan: 'start', period: 'month', amount: 9_900_000, status: 'paid', provider: 'payme', createdAt: now, paidAt: now });
    await h.deps.db.insert(subscriptions).values({ id: 'sub1', userId: uid, plan: 'start', period: 'month', status: 'active', currentPeriodEnd: now + 30 * 86400, createdAt: now });
    await h.deps.db.update(users).set({ plan: 'start', planUntil: now + 30 * 86400 }).where(eq(users.id, uid));
    await h.json('POST', '/api/links', { url: 'https://example.uz', slug: 'paid-del' });

    expect((await h.json('DELETE', '/api/me', { password: 'secret-pass-1' })).status).toBe(200);
    expect(await h.deps.db.select().from(invoices)).toHaveLength(1);
    const subs = await h.deps.db.select().from(subscriptions);
    expect(subs).toHaveLength(1);
    expect(subs[0]!.status).toBe('cancelled');
    const u = await h.deps.db.select().from(users).where(eq(users.id, uid)).get();
    expect(u).toMatchObject({ phone: null, email: null, name: '', company: '', passwordHash: null, plan: 'free', planUntil: null });
    expect(await h.deps.db.select().from(authIdentities).where(eq(authIdentities.userId, uid))).toHaveLength(0);
    expect((await h.req('GET', '/paid-del')).status).toBe(404);
    expect((await h.json('GET', '/api/me')).status).toBe(401);
    // войти в псевдонимизированный аккаунт нельзя, номер свободен для новой регистрации
    expect((await h.json('POST', '/api/auth/login', { phone: '+998901234567', password: 'secret-pass-1' })).status).toBe(401);
    const again = await h.register();
    expect(again.user.id).not.toBe(uid);
  });

  it('без ключей платёжных систем оплата честно недоступна и тариф не меняется', async () => {
    const h = harness();
    await h.register();
    const r = await h.json('POST', '/api/billing/checkout', { plan: 'start', period: 'month', provider: 'payme' });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('payments_unavailable');
    const b = await h.json('GET', '/api/billing');
    expect(b.body.plan).toBe('free');
    expect(b.body.invoices).toEqual([]);
    expect(b.body.providers).toEqual({ click: false, payme: false, uzum: false });
  });
});

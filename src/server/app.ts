import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ApiError, type AppEnv } from './http';
import { sessionMiddleware } from './lib/session';
import account from './routes/account';
import authRoutes from './routes/auth';
import linksRoutes from './routes/links';
import stats from './routes/stats';
import redirect, { handleRedirect, isSlugPath } from './routes/redirect';
import billing from './routes/billing';
import admin from './routes/admin';
import bio from './routes/bio';
import mfa from './routes/mfa';
import { PLANS, limitsForJson } from '../shared/plans';
import { isAdminHost, isBot, NOINDEX } from './lib/host';
import { stubPage } from './routes/redirect';
import { eq } from 'drizzle-orm';
import { users } from './db/schema';
import { fetchAvatar, safeAvatarUrl } from './lib/avatar';

const ROBOTS_ADMIN = 'User-agent: *\nDisallow: /\n';

/**
 * Приложение целиком. Сайт (qr2.uz): API под /api, короткие ссылки в корне, остальное — статика SPA.
 * Админка (ADMIN_HOST, root.qr2.uz): только /api/admin/* и своя сборка фронта (dist/_root), без редиректора;
 * на сайте /admin и /api/admin/* — 404.
 */
export function createApp() {
  const app = new Hono<AppEnv>();
  const api = new Hono<AppEnv>();

  // Хост админки: боты — сразу 403 без рендера; на всех ответах — запрет индексации и кэша.
  app.use('*', async (c, next) => {
    const admin = isAdminHost(c.env, c.req.raw);
    c.set('admin', admin);
    if (!admin) return next();
    if (isBot(c.env, c.req.raw)) {
      return new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': NOINDEX, 'cache-control': 'no-store' } });
    }
    await next();
    const res = new Response(c.res.body, c.res);
    res.headers.set('x-robots-tag', NOINDEX);
    res.headers.set('cache-control', 'no-store');
    res.headers.set('x-frame-options', 'DENY');
    res.headers.set('x-content-type-options', 'nosniff');
    res.headers.set('referrer-policy', 'no-referrer');
    c.res = res;
  });

  // www.qr2.uz → qr2.uz
  app.use('*', async (c, next) => {
    const url = new URL(c.req.url);
    if (!c.get('admin') && url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return c.redirect(url.toString(), 301);
    }
    await next();
  });

  // Мутирующие запросы с чужого Origin отклоняем (вдобавок к SameSite=Lax).
  api.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const origin = c.req.header('origin');
      if (origin && new URL(origin).host !== new URL(c.req.url).host) throw new ApiError(403, 'bad_origin');
    }
    await next();
    c.header('cache-control', 'no-store');
  });
  // API админки — только на её хосте, API сайта — только на сайте
  api.use('*', async (c, next) => {
    const adminPath = c.req.path === '/api/admin' || c.req.path.startsWith('/api/admin/');
    if (adminPath !== c.get('admin')) throw new ApiError(404, 'not_found');
    await next();
  });
  api.use('*', sessionMiddleware);

  api.get('/config', (c) =>
    c.json({
      auth: { phonePassword: true, sms: !!c.env.authProviders.sms, telegram: !!c.env.authProviders.telegram, google: !!c.env.authProviders.google, email: !!c.env.mail },
      payments: { click: !!c.env.payments.click, payme: !!c.env.payments.payme, uzum: !!c.env.payments.uzum },
      plans: Object.values(PLANS).map((p) => ({ id: p.id, priceMonth: p.priceMonth, priceYearMonthly: p.priceYearMonthly, limits: limitsForJson(p.limits) })),
      shortHost: c.env.selfHosts[0],
    }),
  );
  api.route('/', account);
  api.route('/', authRoutes);
  api.route('/', mfa);
  api.route('/', linksRoutes);
  api.route('/', stats);
  api.route('/', redirect);
  api.route('/', billing);
  api.route('/', admin);
  api.route('/', bio);
  api.all('*', () => { throw new ApiError(404, 'not_found'); });

  // Фото профиля (Telegram / Google) — прокси с кэшем, на обоих хостах. Только с сессией: на сайте — своё фото,
  // в админке — любое (для админа). Нет пользователя, нет фото или чужое — одинаково 404. Id случайные, но и по ним не отдаём.
  app.get('/api/avatar/:id', sessionMiddleware, async (c) => {
    const me = c.get('user');
    const id = c.req.param('id');
    if (!me || (c.get('admin') ? !me.isAdmin : me.id !== id)) throw new ApiError(404, 'not_found');
    const row = me.id === id ? me : await c.env.db.select().from(users).where(eq(users.id, id)).get();
    const url = row?.avatarUrl ? safeAvatarUrl(row.avatarUrl) : null;
    const res = url ? await fetchAvatar(c.env.fetch, id, url) : null;
    if (!res) throw new ApiError(404, 'not_found');
    return new Response(res.body, { headers: { 'content-type': res.headers.get('content-type') || 'image/jpeg', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } });
  });

  app.route('/api', api);

  app.on(['GET', 'HEAD'], '*', async (c) => {
    const url = new URL(c.req.url);
    if (c.get('admin')) {
      if (url.pathname === '/robots.txt') return c.text(ROBOTS_ADMIN);
      if (!c.env.assets) return c.text('not found', 404);
      // своя сборка админки: /_root/assets/*, иконки — общие; любой другой путь — SPA админки
      // (/_root/admin — это dist/_root/admin.html: Workers Assets отдают .html без расширения)
      const asset = url.pathname.startsWith('/_root/assets/') || /^\/favicon[\w.-]*$/.test(url.pathname);
      const res = await c.env.assets.fetch(asset ? c.req.raw : new Request(new URL('/_root/admin', url), { headers: c.req.raw.headers }));
      // нет такого чанка (старая сборка) — 404, а не HTML админки под видом JS
      if (asset && (res.headers.get('content-type') || '').includes('text/html')) return c.text('not found', 404);
      return new Response(res.body, res);
    }
    // на сайте админки нет: /admin, /_root — как несуществующая ссылка
    if (/^\/(admin|_root)(\/|\.|$)/i.test(url.pathname)) return stubPage(c.env, c.req.raw, 'notfound', url.pathname.slice(1), 404);
    const slug = isSlugPath(url.pathname);
    if (slug) return handleRedirect(c.env, c.req.raw, slug);
    if (!c.env.assets) return c.text('not found', 404);
    const res = await c.env.assets.fetch(c.req.raw);
    const out = new Response(res.body, res);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
    if ((out.headers.get('content-type') || '').includes('text/html')) {
      out.headers.set('x-frame-options', 'DENY');
      out.headers.set('cache-control', 'no-cache');
    }
    return out;
  });

  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: err.code, ...err.extra }, err.status);
    if (err instanceof HTTPException) return err.getResponse();
    console.error('unhandled', c.req.method, new URL(c.req.url).pathname, err);
    return c.json({ error: 'internal' }, 500);
  });
  return app;
}

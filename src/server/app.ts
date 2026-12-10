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
import { PLANS, limitsForJson } from '../shared/plans';

/** Приложение целиком: API под /api, короткие ссылки в корне, остальное — статика SPA. */
export function createApp() {
  const app = new Hono<AppEnv>();
  const api = new Hono<AppEnv>();

  // www.qr2.uz → qr2.uz
  app.use('*', async (c, next) => {
    const url = new URL(c.req.url);
    if (url.hostname.startsWith('www.')) {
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
  api.route('/', linksRoutes);
  api.route('/', stats);
  api.route('/', redirect);
  api.route('/', billing);
  api.route('/', admin);
  api.route('/', bio);
  api.all('*', () => { throw new ApiError(404, 'not_found'); });

  app.route('/api', api);

  app.on(['GET', 'HEAD'], '*', async (c) => {
    const url = new URL(c.req.url);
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

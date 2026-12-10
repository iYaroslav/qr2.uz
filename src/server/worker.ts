// Точка входа Cloudflare Worker: собирает Deps из биндингов. Вся CF-специфика — только здесь.
import { drizzle } from 'drizzle-orm/d1';
import { lt } from 'drizzle-orm';
import * as schema from './db/schema';
import { createApp } from './app';
import type { Deps } from './deps';
import { NO_AUTH_PROVIDERS } from './auth-providers';
import { clicks, rateLimits, sessions } from './db/schema';
import { nowSec } from './lib/time';

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  HASH_SECRET: string;
  SHORT_HOST: string;
  EXTRA_HOSTS?: string;
}

const app = createApp();

function deps(env: Env, ctx: ExecutionContext): Deps {
  if (!env.HASH_SECRET) throw new Error('HASH_SECRET is not set (wrangler secret put HASH_SECRET)');
  return {
    db: drizzle(env.DB, { schema }),
    hashSecret: env.HASH_SECRET,
    selfHosts: [env.SHORT_HOST, ...(env.EXTRA_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean)],
    assets: env.ASSETS,
    geo: (req) => {
      const cf = (req as Request & { cf?: IncomingRequestCfProperties }).cf;
      return { country: (cf?.country as string | undefined) ?? null, regionCode: cf?.regionCode ?? null };
    },
    clientIp: (req) => req.headers.get('cf-connecting-ip') || '',
    defer: (p) => ctx.waitUntil(p),
    payments: {},
    authProviders: NO_AUTH_PROVIDERS,
    secureCookies: true,
  };
}

export default {
  fetch(req: Request, env: Env, ctx: ExecutionContext) {
    return app.fetch(req, deps(env, ctx), ctx);
  },
  // Раз в сутки: чистка просроченных сессий и окон rate limit.
  async scheduled(_ev: ScheduledController, env: Env) {
    const db = drizzle(env.DB, { schema });
    const now = nowSec();
    await db.delete(sessions).where(lt(sessions.expiresAt, now));
    await db.delete(rateLimits).where(lt(rateLimits.window, now - 86400));
    // максимальная глубина истории — 2 года (тариф «Про»)
    await db.delete(clicks).where(lt(clicks.ts, now - 731 * 86400));
  },
} satisfies ExportedHandler<Env>;

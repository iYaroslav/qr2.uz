// Точка входа Cloudflare Worker: собирает Deps из биндингов. Вся CF-специфика — только здесь.
import { drizzle } from 'drizzle-orm/d1';
import { lt } from 'drizzle-orm';
import * as schema from './db/schema';
import { createApp } from './app';
import type { Deps } from './deps';
import { logMailSender, resendMailSender, type AuthProviders, type MailSender } from './auth-providers';
import { clicks, emailTokens, rateLimits, sessions, userEvents } from './db/schema';
import { EVENTS_KEEP_DAYS } from './lib/events';
import { recomputeSegments } from './lib/segments';
import { nowSec } from './lib/time';

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  HASH_SECRET: string;
  SHORT_HOST: string;
  EXTRA_HOSTS?: string;
  /** Публичный адрес сайта; по умолчанию https://SHORT_HOST. Локально: http://localhost:5194 (через --var). */
  PUBLIC_ORIGIN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_BOT_NAME?: string;
  RESEND_API_KEY?: string;
  /** Только для локальной разработки: письма не отправляются, ссылка входа пишется в лог. */
  DEV_MAIL_LOG?: string;
  /** Хост админки (прод — root.qr2.uz, локально — root.localhost). Пусто — админка выключена. */
  ADMIN_HOST?: string;
  /** Ключ AES-GCM для секретов 2FA: 32 байта base64 (wrangler secret put ADMIN_TOTP_KEY). */
  ADMIN_TOTP_KEY?: string;
  /** Только локально: доверять x-qr2-host от vite-прокси (wrangler dev переписывает Host). */
  DEV_HOST_HEADER?: string;
}

/** Фиксированный ключ только для локальной разработки по http (на https без ADMIN_TOTP_KEY 2FA недоступна). */
const DEV_TOTP_KEY = 'ZGV2LW9ubHktcXIyLWFkbWluLXRvdHAta2V5LTMyYnk';

const fetchFn: typeof fetch = (input, init) => fetch(input, init);

function authProviders(env: Env): AuthProviders {
  return {
    sms: null,
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null,
    telegram: env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_NAME ? { botToken: env.TELEGRAM_BOT_TOKEN, botName: env.TELEGRAM_BOT_NAME } : null,
  };
}

function mailSender(env: Env): MailSender | null {
  if (env.RESEND_API_KEY) return resendMailSender(env.RESEND_API_KEY, fetchFn);
  return env.DEV_MAIL_LOG === '1' ? logMailSender() : null;
}

const app = createApp();

function deps(env: Env, ctx: ExecutionContext): Deps {
  if (!env.HASH_SECRET) throw new Error('HASH_SECRET is not set (wrangler secret put HASH_SECRET)');
  const publicOrigin = (env.PUBLIC_ORIGIN || `https://${env.SHORT_HOST}`).replace(/\/+$/, '');
  const secureCookies = publicOrigin.startsWith('https:');
  const adminHost = (env.ADMIN_HOST || '').trim().toLowerCase() || null;
  return {
    db: drizzle(env.DB, { schema }),
    hashSecret: env.HASH_SECRET,
    selfHosts: [env.SHORT_HOST, ...(env.EXTRA_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean), ...(adminHost ? [adminHost] : [])],
    assets: env.ASSETS,
    geo: (req) => {
      const cf = (req as Request & { cf?: IncomingRequestCfProperties }).cf;
      return { country: (cf?.country as string | undefined) ?? null, regionCode: cf?.regionCode ?? null };
    },
    clientIp: (req) => req.headers.get('cf-connecting-ip') || '',
    defer: (p) => ctx.waitUntil(p),
    payments: {},
    authProviders: authProviders(env),
    mail: mailSender(env),
    fetch: fetchFn,
    publicOrigin,
    secureCookies,
    adminHost,
    adminTotpKey: env.ADMIN_TOTP_KEY || (secureCookies ? null : DEV_TOTP_KEY),
    verifiedBot: (req) => {
      const cf = (req as Request & { cf?: { botManagement?: { verifiedBot?: boolean } } }).cf;
      return cf?.botManagement?.verifiedBot === true;
    },
    devHostHeader: !secureCookies && env.DEV_HOST_HEADER === '1',
  };
}

export default {
  fetch(req: Request, env: Env, ctx: ExecutionContext) {
    return app.fetch(req, deps(env, ctx), ctx);
  },
  // Раз в сутки: чистка просроченных сессий, ссылок входа, окон rate limit, старых событий; пересчёт сегментов.
  async scheduled(_ev: ScheduledController, env: Env) {
    const db = drizzle(env.DB, { schema });
    const now = nowSec();
    await db.delete(sessions).where(lt(sessions.expiresAt, now));
    await db.delete(emailTokens).where(lt(emailTokens.expiresAt, now - 86400));
    await db.delete(rateLimits).where(lt(rateLimits.window, now - 86400));
    // максимальная глубина истории — 2 года (тариф «Про»)
    await db.delete(clicks).where(lt(clicks.ts, now - 731 * 86400));
    await db.delete(userEvents).where(lt(userEvents.ts, now - EVENTS_KEEP_DAYS * 86400));
    console.log('segments recomputed', await recomputeSegments(db, now));
  },
} satisfies ExportedHandler<Env>;

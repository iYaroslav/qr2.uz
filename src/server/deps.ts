// Всё платформенное — за этим интерфейсом. Worker (src/server/worker.ts) собирает Deps из
// Cloudflare-биндингов; при переносе на VPS — свой сборщик для Node (better-sqlite3/PostgreSQL,
// статика с диска, гео из локальной базы).
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type * as schema from './db/schema';
import type { PaymentProvider } from './payments';
import type { AuthProviders, MailSender } from './auth-providers';

export type DB = DrizzleD1Database<typeof schema>;

export interface Geo { country: string | null; regionCode: string | null }

export interface Deps {
  db: DB;
  /** Секрет для HMAC (rate limit ключи, хеш посетителя). Обязателен. */
  hashSecret: string;
  /** Хосты сервиса: ссылки на них запрещены (петли). Первый — публичный хост коротких ссылок. */
  selfHosts: string[];
  /** Отдача статики (SPA). Отсутствует в API-тестах. */
  assets: { fetch(req: Request): Promise<Response> } | null;
  geo(req: Request): Geo;
  clientIp(req: Request): string;
  /** Фоновая работа после ответа (waitUntil). */
  defer(p: Promise<unknown>): void;
  payments: Partial<Record<'click' | 'payme' | 'uzum', PaymentProvider>>;
  authProviders: AuthProviders;
  /** Отправка писем (ссылка входа). null — вход по почте выключен. */
  mail: MailSender | null;
  /** Исходящие HTTP-запросы (Google OAuth, Resend). В тестах — мок. */
  fetch: typeof fetch;
  /** Публичный адрес сайта без «/» в конце (https://qr2.uz): redirect_uri, ссылки в письмах. */
  publicOrigin: string;
  /** Secure-флаг cookie (false только для локальной разработки по http). */
  secureCookies: boolean;
  /** Хост админки (root.qr2.uz); null — админка выключена. */
  adminHost: string | null;
  /** Ключ шифрования секретов 2FA (32 байта base64, ADMIN_TOTP_KEY); null — настройка 2FA недоступна (503). */
  adminTotpKey: string | null;
  /** Платформа пометила запрос как проверенного бота (Cloudflare: cf.botManagement.verifiedBot). */
  verifiedBot(req: Request): boolean;
  /** Только локально: доверять заголовку x-qr2-host (wrangler dev переписывает Host). */
  devHostHeader: boolean;
}

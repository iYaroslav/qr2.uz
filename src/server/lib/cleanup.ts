// Ежедневная задача (cron в worker.ts): сроки хранения и пересчёт сегментов. Отдельно от worker.ts — чтобы тестировать.
import { lt } from 'drizzle-orm';
import { adminAudit, clicks, emailTokens, rateLimits, sessions, userEvents } from '../db/schema';
import { EVENTS_KEEP_DAYS } from './events';
import { recomputeSegments } from './segments';
import type { DB } from '../deps';

const DAY = 86400;
/** Клики — 2 года (максимальная глубина статистики, тариф «Про»). */
export const CLICKS_KEEP_DAYS = 731;
/** Журнал действий админа — 3 года. */
export const AUDIT_KEEP_DAYS = 3 * 365 + 1;

export async function dailyCleanup(db: DB, now: number): Promise<{ segments: number }> {
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  await db.delete(emailTokens).where(lt(emailTokens.expiresAt, now - DAY));
  await db.delete(rateLimits).where(lt(rateLimits.window, now - DAY));
  await db.delete(clicks).where(lt(clicks.ts, now - CLICKS_KEEP_DAYS * DAY));
  await db.delete(userEvents).where(lt(userEvents.ts, now - EVENTS_KEEP_DAYS * DAY));
  await db.delete(adminAudit).where(lt(adminAudit.ts, now - AUDIT_KEEP_DAYS * DAY));
  return { segments: await recomputeSegments(db, now) };
}

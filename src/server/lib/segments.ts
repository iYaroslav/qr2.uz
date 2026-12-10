// Сегменты активности пользователей — для точечных акций и бонусов.
// Все правила и пороги — здесь. Пересчёт раз в сутки (cron в worker.ts) и кнопкой в админке;
// список пользователей читает готовую таблицу user_segments, тяжёлых запросов при открытии нет.
//
// «Активность» = последний вход/запрос из кабинета (users.last_seen_at) или событие из user_events
// (вход, создание и правка ссылок, публикация bio, оплата). Переходы по ссылкам считаются отдельно:
// ссылки могут работать и приносить переходы, даже если владелец давно не заходил.
import { gte, inArray, max, or, sql } from 'drizzle-orm';
import { clicks, links, userEvents, userSegments, users } from '../db/schema';
import { PLANS, isPlanId } from '../../shared/plans';
import { monthStart } from './time';
import type { DB } from '../deps';

export type Segment = 'new' | 'hot' | 'warm' | 'cooling' | 'sleeping' | 'churned';
export const SEGMENTS: Segment[] = ['new', 'hot', 'warm', 'cooling', 'sleeping', 'churned'];

const DAY = 86400;
/** «Новый»: зарегистрирован меньше NEW_DAYS дней назад. */
export const NEW_DAYS = 7;
/** «Горячий»: активность в кабинете за последние HOT_DAYS дней… */
export const HOT_DAYS = 7;
/** …или переходы растут: за 30 дней не меньше HOT_CLICKS и больше прошлых 30 дней в GROWTH раз. */
export const HOT_CLICKS = 100;
export const GROWTH = 1.2;
/** «Тёплый»: активность 8–WARM_DAYS дней назад, или ссылки живые (за 30 дней ≥ WARM_CLICKS переходов). */
export const WARM_DAYS = 30;
export const WARM_CLICKS = 30;
/** «Остывает»: 31–COOLING_DAYS дней тишины, или переходы упали вдвое (FALL) при базе ≥ WARM_CLICKS. */
export const COOLING_DAYS = 60;
export const FALL = 0.5;
/** «Спящий»: больше COOLING_DAYS дней без активности, ссылки почти без переходов (< WARM_CLICKS за 30 дней). */
/** «Ушёл»: больше CHURN_DAYS дней без активности и тариф бесплатный или истёк. */
export const CHURN_DAYS = 120;
/** Признак «тариф скоро истекает»: платный, до конца ≤ EXPIRING_DAYS дней. */
export const EXPIRING_DAYS = 7;
/** Признак «упёрся в лимит»: использовано ≥ LIMIT_SHARE лимита ссылок или QR за месяц — кандидат на апгрейд. */
export const LIMIT_SHARE = 0.9;

export interface SegmentInput {
  createdAt: number;
  /** последняя активность (вход, запрос из кабинета, событие); null — ни разу */
  lastActiveAt: number | null;
  clicks30: number;
  clicksPrev30: number;
  paying: boolean;
}

/** Порядок проверок важен: новый → ушёл → горячий → тёплый → остывает → спящий. */
export function segmentOf(u: SegmentInput, now: number): Segment {
  const idle = (now - (u.lastActiveAt ?? u.createdAt)) / DAY; // дней без активности
  const growing = u.clicks30 >= HOT_CLICKS && u.clicks30 > u.clicksPrev30 * GROWTH;
  const falling = u.clicksPrev30 >= WARM_CLICKS && u.clicks30 < u.clicksPrev30 * FALL;
  if (now - u.createdAt < NEW_DAYS * DAY) return 'new';
  if (idle > CHURN_DAYS && !u.paying && u.clicks30 < WARM_CLICKS) return 'churned';
  if (idle <= HOT_DAYS || growing) return 'hot';
  if (falling && idle <= COOLING_DAYS) return 'cooling';
  if (idle <= WARM_DAYS || u.clicks30 >= WARM_CLICKS) return 'warm';
  if (idle <= COOLING_DAYS) return 'cooling';
  return 'sleeping';
}

export interface Flags { paying: boolean; expiring: boolean; atLimit: boolean }

export function flagsOf(u: { plan: string; planUntil: number | null; linksMonth: number; qrMonth: number }, now: number): Flags {
  const plan = isPlanId(u.plan) ? u.plan : 'free';
  const paying = plan !== 'free' && (u.planUntil === null || u.planUntil > now);
  const eff = paying ? plan : 'free';
  const lim = PLANS[eff].limits;
  return {
    paying,
    expiring: paying && u.planUntil !== null && u.planUntil - now <= EXPIRING_DAYS * DAY,
    atLimit: u.linksMonth >= lim.linksPerMonth * LIMIT_SHARE || u.qrMonth >= lim.qrPerMonth * LIMIT_SHARE,
  };
}

/** Пересчёт всех пользователей. Несколько агрегирующих запросов + пакетная запись (переносимо на PostgreSQL). */
export async function recomputeSegments(db: DB, now: number): Promise<number> {
  const all = await db.select({ id: users.id, createdAt: users.createdAt, plan: users.plan, planUntil: users.planUntil, lastSeenAt: users.lastSeenAt }).from(users);
  if (!all.length) return 0;
  const since60 = now - 60 * DAY, since30 = now - 30 * DAY, since7 = now - 7 * DAY;
  const ev = await db.select({
    userId: userEvents.userId, last: max(userEvents.ts),
    e30: sql<number>`sum(case when ${userEvents.ts} >= ${since30} then 1 else 0 end)`,
    e7: sql<number>`sum(case when ${userEvents.ts} >= ${since7} then 1 else 0 end)`,
  }).from(userEvents).groupBy(userEvents.userId);
  const cl = await db.select({
    userId: clicks.userId,
    c30: sql<number>`sum(case when ${clicks.ts} >= ${since30} then 1 else 0 end)`,
    p30: sql<number>`sum(case when ${clicks.ts} < ${since30} then 1 else 0 end)`,
  }).from(clicks).where(gte(clicks.ts, since60)).groupBy(clicks.userId);
  const ms = monthStart(now);
  const lm = await db.select({
    userId: links.userId,
    n: sql<number>`sum(case when ${links.createdAt} >= ${ms} then 1 else 0 end)`,
    qr: sql<number>`sum(case when ${links.qrAt} >= ${ms} then 1 else 0 end)`,
  }).from(links).where(or(gte(links.createdAt, ms), gte(links.qrAt, ms))).groupBy(links.userId);
  const evM = new Map(ev.map((r) => [r.userId, r]));
  const clM = new Map(cl.map((r) => [r.userId, r]));
  const qrM = new Map(lm.map((r) => [r.userId, Number(r.qr) || 0]));
  const linksM = new Map(lm.map((r) => [r.userId, Number(r.n) || 0]));
  const rows = all.map((u) => {
    const e = evM.get(u.id), c = clM.get(u.id);
    const lastActiveAt = Math.max(u.lastSeenAt ?? 0, e?.last ?? 0) || null;
    const f = flagsOf({ plan: u.plan, planUntil: u.planUntil, linksMonth: linksM.get(u.id) ?? 0, qrMonth: qrM.get(u.id) ?? 0 }, now);
    const clicks30 = Number(c?.c30) || 0, clicksPrev30 = Number(c?.p30) || 0;
    return {
      userId: u.id, segment: segmentOf({ createdAt: u.createdAt, lastActiveAt, clicks30, clicksPrev30, paying: f.paying }, now),
      paying: f.paying, expiring: f.expiring, atLimit: f.atLimit, lastActiveAt,
      events7: Number(e?.e7) || 0, events30: Number(e?.e30) || 0, clicks30, clicksPrev30, computedAt: now,
    };
  });
  // D1: до 100 параметров на запрос — пачки по 8 строк × 11 колонок
  for (let i = 0; i < rows.length; i += 8) {
    await db.insert(userSegments).values(rows.slice(i, i + 8)).onConflictDoUpdate({
      target: userSegments.userId,
      set: {
        segment: sql`excluded.segment`, paying: sql`excluded.paying`, expiring: sql`excluded.expiring`, atLimit: sql`excluded.at_limit`,
        lastActiveAt: sql`excluded.last_active_at`, events7: sql`excluded.events7`, events30: sql`excluded.events30`,
        clicks30: sql`excluded.clicks30`, clicksPrev30: sql`excluded.clicks_prev30`, computedAt: sql`excluded.computed_at`,
      },
    });
  }
  // удалённые пользователи уходят каскадом; на всякий случай — сироты
  const ids = new Set(all.map((u) => u.id));
  const seg = await db.select({ userId: userSegments.userId }).from(userSegments);
  const orphans = seg.map((s) => s.userId).filter((id) => !ids.has(id));
  if (orphans.length) await db.delete(userSegments).where(inArray(userSegments.userId, orphans));
  return rows.length;
}

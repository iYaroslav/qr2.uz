import { Hono } from 'hono';
import { and, count, countDistinct, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { clicks, links } from '../db/schema';
import { ApiError, requireUser, type AppEnv, type User } from '../http';
import { addDays, nowSec, tashkentDay, dayStart } from '../lib/time';
import { PLANS } from '../../shared/plans';
import { effectivePlan } from './account';
import { linkJson } from './links';
import type { DB } from '../deps';

interface Range { from: number; to: number; days: number; limited: boolean; firstDay: string }

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Период: последние N суток (включая сегодня) или свой from..to (YYYY-MM-DD), обрезанный глубиной истории тарифа. */
function range(u: User, daysRaw: string | undefined, fromRaw?: string, toRaw?: string): Range {
  const allowed = Math.min(PLANS[effectivePlan(u)].limits.historyDays, 730);
  const today = tashkentDay(nowSec());
  if (fromRaw && DAY_RE.test(fromRaw) && !Number.isNaN(Date.parse(fromRaw))) {
    const earliest = addDays(today, -(allowed - 1));
    let to = toRaw && DAY_RE.test(toRaw) && !Number.isNaN(Date.parse(toRaw)) && toRaw < today ? toRaw : today;
    let from = fromRaw > to ? to : fromRaw;
    const limited = from < earliest;
    if (limited) from = earliest;
    if (to < from) to = from;
    const days = Math.round((dayStart(to) - dayStart(from)) / 86400) + 1;
    return { from: dayStart(from), to: dayStart(addDays(to, 1)), days, limited, firstDay: from };
  }
  let days = Number(daysRaw || 30) | 0;
  if (days < 1) days = 30;
  const limited = days > allowed;
  days = Math.min(days, allowed);
  const firstDay = addDays(today, -(days - 1));
  return { from: dayStart(firstDay), to: dayStart(addDays(today, 1)), days, limited, firstDay };
}

async function totals(db: DB, scope: SQL, from: number, to: number) {
  const r = await db
    .select({
      clicks: count(),
      unique: countDistinct(clicks.visitor),
      scans: sql<number>`coalesce(sum(case when ${clicks.source} = 'qr' then 1 else 0 end), 0)`,
      mobile: sql<number>`coalesce(sum(case when ${clicks.device} != 'desktop' then 1 else 0 end), 0)`,
    })
    .from(clicks)
    .where(and(scope, gte(clicks.ts, from), lt(clicks.ts, to)))
    .get();
  if (!r) throw new Error('totals query returned nothing');
  return { clicks: r.clicks, unique: r.unique, scans: Number(r.scans), mobile: Number(r.mobile) };
}

async function groupBy(db: DB, scope: SQL, from: number, to: number, col: SQLiteColumn, limit = 50) {
  const rows = await db
    .select({ key: col, n: count() })
    .from(clicks)
    .where(and(scope, gte(clicks.ts, from), lt(clicks.ts, to)))
    .groupBy(col)
    .orderBy(desc(count()))
    .limit(limit);
  return rows.map((r) => ({ key: String(r.key), count: r.n }));
}

async function report(db: DB, u: User, scope: SQL, rg: Range) {
  const { from, to } = rg;
  const span = to - from;
  const [cur, prev, daily, hourly, regions, countries, devices, os, browsers, referrers, sources] = await Promise.all([
    totals(db, scope, from, to),
    totals(db, scope, from - span, from),
    db.select({ day: clicks.day, n: count(), scans: sql<number>`coalesce(sum(case when ${clicks.source} = 'qr' then 1 else 0 end), 0)` })
      .from(clicks).where(and(scope, gte(clicks.ts, from), lt(clicks.ts, to))).groupBy(clicks.day),
    groupBy(db, scope, from, to, clicks.hour, 24),
    groupBy(db, scope, from, to, clicks.region),
    db.select({ key: clicks.country, n: count() }).from(clicks)
      .where(and(scope, gte(clicks.ts, from), lt(clicks.ts, to), eq(clicks.region, 'abroad')))
      .groupBy(clicks.country).orderBy(desc(count())).limit(20),
    groupBy(db, scope, from, to, clicks.device),
    groupBy(db, scope, from, to, clicks.os),
    groupBy(db, scope, from, to, clicks.browser),
    groupBy(db, scope, from, to, clicks.referrer, 20),
    groupBy(db, scope, from, to, clicks.source),
  ]);
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series = [];
  for (let i = 0; i < rg.days; i++) {
    const day = addDays(rg.firstDay, i);
    const d = byDay.get(day);
    series.push({ day, clicks: d?.n ?? 0, scans: Number(d?.scans ?? 0) });
  }
  const top = PLANS[effectivePlan(u)].limits.regionsTop;
  return {
    period: { days: rg.days, from: rg.firstDay, limited: rg.limited, historyDays: PLANS[effectivePlan(u)].limits.historyDays },
    totals: cur, prev,
    series,
    hours: Array.from({ length: 24 }, (_, h) => hourly.find((x) => Number(x.key) === h)?.count ?? 0),
    regions: top === Infinity ? regions : regions.slice(0, top),
    regionsLocked: top !== Infinity && regions.length > top,
    countries: countries.map((r) => ({ key: r.key || '??', count: r.n })),
    devices, os, browsers,
    referrers: referrers.map((r) => ({ key: r.key || 'direct', count: r.count })),
    sources,
  };
}

const r = new Hono<AppEnv>();

r.get('/links/:id/stats', async (c) => {
  const u = requireUser(c);
  const l = await c.env.db.select().from(links).where(and(eq(links.id, c.req.param('id')), eq(links.userId, u.id))).get();
  if (!l) throw new ApiError(404, 'not_found');
  const rg = range(u, c.req.query('days'), c.req.query('from'), c.req.query('to'));
  return c.json({ link: linkJson(l, c.env.selfHosts[0]), ...(await report(c.env.db, u, eq(clicks.linkId, l.id), rg)) });
});

r.get('/stats/overview', async (c) => {
  const u = requireUser(c);
  const rg = range(u, c.req.query('days'));
  const rep = await report(c.env.db, u, eq(clicks.userId, u.id), rg);
  const topRows = await c.env.db
    .select({ linkId: clicks.linkId, n: count() })
    .from(clicks)
    .where(and(eq(clicks.userId, u.id), gte(clicks.ts, rg.from), lt(clicks.ts, rg.to)))
    .groupBy(clicks.linkId).orderBy(desc(count())).limit(5);
  const host = c.env.selfHosts[0];
  const top = [];
  for (const t of topRows) {
    const l = await c.env.db.select().from(links).where(eq(links.id, t.linkId)).get();
    if (l) top.push({ ...linkJson(l, host), periodClicks: t.n });
  }
  const recent = await c.env.db.select().from(links).where(eq(links.userId, u.id)).orderBy(desc(links.createdAt)).limit(5);
  const total = (await c.env.db.select({ n: count() }).from(links).where(eq(links.userId, u.id)).get())?.n ?? 0;
  return c.json({ ...rep, top, recent: recent.map((l) => linkJson(l, host)), linksTotal: total });
});

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n;]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s;
};

r.get('/links/:id/export.csv', async (c) => {
  const u = requireUser(c);
  if (!PLANS[effectivePlan(u)].limits.csvExport) throw new ApiError(402, 'plan_required', { feature: 'csv_export' });
  const l = await c.env.db.select().from(links).where(and(eq(links.id, c.req.param('id')), eq(links.userId, u.id))).get();
  if (!l) throw new ApiError(404, 'not_found');
  const rg = range(u, c.req.query('days'), c.req.query('from'), c.req.query('to'));
  const rows = await c.env.db.select().from(clicks)
    .where(and(eq(clicks.linkId, l.id), gte(clicks.ts, rg.from), lt(clicks.ts, rg.to)))
    .orderBy(clicks.ts).limit(100_000);
  const head = ['time_utc', 'day_tashkent', 'source', 'region', 'country', 'device', 'os', 'browser', 'referrer'];
  const lines = [head.join(',')];
  for (const x of rows) lines.push([new Date(x.ts * 1000).toISOString(), x.day, x.source, x.region, x.country, x.device, x.os, x.browser, x.referrer].map(csvCell).join(','));
  return new Response('﻿' + lines.join('\n') + '\n', {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="qr2-${l.slug}-${rg.firstDay}.csv"` },
  });
});

export default r;

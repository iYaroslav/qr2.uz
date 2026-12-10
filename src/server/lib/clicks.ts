import { eq, lt, sql } from 'drizzle-orm';
import { clicks, links, salts } from '../db/schema';
import type { Deps } from '../deps';
import type { LinkRow } from '../routes/links';
import { randomToken, sha256 } from './crypto';
import { nowSec, tashkentDay, tashkentHour } from './time';
import { parseUa, referrerHost } from './ua';
import { regionFromGeo } from '../../shared/regions';

const saltCache = new Map<string, string>();

/** Соль на сутки (по Ташкенту): создаётся при первом клике дня, вчерашние удаляются. */
async function dailySalt(deps: Deps, day: string): Promise<string> {
  const cached = saltCache.get(day);
  if (cached) return cached;
  await deps.db.insert(salts).values({ day, salt: randomToken(24) }).onConflictDoNothing();
  const row = await deps.db.select().from(salts).where(eq(salts.day, day)).get();
  if (!row) throw new Error(`salt for ${day} missing after insert`);
  await deps.db.delete(salts).where(lt(salts.day, day));
  saltCache.clear();
  saltCache.set(day, row.salt);
  return row.salt;
}

export async function recordClick(deps: Deps, link: LinkRow, req: Request, source: 'link' | 'qr'): Promise<void> {
  const ua = req.headers.get('user-agent') || '';
  const info = parseUa(ua);
  if (info.bot) return; // превью мессенджеров и роботы не считаем
  const ts = nowSec();
  const day = tashkentDay(ts);
  const geo = deps.geo(req);
  const salt = await dailySalt(deps, day);
  const visitor = (await sha256(salt + '|' + deps.clientIp(req) + '|' + ua)).slice(0, 22);
  await deps.db.insert(clicks).values({
    linkId: link.id, userId: link.userId, ts, day, hour: tashkentHour(ts), source,
    region: regionFromGeo(geo.country, geo.regionCode), country: (geo.country || '').toUpperCase().slice(0, 2),
    device: info.device, os: info.os, browser: info.browser,
    referrer: referrerHost(req.headers.get('referer'), deps.selfHosts[0]), visitor,
  });
  await deps.db.update(links).set({ clicks: sql`${links.clicks} + 1` }).where(eq(links.id, link.id));
}

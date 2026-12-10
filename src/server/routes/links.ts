import { Hono } from 'hono';
import { and, desc, eq, inArray, like, or, sql, count, isNull, isNotNull, gt, gte, lte } from 'drizzle-orm';
import { clicks, links } from '../db/schema';
import { ApiError, readJson, requireUser, str, type AppEnv, type User } from '../http';
import { hashPassword, newId, randomSlug } from '../lib/crypto';
import { rateLimit } from '../lib/ratelimit';
import { logEvent } from '../lib/events';
import { nowSec } from '../lib/time';
import { normalizeUrl, urlProblem } from '../lib/url';
import { slugProblem } from '../../shared/slug';
import { PLANS } from '../../shared/plans';
import { effectivePlan, usage } from './account';
import type { DB, Deps } from '../deps';

export type LinkRow = typeof links.$inferSelect;

export function linkStatus(l: LinkRow, now = nowSec()): 'active' | 'disabled' | 'expired' | 'blocked' {
  if (l.blocked) return 'blocked';
  if (l.disabled) return 'disabled';
  if (l.expiresAt !== null && l.expiresAt <= now) return 'expired';
  return 'active';
}

export function linkJson(l: LinkRow, host: string) {
  return {
    id: l.id, slug: l.slug, shortUrl: `https://${host}/${l.slug}`, url: l.url, title: l.title,
    tags: JSON.parse(l.tags) as string[], hasPassword: l.passwordHash !== null, expiresAt: l.expiresAt,
    disabled: l.disabled, blocked: l.blocked, blockedReason: l.blockedReason, status: linkStatus(l),
    qr: l.qr ? (JSON.parse(l.qr) as Record<string, unknown>) : null, clicks: l.clicks, createdAt: l.createdAt, updatedAt: l.updatedAt,
  };
}

function isUniqueViolation(e: unknown): boolean {
  const msg = e instanceof Error ? e.message + String((e as { cause?: unknown }).cause ?? '') : String(e);
  return /UNIQUE constraint failed/i.test(msg);
}

async function slugTaken(db: DB, slug: string, exceptId?: string): Promise<boolean> {
  const row = await db.select({ id: links.id }).from(links).where(eq(links.slugKey, slug.toLowerCase())).get();
  return !!row && row.id !== exceptId;
}

function parseTags(v: unknown): string[] {
  if (!Array.isArray(v)) throw new ApiError(422, 'tags_invalid');
  const out = new Set<string>();
  for (const t of v) {
    const s = str(t, 30);
    if (s) out.add(s);
  }
  if (out.size > 10) throw new ApiError(422, 'tags_too_many');
  return [...out];
}

async function userTags(db: DB, userId: string): Promise<string[]> {
  const rows = await db.select({ tags: links.tags }).from(links).where(and(eq(links.userId, userId), sql`${links.tags} != '[]'`));
  const set = new Set<string>();
  for (const r of rows) for (const t of JSON.parse(r.tags) as string[]) set.add(t);
  return [...set].sort((a, b) => a.localeCompare(b));
}

async function checkTagLimit(db: DB, u: User, tags: string[]): Promise<void> {
  const limit = PLANS[effectivePlan(u)].limits.tags;
  if (!tags.length || limit === Infinity) return;
  const all = new Set(await userTags(db, u.id));
  for (const t of tags) all.add(t);
  if (all.size > limit) throw new ApiError(402, 'limit_tags', { limit });
}

function parseExpires(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Date.parse(String(v)) / 1000;
  if (!Number.isFinite(n)) throw new ApiError(422, 'expires_invalid');
  if (n <= nowSec()) throw new ApiError(422, 'expires_past');
  return Math.floor(n);
}

function checkUrl(deps: Deps, raw: string): string {
  const p = urlProblem(raw, deps.selfHosts);
  if (p) throw new ApiError(422, 'url_' + p);
  return new URL(normalizeUrl(raw)).toString();
}

function checkSlug(slug: string): void {
  const p = slugProblem(slug);
  if (p) throw new ApiError(422, 'slug_' + p);
}

async function ownLink(db: DB, u: User, id: string): Promise<LinkRow> {
  const l = await db.select().from(links).where(and(eq(links.id, id), eq(links.userId, u.id))).get();
  if (!l) throw new ApiError(404, 'not_found');
  return l;
}

const r = new Hono<AppEnv>();
const host = (deps: Deps) => deps.selfHosts[0];

r.get('/links/check-slug', async (c) => {
  requireUser(c);
  const slug = c.req.query('slug') || '';
  const p = slugProblem(slug);
  if (p) return c.json({ ok: false, problem: p });
  if (await slugTaken(c.env.db, slug, c.req.query('except') || undefined)) return c.json({ ok: false, problem: 'taken' });
  return c.json({ ok: true, problem: null });
});

r.get('/links', async (c) => {
  const u = requireUser(c);
  const q = (c.req.query('q') || '').trim().slice(0, 100);
  const tag = (c.req.query('tag') || '').trim().slice(0, 30);
  const status = c.req.query('status') || 'all';
  const hasQr = c.req.query('qr') === '1';
  const sortQ = c.req.query('sort');
  const sort = sortQ === 'clicks' || sortQ === 'title' ? sortQ : 'created';
  const days = Math.min(3650, Math.max(0, Number(c.req.query('days') || 0) | 0));
  const page = Math.max(1, Number(c.req.query('page') || 1) | 0);
  const pageSize = Math.min(100, Math.max(1, Number(c.req.query('pageSize') || 20) | 0));
  const now = nowSec();
  const conds = [eq(links.userId, u.id)];
  if (q) {
    const pat = `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
    const cond = or(sql`${links.slug} like ${pat} escape '\\'`, sql`${links.url} like ${pat} escape '\\'`, sql`${links.title} like ${pat} escape '\\'`);
    if (cond) conds.push(cond);
  }
  if (tag) conds.push(like(links.tags, `%${JSON.stringify(tag).replace(/[%_]/g, '')}%`));
  if (hasQr) conds.push(isNotNull(links.qr));
  if (days) conds.push(gte(links.createdAt, now - days * 86400));
  if (status === 'active') conds.push(eq(links.disabled, false), eq(links.blocked, false), or(isNull(links.expiresAt), gt(links.expiresAt, now))!);
  else if (status === 'disabled') conds.push(eq(links.disabled, true));
  else if (status === 'expired') conds.push(lte(links.expiresAt, now));
  else if (status === 'blocked') conds.push(eq(links.blocked, true));
  else if (status === 'protected') conds.push(isNotNull(links.passwordHash));
  const where = and(...conds);
  const total = (await c.env.db.select({ n: count() }).from(links).where(where).get())?.n ?? 0;
  const order = sort === 'clicks' ? [desc(links.clicks)]
    : sort === 'title' ? [sql`case when ${links.title} = '' then 1 else 0 end`, sql`${links.title} collate nocase`, sql`${links.slug} collate nocase`]
    : [desc(links.createdAt)];
  const rows = await c.env.db.select().from(links).where(where)
    .orderBy(...order, desc(links.id))
    .limit(pageSize).offset((page - 1) * pageSize);
  // сканы QR за всё время — для карточек QR-кодов и списка
  const scans = new Map<string, number>();
  if (rows.length) {
    const sc = await c.env.db.select({ id: clicks.linkId, n: count() }).from(clicks)
      .where(and(inArray(clicks.linkId, rows.map((l) => l.id)), eq(clicks.source, 'qr'))).groupBy(clicks.linkId);
    for (const x of sc) scans.set(x.id, x.n);
  }
  return c.json({ items: rows.map((l) => ({ ...linkJson(l, host(c.env)), scans: scans.get(l.id) ?? 0 })), total, page, pageSize, tags: await userTags(c.env.db, u.id) });
});

r.post('/links', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  await rateLimit(c.env, 'create-link', u.id, 60, 60);
  const plan = PLANS[effectivePlan(u)].limits;
  const url = checkUrl(c.env, str(b.url, 2048));
  const use = await usage(c.env.db, u.id);
  if (use.linksMonth >= plan.linksPerMonth) throw new ApiError(402, 'limit_links', { limit: plan.linksPerMonth });
  const tags = b.tags === undefined ? [] : parseTags(b.tags);
  await checkTagLimit(c.env.db, u, tags);
  const wantsPassword = typeof b.password === 'string' && b.password.length > 0;
  const expiresAt = parseExpires(b.expiresAt);
  if ((wantsPassword || expiresAt !== null) && !plan.expiryAndPassword) throw new ApiError(402, 'plan_required', { feature: 'expiry_password' });
  if (wantsPassword && (b.password as string).length > 128) throw new ApiError(422, 'password_long');

  let slug = str(b.slug, 80);
  const custom = slug.length > 0;
  if (custom) {
    checkSlug(slug);
    if (use.customSlugsMonth >= plan.customSlugsPerMonth) throw new ApiError(402, 'limit_custom_slug', { limit: plan.customSlugsPerMonth });
    if (await slugTaken(c.env.db, slug)) throw new ApiError(409, 'slug_taken');
  }
  const now = nowSec();
  const base = {
    userId: u.id, customSlug: custom, url, title: str(b.title, 200), tags: JSON.stringify(tags),
    passwordHash: wantsPassword ? await hashPassword(b.password as string) : null, expiresAt, createdAt: now, updatedAt: now,
  };
  for (let attempt = 0; attempt < 6; attempt++) {
    if (!custom) slug = randomSlug(attempt < 3 ? 6 : 7);
    else if (attempt > 0) break;
    if (slugProblem(slug)) continue;
    const id = newId();
    try {
      await c.env.db.insert(links).values({ ...base, id, slug, slugKey: slug.toLowerCase() });
    } catch (e) {
      if (isUniqueViolation(e)) continue;
      throw e;
    }
    const row = await c.env.db.select().from(links).where(eq(links.id, id)).get();
    if (!row) throw new Error('link vanished after insert');
    logEvent(c.env, u.id, 'link_create', { slug: row.slug });
    return c.json(linkJson(row, host(c.env)), 201);
  }
  if (custom) throw new ApiError(409, 'slug_taken');
  throw new Error('could not generate a free slug in 6 attempts');
});

r.get('/links/:id', async (c) => {
  const u = requireUser(c);
  return c.json(linkJson(await ownLink(c.env.db, u, c.req.param('id')), host(c.env)));
});

r.patch('/links/:id', async (c) => {
  const u = requireUser(c);
  const l = await ownLink(c.env.db, u, c.req.param('id'));
  const b = await readJson(c);
  const plan = PLANS[effectivePlan(u)].limits;
  const patch: Partial<typeof links.$inferInsert> = {};
  if ('url' in b) {
    const url = checkUrl(c.env, str(b.url, 2048));
    if (url !== l.url) {
      if (!plan.editDestination) throw new ApiError(402, 'plan_required', { feature: 'edit_destination' });
      patch.url = url;
    }
  }
  if ('slug' in b) {
    const slug = str(b.slug, 80);
    if (slug !== l.slug) {
      checkSlug(slug);
      if (await slugTaken(c.env.db, slug, l.id)) throw new ApiError(409, 'slug_taken');
      patch.slug = slug;
      patch.slugKey = slug.toLowerCase();
      patch.customSlug = true;
    }
  }
  if ('title' in b) patch.title = str(b.title, 200);
  if ('tags' in b) {
    const tags = parseTags(b.tags);
    await checkTagLimit(c.env.db, u, tags);
    patch.tags = JSON.stringify(tags);
  }
  if ('password' in b) {
    if (b.password === null || b.password === '') patch.passwordHash = null;
    else if (typeof b.password === 'string') {
      if (!plan.expiryAndPassword) throw new ApiError(402, 'plan_required', { feature: 'expiry_password' });
      if (b.password.length > 128) throw new ApiError(422, 'password_long');
      patch.passwordHash = await hashPassword(b.password);
    } else throw new ApiError(422, 'password_invalid');
  }
  if ('expiresAt' in b) {
    const e = parseExpires(b.expiresAt);
    if (e !== null && !plan.expiryAndPassword) throw new ApiError(402, 'plan_required', { feature: 'expiry_password' });
    patch.expiresAt = e;
  }
  if ('disabled' in b) patch.disabled = b.disabled === true;
  if (Object.keys(patch).length) {
    patch.updatedAt = nowSec();
    try {
      await c.env.db.update(links).set(patch).where(eq(links.id, l.id));
    } catch (e) {
      if (isUniqueViolation(e)) throw new ApiError(409, 'slug_taken');
      throw e;
    }
    logEvent(c.env, u.id, 'link_update', { slug: patch.slug ?? l.slug, fields: Object.keys(patch).filter((k) => k !== 'updatedAt' && k !== 'slugKey').join(',') });
  }
  return c.json(linkJson(await ownLink(c.env.db, u, l.id), host(c.env)));
});

r.delete('/links/:id', async (c) => {
  const u = requireUser(c);
  const l = await ownLink(c.env.db, u, c.req.param('id'));
  await c.env.db.delete(links).where(eq(links.id, l.id));
  logEvent(c.env, u.id, 'link_delete', { slug: l.slug });
  return c.json({ ok: true });
});

r.post('/links/bulk', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  if (!Array.isArray(b.ids) || !b.ids.length || b.ids.length > 500) throw new ApiError(422, 'ids_invalid');
  const ids = b.ids.map((x) => str(x, 40)).filter(Boolean);
  const where = and(eq(links.userId, u.id), inArray(links.id, ids));
  const now = nowSec();
  switch (b.action) {
    case 'delete': await c.env.db.delete(links).where(where); break;
    case 'disable': await c.env.db.update(links).set({ disabled: true, updatedAt: now }).where(where); break;
    case 'enable': await c.env.db.update(links).set({ disabled: false, updatedAt: now }).where(where); break;
    case 'tag': {
      const tag = str(b.tag, 30);
      if (!tag) throw new ApiError(422, 'tag_invalid');
      await checkTagLimit(c.env.db, u, [tag]);
      const rows = await c.env.db.select({ id: links.id, tags: links.tags }).from(links).where(where);
      for (const row of rows) {
        const tags = JSON.parse(row.tags) as string[];
        if (tags.includes(tag) || tags.length >= 10) continue;
        await c.env.db.update(links).set({ tags: JSON.stringify([...tags, tag]), updatedAt: now }).where(eq(links.id, row.id));
      }
      break;
    }
    default: throw new ApiError(422, 'action_invalid');
  }
  logEvent(c.env, u.id, b.action === 'delete' ? 'link_delete' : 'link_update', { bulk: String(b.action), count: ids.length });
  return c.json({ ok: true });
});

r.put('/links/:id/qr', async (c) => {
  const u = requireUser(c);
  const l = await ownLink(c.env.db, u, c.req.param('id'));
  const b = await readJson(c);
  const config = b.config;
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new ApiError(422, 'qr_invalid');
  const json = JSON.stringify(config);
  if (json.length > 4000) throw new ApiError(413, 'qr_too_large');
  const plan = PLANS[effectivePlan(u)].limits;
  if ((config as Record<string, unknown>).logo && !plan.qrLogoAndSvg) throw new ApiError(402, 'plan_required', { feature: 'qr_logo' });
  const patch: Partial<typeof links.$inferInsert> = { qr: json, updatedAt: nowSec() };
  if (l.qr === null) {
    const use = await usage(c.env.db, u.id);
    if (use.qrMonth >= plan.qrPerMonth) throw new ApiError(402, 'limit_qr', { limit: plan.qrPerMonth });
    patch.qrAt = nowSec();
  }
  await c.env.db.update(links).set(patch).where(eq(links.id, l.id));
  logEvent(c.env, u.id, 'link_update', { slug: l.slug, fields: 'qr' });
  return c.json(linkJson(await ownLink(c.env.db, u, l.id), host(c.env)));
});

r.delete('/links/:id/qr', async (c) => {
  const u = requireUser(c);
  const l = await ownLink(c.env.db, u, c.req.param('id'));
  await c.env.db.update(links).set({ qr: null, updatedAt: nowSec() }).where(eq(links.id, l.id));
  return c.json({ ok: true });
});

export default r;

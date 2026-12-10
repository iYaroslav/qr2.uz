import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { links, reports, users } from '../db/schema';
import { ApiError, readJson, str, type AppEnv } from '../http';
import { newId, verifyPassword } from '../lib/crypto';
import { rateLimit } from '../lib/ratelimit';
import { recordClick } from '../lib/clicks';
import { nowSec } from '../lib/time';
import { linkStatus } from './links';
import { RESERVED_SLUGS, looksLikeSlug } from '../../shared/slug';
import type { Deps } from '../deps';

export type StubKind = 'notfound' | 'expired' | 'password' | 'blocked' | 'disabled';

/** Заглушка редиректора: SPA index.html с меткой состояния и нужным HTTP-кодом. */
export async function stubPage(deps: Deps, req: Request, kind: StubKind, slug: string, status: number): Promise<Response> {
  const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff' };
  if (!deps.assets) return new Response(`<!doctype html><title>${kind}</title>`, { status, headers });
  const res = await deps.assets.fetch(new Request(new URL('/index.html', req.url)));
  if (!res.ok) throw new Error(`assets index.html: HTTP ${res.status}`);
  const html = await res.text();
  const tag = `<script>window.__QR2_STUB__=${JSON.stringify({ kind, slug }).replace(/</g, '\\u003c')}</script>`;
  return new Response(html.replace('</head>', tag + '</head>'), { status, headers });
}

export async function findBySlug(deps: Deps, slug: string) {
  return deps.db.select().from(links).where(eq(links.slugKey, slug.toLowerCase())).get();
}

/**
 * Ссылка для редиректора вместе с признаком блокировки владельца. Ссылки заблокированного админом
 * пользователя ведут себя как отключённые (заглушка «Ссылка отключена», 404); данные не трогаем —
 * после разблокировки всё работает как раньше.
 */
async function findForRedirect(deps: Deps, slug: string) {
  const row = await deps.db.select({ link: links, ownerBlocked: users.blockedAt }).from(links)
    .innerJoin(users, eq(users.id, links.userId))
    .where(eq(links.slugKey, slug.toLowerCase())).get();
  return row ? { ...row.link, ownerBlocked: row.ownerBlocked !== null } : undefined;
}

/** GET|HEAD /<slug>: 302 на адрес назначения, клик пишется в фоне. */
export async function handleRedirect(deps: Deps, req: Request, slug: string): Promise<Response> {
  const link = await findForRedirect(deps, slug);
  if (!link) return stubPage(deps, req, 'notfound', slug, 404);
  if (link.ownerBlocked && !link.blocked) return stubPage(deps, req, 'disabled', link.slug, 404);
  const st = linkStatus(link, nowSec());
  if (st === 'blocked') return stubPage(deps, req, 'blocked', link.slug, 451);
  if (st === 'disabled') return stubPage(deps, req, 'disabled', link.slug, 404);
  if (st === 'expired') return stubPage(deps, req, 'expired', link.slug, 410);
  if (link.passwordHash) return stubPage(deps, req, 'password', link.slug, 401);
  const source = new URL(req.url).searchParams.has('qr') ? 'qr' : 'link';
  if (req.method === 'GET') deps.defer(recordClick(deps, link, req, source).catch((e) => { console.error('recordClick failed', link.slug, e); throw e; }));
  return new Response(null, { status: 302, headers: { location: link.url, 'cache-control': 'private, no-store', 'referrer-policy': 'unsafe-url' } });
}

export function isSlugPath(pathname: string): string | null {
  const m = /^\/([^/]+)\/?$/.exec(pathname);
  if (!m) return null;
  let seg: string;
  try { seg = decodeURIComponent(m[1]); } catch { return null; }
  if (!looksLikeSlug(seg) || RESERVED_SLUGS.has(seg.toLowerCase())) return null;
  return seg;
}

const r = new Hono<AppEnv>();

r.post('/r/:slug/unlock', async (c) => {
  const slug = c.req.param('slug');
  const b = await readJson(c);
  await rateLimit(c.env, 'unlock', c.env.clientIp(c.req.raw) + '|' + slug.toLowerCase(), 10, 900);
  const link = await findForRedirect(c.env, slug);
  if (!link || link.ownerBlocked || linkStatus(link) !== 'active' || !link.passwordHash) throw new ApiError(404, 'not_found');
  const pw = typeof b.password === 'string' ? b.password : '';
  if (!(await verifyPassword(pw, link.passwordHash))) throw new ApiError(403, 'bad_password');
  c.env.defer(recordClick(c.env, link, c.req.raw, b.qr === true ? 'qr' : 'link').catch((e) => { console.error('recordClick failed', link.slug, e); throw e; }));
  return c.json({ url: link.url });
});

r.post('/report', async (c) => {
  const b = await readJson(c);
  await rateLimit(c.env, 'report', c.env.clientIp(c.req.raw), 5, 3600);
  const slug = str(b.slug, 80);
  const reason = str(b.reason, 40);
  if (!slug || !['phishing', 'malware', 'spam', 'illegal', 'other'].includes(reason)) throw new ApiError(422, 'report_invalid');
  const link = await findBySlug(c.env, slug);
  await c.env.db.insert(reports).values({ id: newId(), slug, linkId: link?.id ?? null, reason, text: str(b.text, 2000), createdAt: nowSec() });
  return c.json({ ok: true }, 201);
});

export default r;

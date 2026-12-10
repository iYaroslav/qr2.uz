import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import { links, reports } from '../db/schema';
import { ApiError, readJson, requireUser, str, type AppEnv } from '../http';
import { findBySlug } from './redirect';
import { nowSec } from '../lib/time';

// Админ: флаг users.is_admin (ставится вручную SQL-запросом, см. README).
const r = new Hono<AppEnv>();

r.use('/admin/*', async (c, next) => {
  const u = requireUser(c);
  if (!u.isAdmin) throw new ApiError(403, 'forbidden');
  await next();
});

r.get('/admin/reports', async (c) => {
  const rows = await c.env.db.select().from(reports).orderBy(desc(reports.createdAt)).limit(200);
  return c.json({ items: rows });
});

r.post('/admin/links/:slug/block', async (c) => {
  const b = await readJson(c);
  const link = await findBySlug(c.env, c.req.param('slug'));
  if (!link) throw new ApiError(404, 'not_found');
  await c.env.db.update(links).set({ blocked: true, blockedReason: str(b.reason, 200) || 'abuse', updatedAt: nowSec() }).where(eq(links.id, link.id));
  await c.env.db.update(reports).set({ resolved: true }).where(eq(reports.linkId, link.id));
  return c.json({ ok: true });
});

r.post('/admin/links/:slug/unblock', async (c) => {
  const link = await findBySlug(c.env, c.req.param('slug'));
  if (!link) throw new ApiError(404, 'not_found');
  await c.env.db.update(links).set({ blocked: false, blockedReason: null, updatedAt: nowSec() }).where(eq(links.id, link.id));
  return c.json({ ok: true });
});

export default r;

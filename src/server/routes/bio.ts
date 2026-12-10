// Link-in-bio: публичная страница GET /api/bio/:slug (без авторизации, только опубликованные) и черновик владельца
// GET/PUT /api/me/bio, POST /api/me/bio/publish, GET /api/me/bio/slug?slug=. Пока одна страница на пользователя.
// Клики по кнопкам считаются, если кнопка ведёт на короткую ссылку qr2.uz (её редиректор пишет переход как обычно).
import { Hono } from 'hono';
import { and, eq, ne } from 'drizzle-orm';
import { bioPages, users } from '../db/schema';
import { ApiError, readJson, requireUser, type AppEnv } from '../http';
import { newId } from '../lib/crypto';
import { nowSec } from '../lib/time';
import { logEvent } from '../lib/events';
import { effectivePlan } from './account';
import { BIO_DRAFT_MAX, buildBioPublic, type BioDraft, type BioPublic } from '../../shared/bio';
import { slugProblem } from '../../shared/slug';
import type { DB } from '../deps';

const r = new Hono<AppEnv>();

interface Stored { page: Omit<BioPublic, 'branding'>; foot: boolean }

const pageOf = (db: DB, userId: string) => db.select().from(bioPages).where(eq(bioPages.userId, userId)).get();

function ownerJson(p: typeof bioPages.$inferSelect | undefined) {
  if (!p) return { page: null };
  return { page: { id: p.id, draft: JSON.parse(p.draft) as BioDraft, dirty: p.dirty, slug: p.slug, publishedAt: p.publishedAt, updatedAt: p.updatedAt } };
}

async function slugTaken(db: DB, slug: string, userId: string): Promise<boolean> {
  const other = await db.select({ id: bioPages.id }).from(bioPages).where(and(eq(bioPages.slugKey, slug.toLowerCase()), ne(bioPages.userId, userId))).get();
  return !!other;
}

function parseDraft(v: unknown): BioDraft {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new ApiError(422, 'bio_invalid');
  const json = JSON.stringify(v);
  if (json.length > BIO_DRAFT_MAX) throw new ApiError(413, 'bio_too_large');
  const d = v as BioDraft;
  if (d.v !== 1 || !Array.isArray(d.blocks)) throw new ApiError(422, 'bio_invalid');
  return d;
}

async function saveDraft(db: DB, userId: string, draft: BioDraft) {
  const now = nowSec();
  const cur = await pageOf(db, userId);
  if (cur) await db.update(bioPages).set({ draft: JSON.stringify(draft), dirty: true, updatedAt: now }).where(eq(bioPages.id, cur.id));
  else await db.insert(bioPages).values({ id: newId(), userId, draft: JSON.stringify(draft), dirty: true, createdAt: now, updatedAt: now });
}

r.get('/bio/:slug', async (c) => {
  const slug = c.req.param('slug');
  const row = await c.env.db.select({ published: bioPages.published, user: users }).from(bioPages)
    .innerJoin(users, eq(users.id, bioPages.userId))
    .where(eq(bioPages.slugKey, slug.toLowerCase())).get();
  // страница заблокированного пользователя не показывается, как и его ссылки
  if (!row || !row.published || row.user.blockedAt !== null) throw new ApiError(404, 'not_found');
  const st = JSON.parse(row.published) as Stored;
  const branding = effectivePlan(row.user) === 'free' || st.foot;
  return c.json({ ...st.page, branding } satisfies BioPublic);
});

r.get('/me/bio', async (c) => {
  const u = requireUser(c);
  return c.json(ownerJson(await pageOf(c.env.db, u.id)));
});

r.put('/me/bio', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  await saveDraft(c.env.db, u.id, parseDraft(b.draft));
  return c.json(ownerJson(await pageOf(c.env.db, u.id)));
});

/** Проверка адреса для подсказки в редакторе: { ok } или { ok: false, reason }. */
r.get('/me/bio/slug', async (c) => {
  const u = requireUser(c);
  const slug = (c.req.query('slug') || '').trim();
  const p = slugProblem(slug);
  if (p) return c.json({ ok: false, reason: 'slug_' + p });
  if (await slugTaken(c.env.db, slug, u.id)) return c.json({ ok: false, reason: 'slug_taken' });
  return c.json({ ok: true });
});

/** Сохраняет переданный черновик и публикует его. */
r.post('/me/bio/publish', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  const draft = parseDraft(b.draft);
  const built = buildBioPublic(draft);
  if ('problem' in built) throw new ApiError(422, built.problem);
  if (await slugTaken(c.env.db, built.page.slug, u.id)) throw new ApiError(409, 'slug_taken');
  await saveDraft(c.env.db, u.id, draft);
  const now = nowSec();
  const stored: Stored = { page: built.page, foot: built.foot };
  try {
    await c.env.db.update(bioPages).set({ slug: built.page.slug, slugKey: built.page.slug.toLowerCase(), published: JSON.stringify(stored), publishedAt: now, dirty: false, updatedAt: now }).where(eq(bioPages.userId, u.id));
  } catch (e) {
    // гонка за адрес между двумя пользователями — уникальный индекс
    if (String(e).includes('UNIQUE')) throw new ApiError(409, 'slug_taken');
    throw e;
  }
  logEvent(c.env, u.id, 'bio_publish', { slug: built.page.slug });
  return c.json(ownerJson(await pageOf(c.env.db, u.id)));
});

export default r;

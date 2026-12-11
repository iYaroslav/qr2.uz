// Вход и связка аккаунтов через внешние способы (Google, Telegram, ссылка на почту).
// Только переносимые запросы Drizzle — без D1-специфики.
import { and, count, eq } from 'drizzle-orm';
import { authIdentities, users } from '../db/schema';
import { ApiError } from '../http';
import { newId } from './crypto';
import { nowSec } from './time';
import { safeAvatarUrl, saveAvatar } from './avatar';
import type { DB } from '../deps';

export type Provider = 'phone' | 'google' | 'telegram' | 'email';

/** Способ входа, подтверждённый провайдером. email — только подтверждённый адрес (иначе null). */
export interface ExtIdentity { provider: Exclude<Provider, 'phone'>; subject: string; email: string | null; label: string; name: string; picture?: string | null }

export type LoginResult = { kind: 'ok'; userId: string; created: boolean } | { kind: 'pending' };

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CONSENT_VERSION = '2026-12-10';

async function findIdentity(db: DB, provider: string, subject: string) {
  return db.select().from(authIdentities).where(and(eq(authIdentities.provider, provider), eq(authIdentities.subject, subject))).get();
}

/** Аккаунт, у которого этот email подтверждён (ссылкой из письма или Google с email_verified). */
async function userByVerifiedEmail(db: DB, email: string): Promise<string | null> {
  const r = await db.select({ userId: authIdentities.userId }).from(authIdentities).where(eq(authIdentities.email, email)).orderBy(authIdentities.createdAt).get();
  return r?.userId ?? null;
}

async function addIdentity(db: DB, userId: string, ext: ExtIdentity): Promise<void> {
  await db.insert(authIdentities).values({ id: newId(), userId, provider: ext.provider, subject: ext.subject, email: ext.email, label: ext.label, createdAt: nowSec() });
  // контактный email профиля — если пуст и адрес не занят другим аккаунтом
  if (ext.email) {
    const u = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).get();
    const taken = await db.select({ id: users.id }).from(users).where(eq(users.email, ext.email)).get();
    if (u && !u.email && !taken) await db.update(users).set({ email: ext.email }).where(eq(users.id, userId));
  }
}

/**
 * Вход внешним способом:
 * 1) способ уже привязан — этот аккаунт;
 * 2) подтверждённый email совпадает с подтверждённым email аккаунта — тот же аккаунт, способ привязывается;
 * 3) иначе новый аккаунт — только с согласием на оферту и политику, без него — pending (UI спросит согласие).
 */
export async function loginWithIdentity(db: DB, ext: ExtIdentity, opts: { consent: boolean; lang: 'ru' | 'uz' }): Promise<LoginResult> {
  const found = await findIdentity(db, ext.provider, ext.subject);
  if (found) {
    if (found.label !== ext.label || found.email !== ext.email) await db.update(authIdentities).set({ label: ext.label, email: ext.email }).where(eq(authIdentities.id, found.id));
    await saveAvatar(db, found.userId, ext.picture);
    return { kind: 'ok', userId: found.userId, created: false };
  }
  if (ext.email) {
    const userId = await userByVerifiedEmail(db, ext.email);
    if (userId) {
      await addIdentity(db, userId, ext);
      await saveAvatar(db, userId, ext.picture);
      return { kind: 'ok', userId, created: false };
    }
  }
  if (!opts.consent) return { kind: 'pending' };
  const now = nowSec();
  const userId = newId();
  await db.insert(users).values({ id: userId, name: ext.name, lang: opts.lang, consentVersion: CONSENT_VERSION, consentAt: now, createdAt: now, avatarUrl: safeAvatarUrl(ext.picture) });
  await addIdentity(db, userId, ext);
  return { kind: 'ok', userId, created: true };
}

/** Привязка способа к аккаунту из настроек. Чужой способ — 409 identity_taken. */
export async function linkIdentity(db: DB, userId: string, ext: ExtIdentity): Promise<void> {
  const found = await findIdentity(db, ext.provider, ext.subject);
  if (found) {
    if (found.userId !== userId) throw new ApiError(409, 'identity_taken');
    await saveAvatar(db, userId, ext.picture);
    return;
  }
  await addIdentity(db, userId, ext);
  await saveAvatar(db, userId, ext.picture);
}

export async function listIdentities(db: DB, userId: string) {
  const rows = await db.select().from(authIdentities).where(eq(authIdentities.userId, userId)).orderBy(authIdentities.createdAt);
  return rows.map((r) => ({ id: r.id, provider: r.provider as Provider, label: r.label, createdAt: r.createdAt }));
}

/** Отвязка. Последний способ входа отвязать нельзя (409 last_identity). Отвязка телефона стирает и пароль. */
export async function unlinkIdentity(db: DB, userId: string, id: string): Promise<void> {
  const row = await db.select().from(authIdentities).where(and(eq(authIdentities.id, id), eq(authIdentities.userId, userId))).get();
  if (!row) throw new ApiError(404, 'not_found');
  const n = await db.select({ n: count() }).from(authIdentities).where(eq(authIdentities.userId, userId)).get();
  if (!n || n.n <= 1) throw new ApiError(409, 'last_identity');
  // после удаления перепроверяем: если два запроса параллельно отвязали оба последних способа — возвращаем
  await db.delete(authIdentities).where(and(eq(authIdentities.id, id), eq(authIdentities.userId, userId)));
  const left = await db.select({ n: count() }).from(authIdentities).where(eq(authIdentities.userId, userId)).get();
  if (!left || left.n < 1) {
    await db.insert(authIdentities).values(row);
    throw new ApiError(409, 'last_identity');
  }
  if (row.provider === 'phone') await db.update(users).set({ phone: null, passwordHash: null }).where(eq(users.id, userId));
}

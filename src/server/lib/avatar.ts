// Фото профиля из Telegram / Google: храним только ссылку, отдаём через свой адрес (прокси с кэшем) —
// браузер пользователя к Telegram и Google напрямую не ходит.
import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import { sha256 } from './crypto';
import type { DB } from '../deps';

/** Откуда принимаем ссылку на фото: Telegram (t.me/i/userpic → редирект на cdnN.telesco.pe) и Google. */
const HOSTS = ['t.me', 'telegram.org', 'telesco.pe', 'cdn-telegram.org', 'telegram-cdn.org', 'googleusercontent.com'];
const MAX_REDIRECTS = 3;
export const AVATAR_MAX_BYTES = 1_000_000;
const URL_MAX = 500;

export function isAllowedHost(host: string): boolean {
  const h = host.toLowerCase();
  return HOSTS.some((d) => h === d || h.endsWith('.' + d));
}

/** Ссылка на фото из claim `picture`: только https, без логина/порта, хост из белого списка; иначе null. */
export function safeAvatarUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > URL_MAX) return null;
  let u: URL;
  try { u = new URL(v); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !isAllowedHost(u.hostname)) return null;
  return u.toString();
}

/** Сохраняет фото, если ссылка допустима; отсутствие или чужой хост старое фото не стирают. */
export async function saveAvatar(db: DB, userId: string, picture: unknown): Promise<void> {
  const url = safeAvatarUrl(picture);
  if (url) await db.update(users).set({ avatarUrl: url }).where(eq(users.id, userId));
}

/** Короткая версия ссылки для параметра ?v= — адрес меняется вместе с фото, и браузер берёт новое. */
function version(url: string): string {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Адрес фото для клиента (или null — показываем инициалы). */
export function avatarPath(u: { id: string; avatarUrl: string | null }): string | null {
  return u.avatarUrl ? `/api/avatar/${u.id}?v=${version(u.avatarUrl)}` : null;
}

/** Скачивает фото с провайдера и отдаёт с кэшем; кэш Workers (если есть) — по ключу userId + хеш ссылки. */
export async function fetchAvatar(fetchFn: typeof fetch, userId: string, url: string): Promise<Response | null> {
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : undefined;
  const key = cache ? new Request(`https://avatar.invalid/${userId}/${(await sha256(url)).slice(0, 24)}`) : null;
  if (cache && key) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  let res: Response;
  // редиректы — вручную: каждый следующий адрес тоже должен быть https и из белого списка
  let next = url;
  for (let hop = 0; ; hop++) {
    try { res = await fetchFn(next, { redirect: 'manual', headers: { accept: 'image/*' } }); } catch { return null; }
    if (res.status < 300 || res.status >= 400) break;
    const loc = res.headers.get('location');
    let to: string | null = null;
    try { to = loc ? safeAvatarUrl(new URL(loc, next).toString()) : null; } catch { /* битый Location */ }
    if (!to || hop >= MAX_REDIRECTS) return null;
    next = to;
  }
  const type = (res.headers.get('content-type') || '').split(';')[0]!.trim().toLowerCase();
  // SVG не отдаём: в нём может быть скрипт
  if (!res.ok || !type.startsWith('image/') || type === 'image/svg+xml') return null;
  const len = Number(res.headers.get('content-length') || 0);
  if (len > AVATAR_MAX_BYTES) return null;
  const body = await res.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > AVATAR_MAX_BYTES) return null;
  const out = new Response(body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff', 'content-length': String(body.byteLength) } });
  if (cache && key) await cache.put(key, out.clone()).catch(() => undefined);
  return out;
}

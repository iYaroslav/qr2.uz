import { sql } from 'drizzle-orm';
import type { Deps } from '../deps';
import { rateLimits } from '../db/schema';
import { hmac } from './crypto';
import { ApiError } from '../http';
import { nowSec } from './time';

/**
 * Фиксированное окно в БД. Ключ — HMAC от (scope + идентификатор), сырой IP не сохраняется.
 * Бросает 429 { error: 'rate_limited', retryAfter } при превышении.
 */
export async function rateLimit(deps: Deps, scope: string, id: string, limit: number, windowSec: number): Promise<void> {
  const now = nowSec();
  const window = Math.floor(now / windowSec) * windowSec;
  const key = scope + ':' + (await hmac(deps.hashSecret, scope + '|' + id)).slice(0, 22);
  const rows = await deps.db
    .insert(rateLimits)
    .values({ key, window, count: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.window], set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  const count = rows[0]?.count;
  if (count === undefined) throw new Error('rate limit upsert returned no row');
  if (count > limit) throw new ApiError(429, 'rate_limited', { retryAfter: window + windowSec - now });
}

import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';
import type { Deps } from './deps';
import type { users } from './db/schema';

export type User = typeof users.$inferSelect;
/** admin — запрос пришёл на хост админки; mfaAt — когда в этой сессии подтверждён код 2FA. */
export type AppEnv = { Bindings: Deps; Variables: { user: User | null; sessionId: string | null; mfaAt: number | null; admin: boolean } };
export type C = Context<AppEnv>;

/** Ошибка API с кодом для клиента: { error: code, ...extra }. */
export class ApiError extends HTTPException {
  constructor(status: 400 | 401 | 402 | 403 | 404 | 409 | 410 | 413 | 422 | 429 | 503, public code: string, public extra: Record<string, unknown> = {}) {
    super(status, { message: code });
  }
}

export function requireUser(c: C): User {
  const u = c.get('user');
  if (!u) throw new ApiError(401, 'unauthorized');
  return u;
}

export async function readJson<T = Record<string, unknown>>(c: C): Promise<T> {
  const ct = c.req.header('content-type') || '';
  if (!ct.includes('application/json')) throw new ApiError(400, 'json_required');
  try {
    const body = await c.req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'bad_json');
    return body as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, 'bad_json');
  }
}

export const str = (v: unknown, max = 500): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

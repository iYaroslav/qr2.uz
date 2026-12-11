// Telegram Login — OpenID Connect (https://core.telegram.org/bots/telegram-login): Authorization Code + PKCE,
// client_secret_basic на токен-эндпоинте, id_token RS256 по JWKS Telegram. Только WebCrypto + fetch.
// Адреса — из https://oauth.telegram.org/.well-known/openid-configuration. Client ID = id бота (BotFather → Login Widget).
import { fromB64url } from './crypto';
import { IdTokenError } from './google';

export const TELEGRAM_ISSUER = 'https://oauth.telegram.org';
export const TELEGRAM_AUTH_URL = 'https://oauth.telegram.org/auth';
export const TELEGRAM_TOKEN_URL = 'https://oauth.telegram.org/token';
export const TELEGRAM_JWKS_URL = 'https://oauth.telegram.org/.well-known/jwks.json';

export interface TelegramClaims { id: string; name: string; username: string; picture: string | null }

/** Телефон (scope phone) не запрашиваем: он нужен не для входа, а лишь расширяет персональные данные. */
export function telegramAuthUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string; nonce: string }): string {
  const q = new URLSearchParams({
    client_id: p.clientId, redirect_uri: p.redirectUri, response_type: 'code', scope: 'openid profile',
    state: p.state, code_challenge: p.challenge, code_challenge_method: 'S256', nonce: p.nonce,
  });
  return `${TELEGRAM_AUTH_URL}?${q}`;
}

/** Обмен code на id_token; client_id:client_secret — в заголовке Basic. */
export async function exchangeTelegramCode(fetchFn: typeof fetch, p: { clientId: string; clientSecret: string; redirectUri: string; code: string; verifier: string }): Promise<string> {
  const basic = btoa(`${p.clientId}:${p.clientSecret}`);
  const res = await fetchFn(TELEGRAM_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${basic}` },
    body: new URLSearchParams({
      grant_type: 'authorization_code', code: p.code, redirect_uri: p.redirectUri, client_id: p.clientId, code_verifier: p.verifier,
    }).toString(),
  });
  const body = (await res.json().catch(() => null)) as { id_token?: string; error?: string } | null;
  if (!res.ok || !body?.id_token) throw new Error(`telegram token exchange ${res.status}: ${body?.error ?? 'no id_token'}`);
  return body.id_token;
}

type Jwk = JsonWebKey & { kid?: string };
let jwksCache: { keys: Jwk[]; until: number } | null = null;

async function telegramKey(fetchFn: typeof fetch, kid: string | undefined, now: number): Promise<Jwk | undefined> {
  const pick = (keys: Jwk[]) => (kid ? keys.find((k) => k.kid === kid) : keys.length === 1 ? keys[0] : undefined);
  const cached = jwksCache && jwksCache.until > now ? pick(jwksCache.keys) : undefined;
  if (cached) return cached;
  const res = await fetchFn(TELEGRAM_JWKS_URL);
  if (!res.ok) throw new Error(`telegram jwks ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  if (!Array.isArray(body.keys)) throw new Error('telegram jwks: no keys');
  jwksCache = { keys: body.keys, until: now + 3600 };
  return pick(body.keys);
}

/** Проверка id_token: подпись RS256 по JWKS, iss, aud (= Client ID), exp, nonce (если Telegram его вернул). */
export async function verifyTelegramIdToken(fetchFn: typeof fetch, idToken: string, p: { clientId: string; nonce: string; now: number }): Promise<TelegramClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new IdTokenError('malformed');
  const [h, b, sig] = parts as [string, string, string];
  let header: { alg?: string; kid?: string };
  let claims: Record<string, unknown>;
  try {
    header = JSON.parse(new TextDecoder().decode(fromB64url(h)));
    claims = JSON.parse(new TextDecoder().decode(fromB64url(b)));
  } catch {
    throw new IdTokenError('malformed');
  }
  if (header.alg !== 'RS256') throw new IdTokenError('alg');
  const jwk = await telegramKey(fetchFn, header.kid, p.now);
  if (!jwk) throw new IdTokenError('unknown kid');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(sig) as BufferSource, new TextEncoder().encode(`${h}.${b}`));
  if (!ok) throw new IdTokenError('signature');
  if (claims.iss !== TELEGRAM_ISSUER) throw new IdTokenError('iss');
  const aud = claims.aud;
  if (!(aud === p.clientId || (Array.isArray(aud) && aud.includes(p.clientId)))) throw new IdTokenError('aud');
  if (typeof claims.exp !== 'number' || claims.exp < p.now - 60) throw new IdTokenError('exp');
  // в ручном потоке Telegram nonce не гарантирует; если вернул — обязан совпасть (от подмены защищают state и PKCE)
  if (claims.nonce !== undefined && claims.nonce !== p.nonce) throw new IdTokenError('nonce');
  // id — числовой id пользователя Telegram (как и в прежнем виджете); sub — запасной, если он тоже числовой
  const rawId = claims.id ?? claims.sub;
  const id = typeof rawId === 'number' ? String(rawId) : rawId;
  if (typeof id !== 'string' || !/^\d{1,20}$/.test(id)) throw new IdTokenError('sub');
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  const name = (s(claims.name) || [s(claims.given_name), s(claims.family_name)].filter(Boolean).join(' ')).slice(0, 80);
  return { id, name, username: s(claims.preferred_username).slice(0, 64), picture: s(claims.picture) || null };
}

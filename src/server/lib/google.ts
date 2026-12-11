// Google OAuth 2.0: Authorization Code + PKCE, проверка id_token по JWKS Google. Только WebCrypto + fetch.
import { b64url, fromB64url } from './crypto';

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export interface GoogleClaims { sub: string; email: string | null; emailVerified: boolean; name: string; picture: string | null }

export async function pkceChallenge(verifier: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

export function googleAuthUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string; nonce: string }): string {
  const q = new URLSearchParams({
    client_id: p.clientId, redirect_uri: p.redirectUri, response_type: 'code', scope: 'openid email profile',
    state: p.state, code_challenge: p.challenge, code_challenge_method: 'S256', nonce: p.nonce, prompt: 'select_account',
  });
  return `${GOOGLE_AUTH_URL}?${q}`;
}

/** Обмен code на id_token (с code_verifier PKCE). */
export async function exchangeGoogleCode(fetchFn: typeof fetch, p: { clientId: string; clientSecret: string; redirectUri: string; code: string; verifier: string }): Promise<string> {
  const res = await fetchFn(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: p.code, client_id: p.clientId, client_secret: p.clientSecret, redirect_uri: p.redirectUri,
      grant_type: 'authorization_code', code_verifier: p.verifier,
    }).toString(),
  });
  const body = (await res.json().catch(() => null)) as { id_token?: string; error?: string } | null;
  if (!res.ok || !body?.id_token) throw new Error(`google token exchange ${res.status}: ${body?.error ?? 'no id_token'}`);
  return body.id_token;
}

type Jwk = JsonWebKey & { kid?: string };
let jwksCache: { keys: Jwk[]; until: number } | null = null;

async function googleKey(fetchFn: typeof fetch, kid: string, now: number): Promise<Jwk | undefined> {
  const cached = jwksCache && jwksCache.until > now ? jwksCache.keys.find((k) => k.kid === kid) : undefined;
  if (cached) return cached;
  // нет в кэше (или ключи сменились) — перечитываем
  const res = await fetchFn(GOOGLE_JWKS_URL);
  if (!res.ok) throw new Error(`google jwks ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  if (!Array.isArray(body.keys)) throw new Error('google jwks: no keys');
  jwksCache = { keys: body.keys, until: now + 3600 };
  return body.keys.find((k) => k.kid === kid);
}

export class IdTokenError extends Error {}

/** Проверка id_token: подпись RS256 ключом из JWKS Google, iss, aud, exp, nonce. */
export async function verifyGoogleIdToken(fetchFn: typeof fetch, idToken: string, p: { clientId: string; nonce: string; now: number }): Promise<GoogleClaims> {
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
  if (header.alg !== 'RS256' || !header.kid) throw new IdTokenError('alg');
  const jwk = await googleKey(fetchFn, header.kid, p.now);
  if (!jwk) throw new IdTokenError('unknown kid');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(sig) as BufferSource, new TextEncoder().encode(`${h}.${b}`));
  if (!ok) throw new IdTokenError('signature');
  if (!ISSUERS.includes(claims.iss as string)) throw new IdTokenError('iss');
  const aud = claims.aud;
  if (!(aud === p.clientId || (Array.isArray(aud) && aud.includes(p.clientId)))) throw new IdTokenError('aud');
  if (typeof claims.exp !== 'number' || claims.exp < p.now - 60) throw new IdTokenError('exp');
  if (claims.nonce !== p.nonce) throw new IdTokenError('nonce');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new IdTokenError('sub');
  const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : null;
  return {
    sub: claims.sub,
    email,
    emailVerified: email !== null && (claims.email_verified === true || claims.email_verified === 'true'),
    name: typeof claims.name === 'string' ? claims.name.slice(0, 80) : '',
    picture: typeof claims.picture === 'string' ? claims.picture : null,
  };
}

// Короткоживущие подписанные HttpOnly cookie (state OAuth, незавершённая регистрация).
// Формат: base64url(JSON) + '.' + HMAC(hashSecret, имя|тело). Внутри — exp (unix-секунды).
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { b64url, fromB64url, hmac } from './crypto';
import { nowSec } from './time';
import type { C } from '../http';

const PATH = '/api/auth';

export async function setSignedCookie(c: C, name: string, payload: Record<string, unknown>, ttl: number, path = PATH): Promise<void> {
  const body = b64url(new TextEncoder().encode(JSON.stringify({ ...payload, exp: nowSec() + ttl })));
  const sig = await hmac(c.env.hashSecret, `cookie:${name}|${body}`);
  setCookie(c, name, `${body}.${sig}`, { httpOnly: true, secure: c.env.secureCookies, sameSite: 'Lax', path, maxAge: ttl });
}

export async function readSignedCookie<T extends Record<string, unknown>>(c: C, name: string): Promise<T | null> {
  const raw = getCookie(c, name);
  if (!raw || raw.length > 4096) return null;
  const dot = raw.indexOf('.');
  if (dot < 1) return null;
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const want = await hmac(c.env.hashSecret, `cookie:${name}|${body}`);
  if (sig.length !== want.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const v = JSON.parse(new TextDecoder().decode(fromB64url(body))) as T & { exp?: number };
    if (typeof v.exp !== 'number' || v.exp < nowSec()) return null;
    return v;
  } catch {
    return null;
  }
}

export function clearSignedCookie(c: C, name: string, path = PATH): void {
  deleteCookie(c, name, { path, secure: c.env.secureCookies });
}

/** ?next= — только свой путь: «/…», не «//…», без «\» и пробельных/управляющих символов (браузер их выкидывает → «//»). */
export function safeNext(v: unknown): string {
  return typeof v === 'string' && v.length <= 500 && /^\/(?![/\\])[^\s\\\u0000-\u001f]*$/.test(v) ? v : '/app';
}

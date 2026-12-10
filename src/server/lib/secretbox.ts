// Шифрование небольших секретов (секрет TOTP админа) — AES-256-GCM, только WebCrypto.
// Ключ — 32 байта в base64/base64url (секрет окружения ADMIN_TOTP_KEY). Формат: v1.<iv>.<шифртекст+тег>.
// AAD привязывает шифртекст к владельцу: секрет одного админа не подставить другому.
import { b64url, fromB64url } from './crypto';

const enc = new TextEncoder();

export function parseKey(raw: string): Uint8Array {
  const s = raw.trim().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const bytes = fromB64url(s);
  if (bytes.length !== 32) throw new Error('ADMIN_TOTP_KEY must be 32 bytes in base64');
  return bytes;
}

async function importKey(raw: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', parseKey(raw) as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(keyRaw: string, plain: Uint8Array, aad: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, await importKey(keyRaw), plain as BufferSource));
  return `v1.${b64url(iv)}.${b64url(ct)}`;
}

/** Бросает исключение, если ключ не тот или данные повреждены. */
export async function open(keyRaw: string, sealed: string, aad: string): Promise<Uint8Array> {
  const [v, ivS, ctS] = sealed.split('.');
  if (v !== 'v1' || !ivS || !ctS) throw new Error('secretbox: unknown format');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(ivS) as BufferSource, additionalData: enc.encode(aad) }, await importKey(keyRaw), fromB64url(ctS) as BufferSource);
  return new Uint8Array(pt);
}

// TOTP (RFC 6238) поверх HOTP (RFC 4226), только WebCrypto. Секрет — байты; в приложение-аутентификатор
// уходит base32 (RFC 4648) в ссылке otpauth://.
export const TOTP_STEP = 30;
export const TOTP_DIGITS = 6;
/** Допуск по времени: ±1 шаг (±30 с) на расхождение часов. */
export const TOTP_WINDOW = 1;

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Uint8Array {
  const clean = s.toUpperCase().replace(/[\s=-]/g, '');
  const out: number[] = [];
  let bits = 0, value = 0;
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('base32: bad character');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export type TotpAlg = 'SHA-1' | 'SHA-256' | 'SHA-512';

/** HOTP: HMAC(secret, counter) → динамическое усечение → digits цифр. */
export async function hotp(secret: Uint8Array, counter: number, digits = TOTP_DIGITS, alg: TotpAlg = 'SHA-1'): Promise<string> {
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const key = await crypto.subtle.importKey('raw', secret as BufferSource, { name: 'HMAC', hash: alg }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const off = h[h.length - 1] & 0x0f;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export const totpStep = (unixSec: number, step = TOTP_STEP): number => Math.floor(unixSec / step);

export function totp(secret: Uint8Array, unixSec: number, o: { digits?: number; alg?: TotpAlg; step?: number } = {}): Promise<string> {
  return hotp(secret, totpStep(unixSec, o.step), o.digits, o.alg);
}

function eq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * Проверка кода: шаги now−1…now+1, принимается только шаг новее lastStep (тот же код дважды не пройдёт).
 * Возвращает принятый шаг или null.
 */
export async function verifyTotp(secret: Uint8Array, code: string, unixSec: number, lastStep: number): Promise<number | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const now = totpStep(unixSec);
  let hit: number | null = null;
  for (let s = now - TOTP_WINDOW; s <= now + TOTP_WINDOW; s++) {
    // сравниваем все шаги окна, без раннего выхода
    if (eq(await hotp(secret, s), code) && s > lastStep && hit === null) hit = s;
  }
  return hit;
}

export function otpauthUrl(secretB32: string, account: string, issuer = 'QR2.uz'): string {
  const label = encodeURIComponent(issuer) + ':' + encodeURIComponent(account);
  const q = new URLSearchParams({ secret: secretB32, issuer, algorithm: 'SHA1', digits: String(TOTP_DIGITS), period: String(TOTP_STEP) });
  return `otpauth://totp/${label}?${q}`;
}

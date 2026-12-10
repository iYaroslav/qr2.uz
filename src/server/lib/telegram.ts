// Telegram Login Widget: https://core.telegram.org/widgets/login#checking-authorization
// hash = hex(HMAC-SHA256(key = SHA256(bot_token), data_check_string)); data_check_string — поля (кроме hash),
// отсортированные по ключу, «key=value» через \n. auth_date — не старше суток.
const enc = new TextEncoder();

export interface TelegramUser { id: string; firstName: string; lastName: string; username: string }

export const TELEGRAM_FIELDS = ['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date', 'hash'] as const;
const MAX_AGE = 86400;

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function telegramHash(botToken: string, data: Record<string, string>): Promise<string> {
  const dcs = Object.keys(data).filter((k) => k !== 'hash').sort().map((k) => `${k}=${data[k]}`).join('\n');
  const secret = await crypto.subtle.digest('SHA-256', enc.encode(botToken));
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(dcs)));
}

/** Проверяет данные от Telegram. Возвращает пользователя или null (подделка, устарело, мусор). */
export async function verifyTelegramAuth(botToken: string, raw: unknown, now: number): Promise<TelegramUser | null> {
  if (!raw || typeof raw !== 'object') return null;
  const data: Record<string, string> = {};
  for (const k of TELEGRAM_FIELDS) {
    const v = (raw as Record<string, unknown>)[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v !== 'string' && typeof v !== 'number') return null;
    data[k] = String(v);
  }
  if (!data.hash || !data.id || !/^\d{1,20}$/.test(data.id) || !data.auth_date) return null;
  const authDate = Number(data.auth_date);
  if (!Number.isFinite(authDate) || now - authDate > MAX_AGE || authDate - now > 300) return null;
  const want = await telegramHash(botToken, data);
  const got = data.hash.toLowerCase();
  if (got.length !== want.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  if (diff !== 0) return null;
  return { id: data.id, firstName: data.first_name ?? '', lastName: data.last_name ?? '', username: data.username ?? '' };
}

/** Адрес входа без виджета на странице: после входа Telegram вернёт на return_to с #tgAuthResult=<base64 JSON>. */
export function telegramAuthUrl(botToken: string, origin: string, returnTo: string): string {
  const botId = botToken.split(':')[0] ?? '';
  const q = new URLSearchParams({ bot_id: botId, origin, request_access: 'write', return_to: returnTo });
  return `https://oauth.telegram.org/auth?${q}`;
}

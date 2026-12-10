// Минимальный разбор User-Agent: тип устройства, ОС, браузер. Сам UA не хранится.
export interface UaInfo { device: 'mobile' | 'tablet' | 'desktop'; os: string; browser: string; bot: boolean }

const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|vkshare|skypeuripreview|curl|wget|python-requests|httpclient|headless|lighthouse/i;

export function parseUa(ua: string): UaInfo {
  const bot = !ua || BOT_RE.test(ua);
  let os = 'other';
  if (/iPhone|iPad|iPod/.test(ua)) os = 'ios';
  else if (/Android/.test(ua)) os = 'android';
  else if (/Windows NT/.test(ua)) os = 'windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = /Mobile/.test(ua) ? 'ios' : 'macos';
  else if (/CrOS/.test(ua)) os = 'chromeos';
  else if (/Linux/.test(ua)) os = 'linux';

  let device: UaInfo['device'] = 'desktop';
  if (/iPad|Tablet/.test(ua) || (os === 'android' && !/Mobile/.test(ua))) device = 'tablet';
  else if (/Mobi|iPhone|iPod|Android/.test(ua)) device = 'mobile';

  let browser = 'other';
  if (/Telegram/i.test(ua)) browser = 'telegram';
  else if (/Instagram/.test(ua)) browser = 'instagram';
  else if (/FBAN|FBAV/.test(ua)) browser = 'facebook';
  else if (/YaBrowser|YaApp/.test(ua)) browser = 'yandex';
  else if (/SamsungBrowser/.test(ua)) browser = 'samsung';
  else if (/OPR\/|Opera/.test(ua)) browser = 'opera';
  else if (/Edg\//.test(ua)) browser = 'edge';
  else if (/Firefox|FxiOS/.test(ua)) browser = 'firefox';
  else if (/Chrome|CriOS/.test(ua)) browser = 'chrome';
  else if (/Safari/.test(ua)) browser = 'safari';
  return { device, os, browser, bot };
}

/** Только хост реферера, без пути и query. */
export function referrerHost(ref: string | null | undefined, selfHost: string): string {
  if (!ref) return '';
  try {
    const u = new URL(ref);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    return h === selfHost ? '' : h.slice(0, 120);
  } catch {
    return '';
  }
}

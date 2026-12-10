// Проверка адреса назначения: только http/https, без петель на сам сервис.
export type UrlProblem = 'empty' | 'invalid' | 'scheme' | 'loop' | 'long' | 'local';

export function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return 'https://' + s;
  return s;
}

export function urlProblem(raw: string, selfHosts: string[]): UrlProblem | null {
  if (!raw.trim()) return 'empty';
  if (raw.length > 2048) return 'long';
  let u: URL;
  try {
    u = new URL(normalizeUrl(raw));
  } catch {
    return 'invalid';
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'scheme';
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') && host !== 'localhost') return 'invalid';
  if (host === 'localhost' || /^(127\.|10\.|192\.168\.|0\.|169\.254\.)/.test(host) || host === '[::1]') return 'local';
  if (selfHosts.some((h) => host === h || host.endsWith('.' + h))) return 'loop';
  if (u.username || u.password) return 'invalid';
  return null;
}

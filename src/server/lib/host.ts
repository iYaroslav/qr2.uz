// Разделение по хосту: админка живёт только на ADMIN_HOST (прод — root.qr2.uz), сайт и редиректор — на остальных.
import type { Deps } from '../deps';

/**
 * Хост запроса — из URL (на Cloudflare его нельзя подменить заголовком). Только для локальной разработки
 * (DEV_HOST_HEADER=1 в .dev.vars): wrangler dev переписывает Host, поэтому vite-прокси админки передаёт его в x-qr2-host.
 */
export function requestHost(deps: Deps, req: Request): string {
  if (deps.devHostHeader) {
    const h = req.headers.get('x-qr2-host');
    if (h) return h.split(':')[0].toLowerCase();
  }
  return new URL(req.url).hostname.toLowerCase();
}

export function isAdminHost(deps: Deps, req: Request): boolean {
  return !!deps.adminHost && requestHost(deps, req) === deps.adminHost;
}

/** Боты на хост админки не пускаются вовсе: поисковые, SEO-, AI-краулеры, превью мессенджеров, пустой UA. */
export const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|bytespider/i;

export function isBot(deps: Deps, req: Request): boolean {
  const ua = (req.headers.get('user-agent') || '').trim();
  return !ua || BOT_UA.test(ua) || deps.verifiedBot(req);
}

export const NOINDEX = 'noindex, nofollow, noarchive, nosnippet';

// Слаги коротких ссылок живут в корне qr2.uz/<slug>, поэтому все пути приложения зарезервированы.
export const APP_ROUTES = ['app', 'api', 'login', 'signup', 'pricing', 'terms', 'privacy', 'assets', 'b', 'r'] as const;

export const RESERVED_SLUGS = new Set<string>([
  ...APP_ROUTES,
  'admin', 'auth', 'logout', 'register', 'account', 'dashboard', 'links', 'link', 'qr', 'qrcodes', 'pages', 'bio', 'domains',
  'billing', 'payments', 'settings', 'stats', 'new', 'edit', 'help', 'support', 'about', 'blog', 'docs', 'status', 'static',
  'public', 'www', 'mail', 'cdn', 'go', 'click', 'payme', 'uzum', 'webhook', 'webhooks', 'oauth', 'callback', 'report',
  'abuse', 'contact', 'robots', 'sitemap', 'favicon', 'manifest', 'health', 'null', 'undefined', 'index', 'home', 'qr2',
]);

export const SLUG_MIN = 3;
export const SLUG_MAX = 64;
export const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

export type SlugProblem = 'short' | 'long' | 'chars' | 'reserved';

export function slugProblem(slug: string): SlugProblem | null {
  if (slug.length < SLUG_MIN) return 'short';
  if (slug.length > SLUG_MAX) return 'long';
  if (!SLUG_RE.test(slug)) return 'chars';
  if (RESERVED_SLUGS.has(slug.toLowerCase())) return 'reserved';
  return null;
}

/** Может ли путь вида /<seg> быть короткой ссылкой (без проверки зарезервированности). */
export function looksLikeSlug(seg: string): boolean {
  return seg.length >= SLUG_MIN && seg.length <= SLUG_MAX && SLUG_RE.test(seg);
}

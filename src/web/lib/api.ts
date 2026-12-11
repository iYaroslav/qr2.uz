// Клиент API. Ошибки не глотаем: любой не-2xx — ApiErr с кодом из ответа сервера.
export class ApiErr extends Error {
  constructor(public status: number, public code: string, public extra: Record<string, unknown> = {}) {
    super(`${status} ${code}`);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiErr(0, 'network');
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { throw new ApiErr(res.status, 'bad_response'); }
  }
  if (!res.ok) {
    const d = (data || {}) as { error?: string } & Record<string, unknown>;
    throw new ApiErr(res.status, d.error || 'http_' + res.status, d);
  }
  return data as T;
}

export const api = {
  get: <T>(p: string) => call<T>('GET', p),
  post: <T>(p: string, b: unknown = {}) => call<T>('POST', p, b),
  patch: <T>(p: string, b: unknown) => call<T>('PATCH', p, b),
  put: <T>(p: string, b: unknown) => call<T>('PUT', p, b),
  del: <T>(p: string, b?: unknown) => call<T>('DELETE', p, b),
};

// ── типы ответов ──────────────────────────────────────────────
export type PlanId = 'free' | 'start' | 'business' | 'pro';
export type LinkStatus = 'active' | 'disabled' | 'expired' | 'blocked';

export interface QrConfig {
  style?: 'brand' | 'square' | 'dots';
  eyes?: 'rounded' | 'square' | 'circle';
  fg?: string;
  bg?: string;
  eye?: string;
  logo?: boolean;
  frame?: boolean;
  caption?: string;
  name?: string;
}

export interface Link {
  id: string; slug: string; shortUrl: string; url: string; title: string; tags: string[];
  hasPassword: boolean; expiresAt: number | null; disabled: boolean; blocked: boolean; blockedReason: string | null;
  status: LinkStatus; qr: QrConfig | null; clicks: number; createdAt: number; updatedAt: number;
}

export interface Limits {
  linksPerMonth: number; customSlugsPerMonth: number | null; qrPerMonth: number; historyDays: number; tags: number | null;
  bioPages: number; domains: number; team: number; editDestination: boolean; expiryAndPassword: boolean; qrLogoAndSvg: boolean;
  csvExport: boolean; csvImport: number; api: number; regionsTop: number | null;
}

export interface Me {
  user: { id: string; phone: string | null; email: string | null; name: string; company: string; lang: 'ru' | 'uz'; isAdmin: boolean; createdAt: number; plan: PlanId; planUntil: number | null; hasPassword: boolean; avatar: string | null };
  limits: Limits;
  usage: { linksTotal: number; linksMonth: number; customSlugsMonth: number; qrMonth: number; qrTotal: number };
}

export interface KV { key: string; count: number }

export interface StatsReport {
  period: { days: number; from: string; limited: boolean; historyDays: number };
  totals: { clicks: number; unique: number; scans: number; mobile: number };
  prev: { clicks: number; unique: number; scans: number; mobile: number };
  series: { day: string; clicks: number; scans: number }[];
  hours: number[];
  regions: KV[]; regionsLocked: boolean; countries: KV[];
  devices: KV[]; os: KV[]; browsers: KV[]; referrers: KV[]; sources: KV[];
}

export interface LinkStats extends StatsReport { link: Link }
export interface Overview extends StatsReport { top: (Link & { periodClicks: number })[]; recent: Link[]; linksTotal: number }

export interface LinksPage { items: Link[]; total: number; page: number; pageSize: number; tags: string[] }

export interface AppConfig {
  auth: { phonePassword: boolean; sms: boolean; telegram: boolean; google: boolean; email: boolean };
  payments: { click: boolean; payme: boolean; uzum: boolean };
  plans: { id: PlanId; priceMonth: number; priceYearMonthly: number; limits: Limits }[];
  shortHost: string;
}

/** Способ входа (GET /api/me/identities). */
export type AuthProvider = 'phone' | 'google' | 'telegram' | 'email';
export interface Identity { id: string; provider: AuthProvider; label: string; createdAt: number }

/** Итог входа внешним способом: ok — вошли; new — аккаунт создан; pending — нужно согласие; linked — способ привязан. */
export interface AuthOutcome { result: 'ok' | 'new' | 'pending' | 'linked' | 'mfa'; next: string }

export interface Billing {
  plan: PlanId; planUntil: number | null;
  subscription: { plan: PlanId; period: 'month' | 'year'; status: string; currentPeriodEnd: number } | null;
  invoices: { id: string; number: string; plan: PlanId; period: 'month' | 'year'; amount: number; status: string; provider: string; createdAt: number; paidAt: number | null }[];
  providers: { click: boolean; payme: boolean; uzum: boolean };
}

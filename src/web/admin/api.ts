// Клиент API админки: тот же fetch, но 401/403 (сессия или 2FA устарели) сообщают «шлюзу» перепроверить вход.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiErr, type PlanId } from '../lib/api';

export const AUTH_EVENT = 'qr2-admin-auth';

const AUTH_CODES = new Set(['unauthorized', 'mfa_required', 'mfa_setup_required', 'forbidden']);

async function wrap<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiErr && AUTH_CODES.has(e.code)) window.dispatchEvent(new Event(AUTH_EVENT));
    throw e;
  }
}

export const adm = {
  get: <T>(p: string) => wrap(api.get<T>('/admin' + p)),
  post: <T>(p: string, b: unknown = {}) => wrap(api.post<T>('/admin' + p, b)),
  patch: <T>(p: string, b: unknown) => wrap(api.patch<T>('/admin' + p, b)),
};

/** Загрузка GET-ресурса админки: { data, error, loading, reload }. */
export function useAdm<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(!!path);
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const my = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const d = await adm.get<T>(path);
      if (my === seq.current) setData(d);
    } catch (e) {
      console.error('GET /admin' + path, e);
      if (my === seq.current) setError(e);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => { void load(); }, [load]);
  return { data, setData, error, loading, reload: load };
}

/** Текст ошибки админки. */
export function admErr(e: unknown): string {
  if (!(e instanceof ApiErr)) return 'Ошибка сервера. Повторите позже.';
  const M: Record<string, string> = {
    network: 'Нет соединения. Проверьте интернет и повторите.',
    bad_credentials: 'Неверный номер или пароль.',
    phone_invalid: 'Проверьте номер: +998 и 9 цифр.',
    rate_limited: 'Слишком много попыток. Подождите и повторите.',
    code_invalid: 'Неверный код.' + (typeof e.extra.attemptsLeft === 'number' ? ` Осталось попыток: ${e.extra.attemptsLeft}.` : ''),
    mfa_locked: `Ввод кода заблокирован после 5 ошибок. Повторите через ${Math.ceil(Number(e.extra.retryAfter || 900) / 60)} мин.`,
    admin_key_missing: 'На сервере не задан ключ ADMIN_TOTP_KEY — 2FA настроить нельзя.',
    mfa_already_set: '2FA уже настроена.',
    plan_invalid: 'Выберите тариф.',
    until_past: 'Дата окончания уже прошла.',
    until_invalid: 'Проверьте дату окончания.',
    cannot_block_self: 'Себя заблокировать нельзя.',
    already_blocked: 'Пользователь уже заблокирован.',
    not_blocked: 'Пользователь не заблокирован.',
    not_found: 'Не найдено.',
    bad_origin: 'Запрос отклонён (чужой источник).',
    internal: 'Ошибка сервера. Повторите позже.',
  };
  return M[e.code] ?? `Ошибка: ${e.code}`;
}

// ── типы ответов ──────────────────────────────────────────────
export type Segment = 'new' | 'hot' | 'warm' | 'cooling' | 'sleeping' | 'churned';
export interface Flags { paying: boolean; expiring: boolean; atLimit: boolean }

export interface Session { user: { id: string; name: string; phone: string | null; email: string | null; avatar: string | null }; state: 'setup' | 'verify' | 'ok'; lockedUntil: number | null; backupLeft: number | null; mfaUntil: number | null }

export interface Summary {
  period: { days: number; from: string };
  users: { total: number; new7: number; new30: number; newPeriod: number; active7: number; blocked: number };
  paying: { plan: PlanId; n: number }[];
  clicks: { total: number; series: { day: string; clicks: number; scans: number }[] };
  revenue: { total: number; period: number; invoices: number };
  segments: { segment: Segment; n: number }[];
  segmentsAt: number | null;
  flags: { expiring: number; atLimit: number };
  reportsOpen: number;
}

export interface UserRow {
  id: string; name: string; avatar: string | null; phone: string | null; email: string | null; company: string; plan: PlanId; planUntil: number | null;
  createdAt: number; lastSeenAt: number | null; blocked: boolean; isAdmin: boolean; segment: Segment | null; flags: Flags;
  links: number; clicks: number; providers: string[];
}
export interface UsersPage { total: number; page: number; pageSize: number; items: UserRow[] }

export interface UserEvent { id: number; ts: number; type: string; meta: Record<string, unknown> }
export interface AuditItem { id: number; ts: number; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; admin: string }

export interface UserCard {
  user: {
    id: string; name: string; avatar: string | null; phone: string | null; email: string | null; company: string; lang: string; createdAt: number; lastSeenAt: number | null;
    plan: PlanId; planUntil: number | null; effectivePlan: PlanId; isAdmin: boolean; hasPassword: boolean; twoFa: boolean; blockedAt: number | null; blockedReason: string | null;
    consentVersion: string; consentAt: number;
  };
  identities: { provider: string; label: string; createdAt: number }[];
  segment: { segment: Segment; flags: Flags; lastActiveAt: number | null; events7: number; events30: number; clicks30: number; clicksPrev30: number; computedAt: number } | null;
  billing: {
    subscription: { plan: PlanId; period: string; status: string; currentPeriodEnd: number } | null;
    invoices: { id: string; number: string; plan: PlanId; period: string; amount: number; status: string; provider: string; createdAt: number; paidAt: number | null }[];
  };
  links: { total: number; blocked: number; disabled: number; qr: number; clicks: number; top: { id: string; slug: string; title: string; url: string; clicks: number; status: string; createdAt: number }[] };
  bio: { slug: string; publishedAt: number | null } | null;
  clicks30: { total: number; series: { day: string; clicks: number }[] };
  sessions: { kind: string; device: string; createdAt: number; expiresAt: number; mfa: boolean }[];
  events: UserEvent[];
  audit: AuditItem[];
}

export interface FeedItem extends UserEvent { user: { id: string; name: string; phone: string | null; email: string | null } }
export interface Feed { items: FeedItem[]; next: number | null }

export interface Report { id: string; slug: string; reason: string; text: string; createdAt: number; resolved: boolean; link: { url: string; blocked: boolean; blockedReason: string | null; ownerId: string } | null }
export interface AdminLink { id: string; slug: string; url: string; title: string; clicks: number; blocked: boolean; blockedReason: string | null; status: string; owner: { id: string; name: string; phone: string | null; email: string | null } }
export interface AuditRow extends AuditItem { targetType: string; targetId: string; target: string | null }

// ── подписи ───────────────────────────────────────────────────
export const PLAN_RU: Record<string, string> = { free: 'Бесплатный', start: 'Старт', business: 'Бизнес', pro: 'Про' };

/** Сегмент: подпись, класс бейджа, пояснение правила (пороги — src/server/lib/segments.ts). */
export const SEG: Record<Segment, { label: string; cls: string; rule: string }> = {
  new: { label: 'Новый', cls: 'b-info', rule: 'Зарегистрирован меньше 7 дней назад.' },
  hot: { label: 'Горячий', cls: 'b-err', rule: 'Заходил в кабинет за последние 7 дней или переходы по ссылкам растут (≥ 100 за 30 дней и больше прошлых 30 дней на 20 %).' },
  warm: { label: 'Тёплый', cls: 'b-warn', rule: 'Активность 8–30 дней назад или ссылки живые (≥ 30 переходов за 30 дней).' },
  cooling: { label: 'Остывает', cls: 'b-acc', rule: '31–60 дней без активности или переходы упали больше чем вдвое.' },
  sleeping: { label: 'Спящий', cls: 'b-out', rule: 'Больше 60 дней без активности, ссылки почти без переходов.' },
  churned: { label: 'Ушёл', cls: 'b-out seg-churned', rule: 'Больше 120 дней без активности, тариф бесплатный или истёк.' },
};
export const SEG_ORDER: Segment[] = ['new', 'hot', 'warm', 'cooling', 'sleeping', 'churned'];

export const FLAG_RU: Record<string, string> = { paying: 'Платящий', free: 'Бесплатный', expiring: 'Тариф скоро истекает', at_limit: 'Упёрся в лимит' };

export const PROVIDER_RU: Record<string, string> = { phone: 'Телефон', google: 'Google', telegram: 'Telegram', email: 'Почта' };

export const EVENT_RU: Record<string, string> = {
  login: 'Вход', register: 'Регистрация', link_create: 'Создал ссылку', link_update: 'Изменил ссылку', link_delete: 'Удалил ссылку',
  bio_publish: 'Опубликовал bio', plan_change: 'Смена тарифа', payment: 'Оплата',
  '2fa_enable': 'Включил 2FA', '2fa_disable': 'Отключил 2FA', '2fa_backup_login': 'Вход по резервному коду', '2fa_backup_regen': 'Новые резервные коды',
};

export const ACTION_RU: Record<string, string> = {
  'admin.login': 'Вход в админку', '2fa.enable': 'Включил 2FA', '2fa.backup_used': 'Вход по резервному коду', '2fa.backup_regenerate': 'Новые резервные коды',
  'user.plan': 'Сменил тариф', 'user.block': 'Заблокировал пользователя', 'user.unblock': 'Разблокировал пользователя', 'user.revoke_sessions': 'Завершил сеансы',
  'users.export': 'Выгрузил CSV', 'segments.recompute': 'Пересчитал сегменты', 'report.resolve': 'Отклонил жалобу', 'link.block': 'Заблокировал ссылку', 'link.unblock': 'Разблокировал ссылку',
};

export const REASON_RU: Record<string, string> = { phishing: 'Фишинг', malware: 'Вредоносное ПО', spam: 'Спам', illegal: 'Незаконное', other: 'Другое' };

/** Краткое описание события: «menu-cafe», «Старт до 12.01.2027», «49 000 сум». */
export function eventMeta(e: { type: string; meta: Record<string, unknown> }): string {
  const m = e.meta;
  const parts: string[] = [];
  if (typeof m.provider === 'string') parts.push(PROVIDER_RU[m.provider] ?? m.provider);
  if (typeof m.slug === 'string') parts.push(m.slug);
  if (typeof m.bulk === 'string') parts.push(`массово: ${m.bulk}, ${m.count}`);
  if (typeof m.plan === 'string') parts.push(PLAN_RU[m.plan] ?? m.plan);
  if (typeof m.amount === 'number') parts.push(String(m.amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' сум');
  if (m.by === 'admin') parts.push('админом');
  return parts.join(' · ');
}

export function userName(u: { name: string; phone: string | null; email: string | null }): string {
  if (u.name) return u.name;
  if (u.phone) return '+' + u.phone;
  return u.email || '—';
}

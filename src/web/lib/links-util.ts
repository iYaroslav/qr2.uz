// Общие помощники экранов ссылок (дашборд, список, редактор): проверка адреса, статус, CSV.
import type { Link, QrConfig } from './api';
import type { Lang } from './prefs';

export type UrlProblem = 'empty' | 'invalid' | 'scheme' | 'loop' | 'long' | 'local';

/** Как на сервере (src/server/lib/url.ts): без схемы — подставляем https://. */
export function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return 'https://' + s;
  return s;
}

/** Клиентская проверка адреса назначения — те же правила, что у сервера (сервер всё равно проверит). */
export function urlProblem(raw: string, selfHost = 'qr2.uz'): UrlProblem | null {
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
  if (/\s/.test(raw.trim())) return 'invalid';
  if (host === 'localhost' || /^(127\.|10\.|192\.168\.|0\.|169\.254\.)/.test(host) || host === '[::1]') return 'local';
  if (host === selfHost || host.endsWith('.' + selfHost)) return 'loop';
  if (u.username || u.password) return 'invalid';
  return null;
}

/** «qr2.uz/slug» без схемы. */
export const shortLabel = (l: Pick<Link, 'shortUrl'>) => l.shortUrl.replace(/^https?:\/\//, '');

export type BadgeKind = 'active' | 'expired' | 'disabled' | 'blocked' | 'password';

/** Бейдж статуса, как в прототипе Links: пароль показываем у активных ссылок. */
export function badgeKind(l: Link): BadgeKind {
  if (l.status !== 'active') return l.status;
  return l.hasPassword ? 'password' : 'active';
}

export const BADGES: Record<BadgeKind, { ru: string; uz: string; cls: string; icon: string }> = {
  active: { ru: 'Активна', uz: 'Faol', cls: 'badge b-ok', icon: 'dot' },
  expired: { ru: 'Истекла', uz: 'Muddati tugagan', cls: 'badge b-warn', icon: 'i i12 i-clock' },
  disabled: { ru: 'Отключена', uz: 'O‘chirilgan', cls: 'badge b-out', icon: 'i i12 i-power' },
  blocked: { ru: 'Заблокирована', uz: 'Bloklangan', cls: 'badge b-err', icon: 'i i12 i-ban' },
  password: { ru: 'С паролем', uz: 'Parolli', cls: 'badge b-info', icon: 'i i12 i-lock' },
};

export const badgeLabel = (k: BadgeKind, lang: Lang) => BADGES[k][lang];

// ── CSV ───────────────────────────────────────────────────────
/** Ячейка CSV: кавычки при необходимости + защита от формул в Excel. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return /[",;\n\r]/.test(s) || s !== String(v) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvBuild(rows: (string | number)[][]): string {
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Разбор CSV (RFC 4180): разделитель — запятая или точка с запятой (по первой строке). */
export function csvParse(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) out.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) out.push(row);
  return out;
}

/** Скачать текст как файл. */
export function downloadText(name: string, text: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── плюрализация, тарифы ──────────────────────────────────────
/** 1 ссылка, 2 ссылки, 5 ссылок. */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b === 1) return forms[0];
  if (b >= 2 && b <= 4) return forms[1];
  return forms[2];
}

/** Ссылка из списка: + сканы QR за всё время (GET /links). */
export type LinkX = Link & { scans?: number };

// ── UTM ───────────────────────────────────────────────────────
export const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'] as const;
export type Utm = Record<(typeof UTM_KEYS)[number], string>;
export const UTM_EMPTY: Utm = { source: '', medium: '', campaign: '', term: '', content: '' };

/** Отделяет utm_* от адреса: { base, utm }. Остальные параметры и якорь не трогаем. */
export function splitUtm(url: string): { base: string; utm: Utm; has: boolean } {
  const utm = { ...UTM_EMPTY };
  const hashAt = url.indexOf('#');
  const hash = hashAt >= 0 ? url.slice(hashAt) : '';
  const noHash = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const qAt = noHash.indexOf('?');
  if (qAt < 0) return { base: url, utm, has: false };
  const keep: string[] = [];
  let has = false;
  for (const part of noHash.slice(qAt + 1).split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const k = eq >= 0 ? part.slice(0, eq) : part;
    const m = /^utm_(source|medium|campaign|term|content)$/i.exec(k);
    if (m) {
      has = true;
      try { utm[m[1].toLowerCase() as keyof Utm] = decodeURIComponent((eq >= 0 ? part.slice(eq + 1) : '').replace(/\+/g, ' ')); } catch { utm[m[1].toLowerCase() as keyof Utm] = part.slice(eq + 1); }
    } else keep.push(part);
  }
  return { base: noHash.slice(0, qAt) + (keep.length ? '?' + keep.join('&') : '') + hash, utm, has };
}

/** Строка utm-параметров для добавления к адресу: «?utm_source=…» или «&utm_source=…». */
export function utmQuery(base: string, utm: Utm): string {
  const q = UTM_KEYS.filter((k) => utm[k].trim()).map((k) => 'utm_' + k + '=' + encodeURIComponent(utm[k].trim()));
  if (!q.length) return '';
  const noHash = base.split('#')[0];
  return (noHash.includes('?') ? (noHash.endsWith('?') || noHash.endsWith('&') ? '' : '&') : '?') + q.join('&');
}

/** Адрес с метками: метки — перед якорем. */
export function withUtm(base: string, utm: Utm): string {
  const q = utmQuery(base, utm);
  if (!q) return base;
  const at = base.indexOf('#');
  return at >= 0 ? base.slice(0, at) + q + base.slice(at) : base + q;
}

// ── даты (Asia/Tashkent, UTC+5 без перехода) ──────────────────
const TZ = 5 * 3600;
/** unix → { date: 'YYYY-MM-DD', time: 'HH:MM' } по Ташкенту. */
export function tashParts(ts: number): { date: string; time: string } {
  const iso = new Date((ts + TZ) * 1000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}
/** 'YYYY-MM-DD' + 'HH:MM' по Ташкенту → unix. NaN, если не разобрать. */
export function tashTs(date: string, time: string): number {
  const ms = Date.parse(`${date}T${time || '00:00'}:00Z`);
  return Number.isNaN(ms) ? NaN : ms / 1000 - TZ;
}
/** Сегодня по Ташкенту, 'YYYY-MM-DD'. */
export const tashToday = () => tashParts(Math.floor(Date.now() / 1000)).date;
/** Сдвиг дня 'YYYY-MM-DD' на n суток. */
export function addDay(day: string, n: number): string {
  return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400_000).toISOString().slice(0, 10);
}
/** Разница в сутках b − a. */
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400_000);
/** 'YYYY-MM-DD' → 'DD.MM.YYYY'. */
export const fmtIsoDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

// ── статистика: подписи ──────────────────────────────────────
const DEV: Record<string, [string, string]> = { mobile: ['Смартфон', 'Smartfon'], desktop: ['Компьютер', 'Kompyuter'], tablet: ['Планшет', 'Planshet'] };
const OS: Record<string, string> = { android: 'Android', ios: 'iOS', windows: 'Windows', macos: 'macOS', linux: 'Linux', chromeos: 'ChromeOS' };
const BR: Record<string, string> = { chrome: 'Chrome', safari: 'Safari', firefox: 'Firefox', edge: 'Edge', opera: 'Opera', yandex: 'Yandex', samsung: 'Samsung Internet', telegram: 'Telegram (in-app)', instagram: 'Instagram (in-app)', facebook: 'Facebook (in-app)' };
const OTHER: [string, string] = ['Другие', 'Boshqalar'];

export function uaLabel(kind: 'devices' | 'os' | 'browsers', key: string, lang: Lang): string {
  const i = lang === 'ru' ? 0 : 1;
  if (kind === 'devices') return DEV[key]?.[i] ?? OTHER[i];
  const m = kind === 'os' ? OS : BR;
  return m[key] ?? OTHER[i];
}

/** Хост реферера → понятное имя и иконка. */
export function refLabel(host: string, lang: Lang): { name: string; icon: string } {
  const h = host.toLowerCase();
  const ru = lang === 'ru';
  if (h === 'direct' || !h) return { name: ru ? 'Прямой переход' : 'To‘g‘ridan-to‘g‘ri', icon: 'link' };
  if (/(^|\.)instagram\.com$/.test(h)) return { name: 'Instagram', icon: 'instagram' };
  if (/(^|\.)(t\.me|telegram\.org|telegram\.me)$/.test(h)) return { name: 'Telegram', icon: 'send' };
  if (/(^|\.)google\.[a-z.]+$/.test(h)) return { name: 'Google', icon: 'search' };
  if (/(^|\.)(yandex\.[a-z.]+|ya\.ru)$/.test(h)) return { name: ru ? 'Яндекс' : 'Yandex', icon: 'search' };
  if (/(^|\.)(facebook\.com|fb\.com)$/.test(h)) return { name: 'Facebook', icon: 'globe' };
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(h)) return { name: 'YouTube', icon: 'youtube' };
  return { name: h, icon: 'globe' };
}

/** Название страны по ISO-коду на языке интерфейса. */
export function countryName(code: string, lang: Lang): string {
  if (!code || code === '??') return lang === 'ru' ? 'Не определена' : 'Aniqlanmagan';
  try {
    return new Intl.DisplayNames([lang === 'ru' ? 'ru' : 'uz'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

// ── шаблон стиля QR (хранится в браузере) ─────────────────────
const TPL_KEY = 'qr2.qrTemplate';
/** Стиль QR по умолчанию для новых кодов: сохранённый шаблон или фирменный без рамки. */
export function loadQrTemplate(): QrConfig {
  try {
    const raw = localStorage.getItem(TPL_KEY);
    if (raw) {
      const c = JSON.parse(raw) as QrConfig;
      if (c && typeof c === 'object') return { style: c.style, eyes: c.eyes, fg: c.fg, bg: c.bg, logo: !!c.logo, frame: !!c.frame, caption: c.caption };
    }
  } catch (e) {
    console.error('qr template read', e);
  }
  return { style: 'brand', eyes: 'rounded', fg: '#0a0a0b', bg: '#ffffff', logo: false, frame: false, caption: '' };
}
export function saveQrTemplate(c: QrConfig): void {
  const { name: _n, ...rest } = c;
  localStorage.setItem(TPL_KEY, JSON.stringify(rest));
}

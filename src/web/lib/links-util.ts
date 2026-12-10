// Общие помощники экранов ссылок (дашборд, список, редактор): проверка адреса, статус, CSV.
import type { Link } from './api';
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

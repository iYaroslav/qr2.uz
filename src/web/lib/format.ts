// Форматы по README дизайна: ДД.ММ.ГГГГ, Asia/Tashkent, разделитель тысяч — неразрывный пробел.
import type { Lang } from './prefs';

const NBSP = ' ';

export function fmtNum(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

export function fmtSum(n: number, lang: Lang): string {
  return fmtNum(n) + NBSP + (lang === 'ru' ? 'сум' : 'so‘m');
}

export function fmtPct(part: number, total: number): string {
  if (!total) return '0%';
  const v = (part / total) * 100;
  return (v >= 10 || v === 0 ? Math.round(v) : Math.round(v * 10) / 10).toString().replace('.', ',') + '%';
}

const TZ = 'Asia/Tashkent';

function parts(ts: number) {
  const d = new Date(ts * 1000);
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return { y: g('year'), m: g('month'), d: g('day'), hh: g('hour'), mm: g('minute') };
}

export function fmtDate(ts: number): string {
  const p = parts(ts);
  return `${p.d}.${p.m}.${p.y}`;
}

export function fmtDateTime(ts: number): string {
  const p = parts(ts);
  return `${p.d}.${p.m}.${p.y} ${p.hh}:${p.mm}`;
}

/** «5 мин назад», «вчера», иначе ДД.ММ */
export function fmtAgo(ts: number, lang: Lang): string {
  const s = Math.floor(Date.now() / 1000) - ts;
  const ru = lang === 'ru';
  if (s < 60) return ru ? 'только что' : 'hozirgina';
  if (s < 3600) return ru ? `${Math.floor(s / 60)} мин назад` : `${Math.floor(s / 60)} daq. oldin`;
  if (s < 86400) return ru ? `${Math.floor(s / 3600)} ч назад` : `${Math.floor(s / 3600)} soat oldin`;
  if (s < 2 * 86400) return ru ? 'вчера' : 'kecha';
  const p = parts(ts);
  return `${p.d}.${p.m}`;
}

/** 'YYYY-MM-DD' → 'DD.MM' */
export function fmtDay(day: string): string {
  return `${day.slice(8, 10)}.${day.slice(5, 7)}`;
}

/** +998 90 123-45-67 */
/** Как показать пользователя: имя, иначе телефон, иначе почта. */
export function userLabel(u: { name: string; phone: string | null; email: string | null }): string {
  return u.name || fmtPhone(u.phone) || u.email || '';
}

export function fmtPhone(digits: string | null | undefined): string {
  if (!digits) return '';
  const d = digits.replace(/\D/g, '');
  if (d.length !== 12) return '+' + d;
  return `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)}-${d.slice(8, 10)}-${d.slice(10, 12)}`;
}

/** Маска ввода телефона: всегда «+998 », дальше XX XXX-XX-XX. */
export function maskPhone(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('998')) d = d.slice(3);
  d = d.slice(0, 9);
  let out = '+998';
  if (d.length) out += ' ' + d.slice(0, 2);
  if (d.length > 2) out += ' ' + d.slice(2, 5);
  if (d.length > 5) out += '-' + d.slice(5, 7);
  if (d.length > 7) out += '-' + d.slice(7, 9);
  return out;
}

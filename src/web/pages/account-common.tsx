// Общее для экранов «Страницы», «Домены», «Тарифы и оплата», «История платежей», «Настройки».
import type { ReactNode } from 'react';
import type { AppConfig, Limits, PlanId } from '../lib/api';
import type { Lang } from '../lib/prefs';
import { PLAN_NAMES } from '../components/AppShell';
import { I } from '../components/ui';
import '../styles/pages-account.css';

export const PLAN_ORDER: PlanId[] = ['free', 'start', 'business', 'pro'];

export function planName(id: PlanId, lang: Lang): string {
  return PLAN_NAMES[id][lang === 'ru' ? 0 : 1];
}

/** Первый (самый дешёвый) тариф, где выполняется условие, — для текстов «Доступно на тарифе …». */
export function firstPlanWhere(config: AppConfig | null, ok: (l: Limits) => boolean): PlanId | null {
  if (!config) return null;
  const p = PLAN_ORDER.map((id) => config.plans.find((x) => x.id === id)).find((x) => x && ok(x.limits));
  return p ? p.id : null;
}

/** 7 → «7 дней», 365 → «1 год», 730 → «2 года». */
export function historyLabel(days: number, lang: Lang): string {
  const ru = lang === 'ru';
  if (days >= 365 && days % 365 === 0) {
    const y = days / 365;
    return ru ? `${y} ${y === 1 ? 'год' : y < 5 ? 'года' : 'лет'}` : `${y} yil`;
  }
  return ru ? `${days} ${plural(days, 'день', 'дня', 'дней')}` : `${days} kun`;
}

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export function initials(name: string, fallback: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length >= 2) return (p[0][0] + p[1][0]).toUpperCase();
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
  return fallback;
}

/** Честное состояние «скоро»: функция ещё не подключена, ничего не имитируем. */
export function Soon({ icon, title, text, lang, children }: { icon: string; title: string; text: string; lang: Lang; children?: ReactNode }) {
  return (
    <div className="card empty">
      <span className="ico"><I n={icon} s={20} /></span>
      <SoonBadge lang={lang} />
      <p className="t16 fw6">{title}</p>
      <p className="muted" style={{ maxWidth: 460 }}>{text}</p>
      {children}
    </div>
  );
}

export function SoonBadge({ lang }: { lang: Lang }) {
  return <span className="badge b-info"><I n="clock" s={12} />{lang === 'ru' ? 'Скоро' : 'Tez orada'}</span>;
}

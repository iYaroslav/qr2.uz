// Тарифы — заглушка владельца (docs/features.md §3). Цены в сумах с НДС, в API — тийины (×100).
export type PlanId = 'free' | 'start' | 'business' | 'pro';
export const PLAN_IDS: PlanId[] = ['free', 'start', 'business', 'pro'];

export interface PlanLimits {
  /** новых ссылок за календарный месяц (Asia/Tashkent) */
  linksPerMonth: number;
  /** своих слагов за месяц; Infinity — без лимита */
  customSlugsPerMonth: number;
  qrPerMonth: number;
  /** глубина статистики, дней */
  historyDays: number;
  tags: number;
  bioPages: number;
  domains: number;
  team: number;
  editDestination: boolean;
  expiryAndPassword: boolean;
  qrLogoAndSvg: boolean;
  csvExport: boolean;
  csvImport: number;
  api: number;
  /** регионы на бесплатном — только топ-3 */
  regionsTop: number;
}

export interface Plan {
  id: PlanId;
  /** сум/мес при помесячной оплате */
  priceMonth: number;
  /** сум/мес при оплате за год (−20 %) */
  priceYearMonthly: number;
  limits: PlanLimits;
}

const INF = Number.POSITIVE_INFINITY;

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free', priceMonth: 0, priceYearMonthly: 0,
    limits: { linksPerMonth: 20, customSlugsPerMonth: 5, qrPerMonth: 5, historyDays: 7, tags: 3, bioPages: 1, domains: 0, team: 1, editDestination: false, expiryAndPassword: false, qrLogoAndSvg: false, csvExport: false, csvImport: 0, api: 0, regionsTop: 3 },
  },
  start: {
    id: 'start', priceMonth: 49_000, priceYearMonthly: 39_000,
    limits: { linksPerMonth: 300, customSlugsPerMonth: INF, qrPerMonth: 50, historyDays: 90, tags: 20, bioPages: 3, domains: 0, team: 1, editDestination: true, expiryAndPassword: true, qrLogoAndSvg: true, csvExport: true, csvImport: 0, api: 5_000, regionsTop: INF },
  },
  business: {
    id: 'business', priceMonth: 149_000, priceYearMonthly: 119_000,
    limits: { linksPerMonth: 2_000, customSlugsPerMonth: INF, qrPerMonth: 300, historyDays: 365, tags: INF, bioPages: 10, domains: 1, team: 5, editDestination: true, expiryAndPassword: true, qrLogoAndSvg: true, csvExport: true, csvImport: 500, api: 50_000, regionsTop: INF },
  },
  pro: {
    id: 'pro', priceMonth: 499_000, priceYearMonthly: 399_000,
    limits: { linksPerMonth: 10_000, customSlugsPerMonth: INF, qrPerMonth: 2_000, historyDays: 730, tags: INF, bioPages: 30, domains: 5, team: 20, editDestination: true, expiryAndPassword: true, qrLogoAndSvg: true, csvExport: true, csvImport: 5_000, api: 300_000, regionsTop: INF },
  },
};

export const VAT_RATE = 0.12;

export function isPlanId(v: unknown): v is PlanId {
  return typeof v === 'string' && (PLAN_IDS as string[]).includes(v);
}

/** JSON не умеет Infinity — в API отдаём null = «без лимита». */
export function limitsForJson(l: PlanLimits): Record<keyof PlanLimits, number | boolean | null> {
  const out = {} as Record<keyof PlanLimits, number | boolean | null>;
  for (const [k, v] of Object.entries(l)) out[k as keyof PlanLimits] = v === INF ? null : v;
  return out;
}

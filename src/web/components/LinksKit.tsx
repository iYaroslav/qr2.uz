// Общие кусочки экранов ссылок/статистики/QR: бейдж статуса, полоса-бар, диалог тарифа, скачивание из API.
import { useEffect, useState, type ReactNode } from 'react';
import { Link as RLink } from 'react-router';
import { ApiErr, type Link, type PlanId } from '../lib/api';
import { usePrefs } from '../lib/prefs';
import { BADGES, badgeKind } from '../lib/links-util';
import { fmtNum, fmtPct } from '../lib/format';
import { I, Modal } from './ui';
import { PLANS, PLAN_IDS, type PlanLimits } from '../../shared/plans';

export function StatusBadge({ link }: { link: Link }) {
  const { lang } = usePrefs();
  const b = BADGES[badgeKind(link)];
  return <span className={b.cls}>{b.icon === 'dot' ? <span className="dot" /> : <span className={b.icon} />}{b[lang]}</span>;
}

/** Строка горизонтального бара: название · число · доля · трек. */
export function Hbar({ name, count, total, max, icon }: { name: ReactNode; count: number; total: number; max: number; icon?: string }) {
  return (
    <div className="hbar">
      <span className="trunc">{icon && <I n={icon} className="muted" />}{icon ? ' ' : ''}{name}</span>
      <span className="tnum right muted">{fmtNum(count)}</span>
      <span className="tnum right fw5">{fmtPct(count, total)}</span>
      <span className="track"><span style={{ width: Math.max(count ? 2 : 0, Math.round((count / Math.max(1, max)) * 100)) + '%' }} /></span>
    </div>
  );
}

export const PLAN_LABEL: Record<PlanId, [string, string]> = { free: ['Бесплатный', 'Bepul'], start: ['Старт', 'Start'], business: ['Бизнес', 'Biznes'], pro: ['Про', 'Pro'] };

/** Диалог «доступно на тарифе». */
export function PaywallDialog({ open, onClose, plan = 'start', text }: { open: boolean; onClose(): void; plan?: PlanId; text: string }) {
  const { lang } = usePrefs();
  const ru = lang === 'ru';
  const name = PLAN_LABEL[plan][ru ? 0 : 1];
  return (
    <Modal open={open} onClose={onClose} label={ru ? 'Нужен тариф' : 'Tarif kerak'}>
      <div className="dialog-h">
        <span className="stub-ico" style={{ width: 40, height: 40, marginBottom: 8 }}><I n="lock" s={20} className="acc" /></span>
        <h2 className="t20 fw6">{ru ? `Доступно на тарифе «${name}»` : `«${name}» tarifida mavjud`}</h2>
        <p className="muted">{text}</p>
      </div>
      <div className="dialog-f">
        <button type="button" className="btn btn-outline" onClick={onClose}>{ru ? 'Закрыть' : 'Yopish'}</button>
        <RLink to="/app/billing" className="btn btn-primary" onClick={onClose}>{ru ? 'Тарифы' : 'Tariflar'}</RLink>
      </div>
    </Modal>
  );
}

/** Скачать файл из API (CSV): ошибки — ApiErr, как в api.ts. */
export async function downloadApi(path: string, fallbackName: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api' + path, { credentials: 'same-origin' });
  } catch {
    throw new ApiErr(0, 'network');
  }
  if (!res.ok) {
    let code = 'http_' + res.status;
    try { code = ((await res.json()) as { error?: string }).error || code; } catch { /* не JSON */ }
    throw new ApiErr(res.status, code);
  }
  const cd = res.headers.get('content-disposition') || '';
  const name = /filename="([^"]+)"/.exec(cd)?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useDebounced<T>(v: T, ms: number): T {
  const [d, setD] = useState(v);
  useEffect(() => {
    const h = setTimeout(() => setD(v), ms);
    return () => clearTimeout(h);
  }, [v, ms]);
  return d;
}

/** Предупреждение при закрытии вкладки с несохранёнными изменениями. */
export function useBeforeUnload(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [on]);
}

/** Минимальный тариф, где есть фича (для текста paywall). */
export function minPlan(pred: (l: PlanLimits) => boolean): PlanId {
  return PLAN_IDS.find((p) => pred(PLANS[p].limits)) ?? 'pro';
}

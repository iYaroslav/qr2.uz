// Общие кусочки экранов админки.
import type { ReactNode } from 'react';
import { I, Modal } from '../components/ui';
import { admErr, SEG, type Flags, type Segment } from './api';

export function ErrorCard({ e, retry }: { e: unknown; retry(): void }) {
  return (
    <div className="card empty" role="alert">
      <span className="ico err"><I n="alert" s={20} /></span>
      <p className="t16 fw6">Не удалось загрузить</p>
      <p className="muted">{admErr(e)}</p>
      <button type="button" className="btn btn-outline" onClick={() => retry()}><I n="refresh" />Повторить</button>
    </div>
  );
}

export function SegBadge({ s }: { s: Segment | null }) {
  if (!s) return <span className="badge b-out" title="Сегмент ещё не считался (пересчёт — раз в сутки)">—</span>;
  return <span className={'badge ' + SEG[s].cls} title={SEG[s].rule}>{SEG[s].label}</span>;
}

export function FlagBadges({ f }: { f: Flags }) {
  return (
    <>
      {f.expiring && <span className="badge b-warn" title="Тариф истекает в ближайшие 7 дней"><I n="clock" s={12} />истекает</span>}
      {f.atLimit && <span className="badge b-acc" title="Использовано ≥ 90 % лимита ссылок или QR за месяц"><I n="upgrade" s={12} />лимит</span>}
    </>
  );
}

/** Подтверждение опасного действия. */
export function Confirm({ open, title, text, danger, busy, cta, onClose, onOk, children }: {
  open: boolean; title: string; text?: ReactNode; danger?: boolean; busy: boolean; cta: string; onClose(): void; onOk(): void; children?: ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} label={title}
      footer={<><button type="button" className="btn btn-outline" onClick={onClose}>Отмена</button>
        <button type="button" className={'btn ' + (danger ? 'btn-destructive' : 'btn-primary')} disabled={busy} onClick={onOk}>{busy && <I n="loader" className="spin" />}{cta}</button></>}>
      <div className="dialog-h">{danger && <span className="stub-ico err" style={{ width: 40, height: 40, marginBottom: 8 }}><I n="alert" s={20} /></span>}<h2 className="t20 fw6">{title}</h2>{text && <p className="muted">{text}</p>}</div>
      {children && <div className="dialog-b col g4">{children}</div>}
    </Modal>
  );
}

export function Empty({ icon, text }: { icon: string; text: string }) {
  return <div className="empty" style={{ padding: '32px 24px' }}><span className="ico"><I n={icon} s={20} /></span><p className="muted">{text}</p></div>;
}

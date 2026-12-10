// Базовые примитивы поверх классов дизайна (qr2.css). Поведение диалогов/меню — Radix (как в shadcn/ui),
// внешний вид — классы прототипа .overlay/.dialog/.popover/.menu-item.
import { forwardRef, useEffect, useState, type ImgHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Dialog as D, DropdownMenu as DM } from 'radix-ui';
import { usePrefs } from '../lib/prefs';
import { copyText } from '../lib/useApi';
import { toast } from '../lib/toast';

/** Иконка Lucide из qr2.css: <I n="copy" />, размеры 12/16/20/24. */
export function I({ n, s, className = '' }: { n: string; s?: 12 | 16 | 20 | 24 | 32; className?: string }) {
  return <span aria-hidden="true" className={`i i-${n}${s && s !== 16 ? ' i' + s : ''}${className ? ' ' + className : ''}`} />;
}

/** Картинка без перетаскивания (draggable=false + -webkit-user-drag в app.css). */
export const Img = forwardRef<HTMLImageElement, ImgHTMLAttributes<HTMLImageElement>>(function Img(props, ref) {
  return <img ref={ref} draggable={false} onDragStart={(e) => e.preventDefault()} {...props} />;
});

/** Логотип: «QR» + плитка (своя картинка на тему) + «.uz». */
export function Logo({ to = '/', size, className = '', style }: { to?: string | null; size?: number; className?: string; style?: React.CSSProperties }) {
  const inner = (
    <>
      QR<span className="lq"><Img className="l" src="/brand/mark-ui-light.svg" alt="2" /><Img className="d" src="/brand/mark-ui-dark.svg" alt="2" /></span><span className="ltld">.uz</span>
    </>
  );
  const st = { ...(size ? { fontSize: size } : {}), ...style };
  if (to === null) return <span className={'logo ' + className} style={st} aria-label="qr2.uz">{inner}</span>;
  return <Link to={to} className={'logo ' + className} style={st} aria-label="qr2.uz">{inner}</Link>;
}

/** Диалог (.overlay > .dialog). На мобильном — нижний лист (стили прототипа). */
export function Modal({ open, onClose, title, sub, children, footer, size, label }: {
  open: boolean; onClose(): void; title?: ReactNode; sub?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: 'lg'; label?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <D.Portal>
        <D.Overlay className="overlay">
          <D.Content className={'dialog' + (size === 'lg' ? ' dialog-lg' : '')} aria-describedby={undefined} aria-label={label}>
            {title !== undefined && (
              <div className="dialog-h">
                <D.Title className="t20 fw6">{title}</D.Title>
                {sub && <D.Description className="muted">{sub}</D.Description>}
              </div>
            )}
            {title === undefined && <D.Title className="hidden">{label}</D.Title>}
            {children}
            {footer && <div className="dialog-f">{footer}</div>}
          </D.Content>
        </D.Overlay>
      </D.Portal>
    </D.Root>
  );
}

/** Выпадающее меню (.popover + .menu-item). */
export function Menu({ trigger, children, align = 'end', width }: { trigger: ReactNode; children: ReactNode; align?: 'start' | 'end'; width?: number }) {
  return (
    <DM.Root modal={false}>
      <DM.Trigger asChild>{trigger}</DM.Trigger>
      <DM.Portal>
        <DM.Content className="popover portal" align={align} sideOffset={6} style={width ? { width } : undefined}>
          {children}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
export const MenuItem = DM.Item;
export const MenuSep = () => <DM.Separator className="hr" style={{ margin: '4px 0' }} />;

/** Кнопка копирования: галочка на 2 с + тост. */
export function CopyBtn({ text, className = 'btn btn-ghost btn-icon btn-sm tap', label, children }: { text: string; className?: string; label?: string; children?: ReactNode }) {
  const { lang } = usePrefs();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button type="button" className={className} aria-label={label ?? (lang === 'ru' ? 'Копировать ' : 'Nusxa olish ') + text}
      onClick={() => {
        copyText(text).then(() => { setDone(true); toast(lang === 'ru' ? 'Ссылка скопирована' : 'Havoladan nusxa olindi'); },
          (e) => { console.error('clipboard', e); toast(lang === 'ru' ? 'Не удалось скопировать' : 'Nusxa olib bo‘lmadi', { kind: 'err' }); });
      }}>
      <I n={done ? 'check' : 'copy'} className={done ? 'ok' : ''} />{children}
    </button>
  );
}

/** Скелетон-строки на время загрузки. */
export function Spinner({ label }: { label: string }) {
  return <div className="row jc p8 muted" aria-busy="true"><I n="loader" className="spin" />{label}</div>;
}

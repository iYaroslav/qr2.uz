// Тосты в стиле прототипа (.toasts/.toast). toast('Ссылка скопирована') из любого места.
import { useEffect, useState } from 'react';

type Kind = 'ok' | 'err' | 'info';
interface Item { id: number; text: string; sub?: string; kind: Kind }

let items: Item[] = [];
let seq = 0;
const subs = new Set<(i: Item[]) => void>();
const emit = () => subs.forEach((f) => f(items));

export function toast(text: string, opts: { kind?: Kind; sub?: string; ms?: number } = {}): void {
  const it: Item = { id: ++seq, text, sub: opts.sub, kind: opts.kind ?? 'ok' };
  items = [...items.slice(-2), it];
  emit();
  setTimeout(() => { items = items.filter((x) => x.id !== it.id); emit(); }, opts.ms ?? 2400);
}

export function Toasts() {
  const [list, setList] = useState<Item[]>(items);
  useEffect(() => { subs.add(setList); return () => { subs.delete(setList); }; }, []);
  if (!list.length) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div className="toast" key={t.id}>
          <span className={'i ' + (t.kind === 'err' ? 'i-x-circle err' : t.kind === 'info' ? 'i-info inf' : 'i-ok ok')} />
          <div className="col g1"><p className="fw5">{t.text}</p>{t.sub && <p className="t12 muted">{t.sub}</p>}</div>
        </div>
      ))}
    </div>
  );
}

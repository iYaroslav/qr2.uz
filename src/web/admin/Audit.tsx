// Журнал действий админа: кто, что, над кем, когда, было → стало.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fmtDateTime } from '../lib/format';
import { I } from '../components/ui';
import { ACTION_RU, adm, PLAN_RU, type AuditRow } from './api';
import { Empty, ErrorCard } from './kit';

function show(v: Record<string, unknown> | null): string {
  if (!v) return '';
  return Object.entries(v).map(([k, x]) => {
    if (k === 'plan') return PLAN_RU[String(x)] ?? String(x);
    if ((k === 'planUntil' || k === 'until') && typeof x === 'number') return 'до ' + fmtDateTime(x).slice(0, 10);
    if (k === 'planUntil' && x === null) return 'бессрочно';
    if (k === 'filters' && x && typeof x === 'object') return 'фильтры: ' + (Object.entries(x as Record<string, string>).map(([a, b]) => `${a}=${b}`).join(', ') || 'нет');
    if (typeof x === 'boolean') return `${k}: ${x ? 'да' : 'нет'}`;
    return `${k}: ${x === null ? '—' : String(x)}`;
  }).join(' · ');
}

export default function Audit() {
  const [items, setItems] = useState<AuditRow[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const load = async (before: number | null) => {
    setBusy(true);
    setError(null);
    try {
      const r = await adm.get<{ items: AuditRow[]; next: number | null }>(`/audit?limit=50${before ? '&before=' + before : ''}`);
      setItems((cur) => (before && cur ? [...cur, ...r.items] : r.items));
      setNext(r.next);
    } catch (e) {
      console.error('audit', e);
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { void load(null); }, []);
  return (
    <main className="content">
      <div className="page-h"><div className="col g1"><h1 className="t24 fw7">Журнал действий админа</h1><p className="muted">Каждое изменение из админки: кто, что, над кем и когда</p></div></div>
      {error && !items ? <ErrorCard e={error} retry={() => void load(null)} /> : (
        <div className="card">
          {!items ? <div className="col g0" aria-busy="true">{[1, 2, 3, 4].map((x) => <div key={x} className="row g3 adm-li"><div className="sk sk-line" style={{ width: '60%' }} /></div>)}</div> : (
            <>
              <div className="tbl-wrap dk"><table className="tbl">
                <thead><tr><th>Когда</th><th>Кто</th><th>Действие</th><th>Над кем</th><th>Было → стало</th></tr></thead>
                <tbody>{items.map((a) => (
                  <tr key={a.id}>
                    <td className="nowrap muted tnum">{fmtDateTime(a.ts)}</td>
                    <td className="nowrap">{a.admin}</td>
                    <td className="fw5">{ACTION_RU[a.action] ?? a.action}</td>
                    <td>{a.targetType === 'user' ? <Link to={`/users/${a.targetId}`}>{a.target}</Link> : <span className="muted">{a.targetType === 'link' ? String(a.after?.slug ?? a.before?.slug ?? '') : a.targetType === 'report' ? 'жалоба /' + String(a.after?.slug ?? '') : ''}</span>}</td>
                    <td className="t12" style={{ maxWidth: 420 }}>{a.before && <span className="muted">{show(a.before)} → </span>}{show(a.after)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
              <div className="mb col g0">{items.map((a) => (
                <div key={a.id} className="rowcard col g1">
                  <div className="row between g2"><span className="fw6">{ACTION_RU[a.action] ?? a.action}</span><span className="t12 muted tnum nowrap">{fmtDateTime(a.ts)}</span></div>
                  <span className="t12 muted">{a.admin}{a.target ? <> → <Link to={`/users/${a.targetId}`}>{a.target}</Link></> : null}</span>
                  {(a.before || a.after) && <span className="t12">{a.before && <span className="muted">{show(a.before)} → </span>}{show(a.after)}</span>}
                </div>
              ))}</div>
              {!items.length && <Empty icon="list-check" text="Журнал пуст" />}
              {next && <div className="row jc" style={{ padding: 12 }}><button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void load(next)}>{busy && <I n="loader" className="spin" />}Показать ещё</button></div>}
            </>
          )}
        </div>
      )}
    </main>
  );
}

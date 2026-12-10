// «Что делают пользователи»: общая лента user_events (вход, регистрация, ссылки, bio, тарифы, оплаты).
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fmtDateTime } from '../lib/format';
import { I } from '../components/ui';
import { adm, admErr, EVENT_RU, eventMeta, userName, type Feed, type FeedItem } from './api';
import { Empty, ErrorCard } from './kit';

const ICON: Record<string, string> = { login: 'logout', register: 'user', link_create: 'plus', link_update: 'pencil', link_delete: 'trash', bio_publish: 'page', plan_change: 'upgrade', payment: 'card' };

export default function Events() {
  const [type, setType] = useState('');
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const load = async (before: number | null, reset: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const q = new URLSearchParams({ limit: '50' });
      if (type) q.set('type', type);
      if (before) q.set('before', String(before));
      const r = await adm.get<Feed>(`/events?${q}`);
      setItems((cur) => (reset || !cur ? r.items : [...cur, ...r.items]));
      setNext(r.next);
    } catch (e) {
      console.error('events', e);
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { setItems(null); void load(null, true); }, [type]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">Что делают пользователи</h1><p className="muted">Журнал действий за 180 дней — без адресов ссылок и других лишних данных</p></div>
        <select className="input select adm-sel" aria-label="Тип события" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Все события</option>{Object.entries(EVENT_RU).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {error && !items ? <ErrorCard e={error} retry={() => void load(null, true)} /> : (
        <div className="card">
          {!items ? <div className="col g0" aria-busy="true">{[1, 2, 3, 4, 5].map((x) => <div key={x} className="row g3 adm-li"><div className="sk sk-line" style={{ width: '60%' }} /></div>)}</div> : (
            <div className="col g0">
              {items.map((e) => (
                <div key={e.id} className="row g3 adm-li">
                  <span className="adm-ev-ico"><I n={ICON[e.type] ?? 'circle'} /></span>
                  <div className="col g0 grow minw0">
                    <span className="row g2 wrap"><span className="fw5">{EVENT_RU[e.type] ?? e.type}</span>{eventMeta(e) && <span className="t12 muted trunc">{eventMeta(e)}</span>}</span>
                    <Link to={`/users/${e.user.id}`} className="t12 trunc">{userName(e.user)}</Link>
                  </div>
                  <span className="t12 muted tnum nowrap">{fmtDateTime(e.ts)}</span>
                </div>
              ))}
              {!items.length && <Empty icon="history" text="Событий пока нет" />}
              {error ? <p className="ferr adm-li">{admErr(error)}</p> : null}
              {next && <div className="row jc" style={{ padding: 12 }}><button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void load(next, false)}>{busy && <I n="loader" className="spin" />}Показать ещё</button></div>}
            </div>
          )}
        </div>
      )}
    </main>
  );
}

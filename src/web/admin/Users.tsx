// Пользователи: поиск, фильтры (тариф, статус, способ входа, сегмент, признаки, активность, дата регистрации),
// сортировка и пагинация на сервере; выгрузка отфильтрованного списка в CSV для акций.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { fmtAgo, fmtDate, fmtNum, fmtPhone } from '../lib/format';
import { toast } from '../lib/toast';
import { I } from '../components/ui';
import { Avatar } from '../components/Avatar';
import { initials } from '../pages/account-common';
import { admErr, FLAG_RU, PLAN_RU, PROVIDER_RU, SEG, SEG_ORDER, useAdm, userName, type UsersPage } from './api';
import { ErrorCard, FlagBadges, SegBadge } from './kit';

const PAGE = 25;
const KEYS = ['q', 'plan', 'status', 'provider', 'segment', 'flag', 'active', 'from', 'to', 'sort'] as const;

function useDebounced<T>(v: T, ms: number): T {
  const [d, setD] = useState(v);
  useEffect(() => { const h = setTimeout(() => setD(v), ms); return () => clearTimeout(h); }, [v, ms]);
  return d;
}

export default function Users() {
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const dq = useDebounced(q, 300);
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const set = (patch: Record<string, string>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); }
    if (!('page' in patch)) n.delete('page');
    setSp(n, { replace: true });
  };
  useEffect(() => { if ((sp.get('q') ?? '') !== dq) set({ q: dq }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const qs = new URLSearchParams();
  for (const k of KEYS) { const v = sp.get(k); if (v) qs.set(k, v); }
  qs.set('page', String(page));
  qs.set('pageSize', String(PAGE));
  const { data, error, loading, reload } = useAdm<UsersPage>(`/users?${qs}`);
  const filtered = KEYS.some((k) => k !== 'sort' && sp.get(k));
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const body: Record<string, string> = {};
      for (const k of KEYS) { const v = sp.get(k); if (v) body[k] = v; }
      const res = await fetch('/api/admin/users/export', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error('export HTTP ' + res.status);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] ?? 'qr2-users.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('CSV выгружен — записано в журнал');
    } catch (e) {
      console.error('export', e);
      toast(admErr(e), { kind: 'err' });
    } finally {
      setExporting(false);
    }
  };

  const sel = (k: string, label: string, opts: [string, string][]) => (
    <select className="input select adm-sel" aria-label={label} value={sp.get(k) ?? ''} onChange={(e) => set({ [k]: e.target.value })}>
      <option value="">{label}</option>
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  const rows = data?.items ?? [];
  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">Пользователи</h1><p className="muted">{data ? `${fmtNum(data.total)} ${filtered ? 'по фильтрам' : 'всего'}` : ' '}</p></div>
        <button type="button" className="btn btn-outline" onClick={() => void exportCsv()} disabled={exporting || !data?.total}>{exporting ? <I n="loader" className="spin" /> : <I n="download" />}CSV для акций</button>
      </div>
      <div className="card">
        <div className="col g2 adm-filters">
          <div className="row g2 wrap">
            <div className="ig grow adm-search"><span className="add" style={{ background: 'transparent', border: 0, paddingRight: 0 }}><I n="search" /></span><input type="search" placeholder="Телефон, email, имя, компания" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск" /></div>
            {sel('segment', 'Все сегменты', SEG_ORDER.map((s) => [s, SEG[s].label]))}
            {sel('flag', 'Все признаки', Object.entries(FLAG_RU))}
            {sel('plan', 'Все тарифы', Object.entries(PLAN_RU))}
          </div>
          <div className="row g2 wrap">
            {sel('status', 'Любой статус', [['active', 'Активен'], ['blocked', 'Заблокирован']])}
            {sel('provider', 'Любой способ входа', Object.entries(PROVIDER_RU))}
            {sel('active', 'Любая активность', [['7', 'Заходил за 7 дней'], ['30', 'Заходил за 30 дней'], ['idle30', 'Не заходил 30+ дней']])}
            <label className="row g1 t12 muted adm-date">с<input type="date" className="input" value={sp.get('from') ?? ''} onChange={(e) => set({ from: e.target.value })} aria-label="Регистрация с" /></label>
            <label className="row g1 t12 muted adm-date">по<input type="date" className="input" value={sp.get('to') ?? ''} onChange={(e) => set({ to: e.target.value })} aria-label="Регистрация по" /></label>
            <div className="row g2 mla adm-sort">
              <span className="t12 muted dk">Сортировка</span>
              <select className="input select adm-sel" aria-label="Сортировка" value={sp.get('sort') ?? ''} onChange={(e) => set({ sort: e.target.value })}>
                <option value="">Сначала новые</option><option value="old">Сначала старые</option><option value="seen">По последнему входу</option>
                <option value="links">По числу ссылок</option><option value="clicks">По переходам</option><option value="name">По имени</option>
              </select>
            </div>
          </div>
          {filtered && <button type="button" className="btn btn-link btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => { setQ(''); setSp(new URLSearchParams(), { replace: true }); }}><I n="x" />Сбросить фильтры</button>}
        </div>

        {error && !loading ? <div style={{ padding: 16 }}><ErrorCard e={error} retry={reload} /></div> : !data ? (
          <div className="col g0" aria-busy="true">{[1, 2, 3, 4, 5, 6].map((x) => <div key={x} className="row g4" style={{ padding: 16, borderBottom: '1px solid var(--border)' }}><div className="col g2 grow"><div className="sk sk-line" style={{ width: '40%' }} /><div className="sk sk-line" style={{ width: '25%' }} /></div><div className="sk sk-line" style={{ width: 80 }} /></div>)}</div>
        ) : !rows.length ? (
          <div className="empty"><span className="ico"><I n="search" s={20} /></span><p className="t16 fw6">Никого не нашлось</p><p className="muted">Измените запрос или сбросьте фильтры.</p></div>
        ) : (
          <>
            <div className={'tbl-wrap dk' + (loading ? ' lk-dim' : '')}>
              <table className="tbl adm-tbl">
                <thead><tr><th>Пользователь</th><th>Тариф</th><th>Сегмент</th><th className="dk-lg">Вход через</th><th className="num">Ссылки</th><th className="num">Переходы</th><th className="dk-lg">Регистрация</th><th>Последний вход</th></tr></thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.id}>
                      <td style={{ maxWidth: 280 }}><Link to={`/users/${u.id}`} className="row g3 minw0 adm-ulink"><Avatar src={u.avatar}>{initials(u.name, (u.phone || u.email || '?').slice(-2).toUpperCase())}</Avatar><span className="col g0 minw0">
                        <span className="row g2 fw5"><span className="trunc">{userName(u)}</span>{u.blocked && <span className="badge b-err">заблокирован</span>}{u.isAdmin && <span className="badge b-out">админ</span>}</span>
                        <span className="t12 muted mono trunc">{[u.name && u.phone ? fmtPhone(u.phone) : '', u.email, u.company].filter(Boolean).join(' · ')}</span></span></Link></td>
                      <td className="nowrap"><span className={'badge ' + (u.plan === 'free' ? 'b-out' : 'b-ok')}>{PLAN_RU[u.plan]}</span>{u.planUntil && u.plan !== 'free' ? <span className="t12 muted"> до {fmtDate(u.planUntil)}</span> : null}</td>
                      <td><div className="row g1 wrap"><SegBadge s={u.segment} /><FlagBadges f={u.flags} /></div></td>
                      <td className="dk-lg t12 muted">{u.providers.map((p) => PROVIDER_RU[p] ?? p).join(', ')}</td>
                      <td className="num">{fmtNum(u.links)}</td>
                      <td className="num fw5">{fmtNum(u.clicks)}</td>
                      <td className="dk-lg muted nowrap">{fmtDate(u.createdAt)}</td>
                      <td className="muted nowrap">{u.lastSeenAt ? fmtAgo(u.lastSeenAt, 'ru') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={'mb col g0' + (loading ? ' lk-dim' : '')}>
              {rows.map((u) => (
                <Link key={u.id} to={`/users/${u.id}`} className="rowcard adm-ulink">
                  <div className="col g1 minw0">
                    <div className="row between g2"><span className="fw6 trunc">{userName(u)}</span><SegBadge s={u.segment} /></div>
                    <span className="t12 muted mono trunc">{[u.name && u.phone ? fmtPhone(u.phone) : '', u.email].filter(Boolean).join(' · ') || ' '}</span>
                    <div className="row g1 wrap"><span className={'badge ' + (u.plan === 'free' ? 'b-out' : 'b-ok')}>{PLAN_RU[u.plan]}</span>{u.blocked && <span className="badge b-err">заблокирован</span>}<FlagBadges f={u.flags} /></div>
                    <span className="t12 muted">ссылок <span className="fw6 fg tnum">{fmtNum(u.links)}</span> · переходов <span className="fw6 fg tnum">{fmtNum(u.clicks)}</span> · {u.lastSeenAt ? 'был ' + fmtAgo(u.lastSeenAt, 'ru') : 'не заходил'}</span>
                  </div>
                </Link>
              ))}
            </div>
            <div className="row between wrap g2" style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
              <span className="t12 muted tnum">{(page - 1) * PAGE + 1}–{(page - 1) * PAGE + rows.length} из {fmtNum(data.total)}</span>
              <div className="row g1">
                <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1 || loading} onClick={() => set({ page: String(page - 1) })} aria-label="Назад"><I n="chev-l" /><span className="dk">Назад</span></button>
                <button type="button" className="btn btn-outline btn-sm" disabled={page * PAGE >= data.total || loading} onClick={() => set({ page: String(page + 1) })}>Дальше<I n="chev-r" /></button>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

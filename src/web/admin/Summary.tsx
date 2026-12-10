// Сводка: пользователи, новые, активные, платящие по тарифам, переходы (график), выручка, сегменты.
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { fmtDateTime, fmtDay, fmtNum, fmtSum } from '../lib/format';
import { toast } from '../lib/toast';
import { Chart } from '../components/Chart';
import { I } from '../components/ui';
import { adm, admErr, PLAN_RU, SEG, useAdm, type Summary as S } from './api';
import { ErrorCard } from './kit';

const PERIODS = [7, 30, 90] as const;

function Kpi({ label, icon, value, sub, to }: { label: string; icon: string; value: string; sub?: string; to?: string }) {
  const body = (
    <>
      <div className="row between"><span className="t12 muted">{label}</span><span className={'i i-' + icon + ' muted'} /></div>
      <span className="v">{value}</span>
      {sub && <span className="t12 muted">{sub}</span>}
    </>
  );
  return to ? <Link to={to} className="card card-b kpi col g2 adm-kpi-link">{body}</Link> : <div className="card card-b kpi col g2">{body}</div>;
}

export default function Summary() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const { data, error, loading, reload } = useAdm<S>(`/summary?days=${days}`);
  const [busy, setBusy] = useState(false);
  const segMax = data ? Math.max(1, ...data.segments.map((s) => s.n)) : 1;
  const payingTotal = data ? data.paying.reduce((s, p) => s + p.n, 0) : 0;
  const chart = useMemo(() => data ? {
    labels: data.clicks.series.map((d) => fmtDay(d.day)),
    series: [{ name: 'Переходы', values: data.clicks.series.map((d) => d.clicks), color: 'var(--chart-1)' }, { name: 'Сканы QR', values: data.clicks.series.map((d) => d.scans), color: 'var(--chart-3)' }],
  } : null, [data]);
  const recompute = async () => {
    setBusy(true);
    try {
      const r = await adm.post<{ count: number }>('/segments/recompute');
      toast(`Сегменты пересчитаны: ${fmtNum(r.count)}`);
      await reload();
    } catch (e) {
      console.error('recompute', e);
      toast(admErr(e), { kind: 'err' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">Сводка</h1><p className="muted">Все пользователи QR2.uz · последние {days} дней</p></div>
        <div className="seg" role="group" aria-label="Период">
          {PERIODS.map((d) => <button key={d} type="button" className={days === d ? 'is-on' : ''} aria-pressed={days === d} onClick={() => setDays(d)}>{d} дней</button>)}
        </div>
      </div>
      {error && !loading ? <ErrorCard e={error} retry={reload} /> : !data || !chart ? (
        <div className="grid c4 m-c2 g4" aria-busy="true">{[1, 2, 3, 4, 5, 6, 7, 8].map((x) => <div key={x} className="card card-b col g3"><div className="sk sk-line" style={{ width: '50%' }} /><div className="sk sk-kpi" /></div>)}</div>
      ) : (
        <>
          <div className="grid c4 m-c2 g4">
            <Kpi label="Пользователей" icon="users" value={fmtNum(data.users.total)} sub={`+${fmtNum(data.users.newPeriod)} за ${days} дней`} to="/users" />
            <Kpi label="Новые за 7 / 30 дней" icon="user" value={`${fmtNum(data.users.new7)} / ${fmtNum(data.users.new30)}`} sub="регистрации" to={'/users?from=' + data.period.from} />
            <Kpi label="Активные за 7 дней" icon="click" value={fmtNum(data.users.active7)} sub="заходили в кабинет" to="/users?active=7" />
            <Kpi label="Платящие" icon="card" value={fmtNum(payingTotal)} sub={data.paying.filter((p) => p.n).map((p) => `${PLAN_RU[p.plan]} ${p.n}`).join(' · ') || 'пока нет'} to="/users?flag=paying" />
            <Kpi label={`Выручка за ${days} дней`} icon="receipt" value={fmtSum(data.revenue.period, 'ru')} sub={`всего ${fmtSum(data.revenue.total, 'ru')} · счетов ${fmtNum(data.revenue.invoices)}`} />
            <Kpi label={`Переходы за ${days} дней`} icon="chart" value={fmtNum(data.clicks.total)} sub="по всем ссылкам" />
            <Kpi label="Заблокированы" icon="ban" value={fmtNum(data.users.blocked)} sub="пользователей" to="/users?status=blocked" />
            <Kpi label="Открытые жалобы" icon="alert" value={fmtNum(data.reportsOpen)} sub="на ссылки" to="/reports" />
          </div>

          <div className="grid c3 g4">
            <div className="card span2">
              <div className="card-h"><p className="t16 fw6">Переходы по дням</p><span className="t12 muted tnum">{fmtNum(data.clicks.total)}</span></div>
              <div className="card-b col g3">
                <Chart kind="line" height={260} labels={chart.labels} series={chart.series} />
                <div className="legend"><span><span className="sw" style={{ background: 'var(--chart-1)' }} />Переходы</span><span><span className="sw" style={{ background: 'var(--chart-3)' }} />Сканы QR</span></div>
              </div>
            </div>
            <div className="card">
              <div className="card-h"><div className="col g0"><p className="t16 fw6">Сегменты активности</p><p className="t12 muted">{data.segmentsAt ? 'на ' + fmtDateTime(data.segmentsAt) : 'ещё не считались'}</p></div>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => void recompute()} disabled={busy} aria-label="Пересчитать сегменты" title="Пересчитать сейчас"><I n={busy ? 'loader' : 'refresh'} className={busy ? 'spin' : ''} /></button></div>
              <div className="col g0">
                {data.segments.map((s) => (
                  <Link key={s.segment} to={`/users?segment=${s.segment}`} className="adm-seg-row" title={SEG[s.segment].rule}>
                    <span className={'badge ' + SEG[s.segment].cls}>{SEG[s.segment].label}</span>
                    <span className="track"><span style={{ width: Math.round((s.n / segMax) * 100) + '%' }} /></span>
                    <span className="tnum fw6 right">{fmtNum(s.n)}</span>
                  </Link>
                ))}
                <Link to="/users?flag=expiring" className="adm-seg-row"><span className="badge b-warn"><I n="clock" s={12} />Скоро истекает</span><span /><span className="tnum fw6 right">{fmtNum(data.flags.expiring)}</span></Link>
                <Link to="/users?flag=at_limit" className="adm-seg-row"><span className="badge b-acc"><I n="upgrade" s={12} />Упёрся в лимит</span><span /><span className="tnum fw6 right">{fmtNum(data.flags.atLimit)}</span></Link>
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

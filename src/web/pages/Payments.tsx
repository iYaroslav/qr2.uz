// История платежей — порт prototype/Payments.dc.html. Данные: GET /api/billing (invoices, до 100 последних).
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { usePrefs, useT, type Lang } from '../lib/prefs';
import type { Billing as BillingT } from '../lib/api';
import { useApi } from '../lib/useApi';
import { fmtDate, fmtSum } from '../lib/format';
import { I } from '../components/ui';
import { planName } from './account-common';

const T = {
  ru: {
    back: 'Тарифы и оплата', title: 'История платежей', sub: 'Счета и оплаты тарифов', period: 'Период', p12: 'Последние 12 месяцев', status: 'Статус', all: 'Все',
    date: 'Дата', desc: 'Описание', method: 'Способ', amount: 'Сумма', docs: 'Документы', receipt: 'Чек', docsSoon: 'Электронные чеки появятся вместе с онлайн-оплатой',
    emptyTitle: 'Платежей пока нет', emptyText: 'Здесь появятся счета и чеки после первой оплаты.', choosePlan: 'Выбрать тариф', noMatch: 'Нет платежей с таким статусом за выбранный период.',
    errTitle: 'Не удалось загрузить платежи', errText: 'Попробуйте обновить страницу через минуту.', retry: 'Повторить', loading: 'Загрузка', m12: '12 месяцев', invoice: 'Счёт',
  },
  uz: {
    back: 'Tariflar va to‘lov', title: 'To‘lovlar tarixi', sub: 'Tarif hisoblari va to‘lovlari', period: 'Davr', p12: 'So‘nggi 12 oy', status: 'Holat', all: 'Hammasi',
    date: 'Sana', desc: 'Tavsif', method: 'Usul', amount: 'Summa', docs: 'Hujjatlar', receipt: 'Chek', docsSoon: 'Elektron cheklar onlayn to‘lov bilan birga paydo bo‘ladi',
    emptyTitle: 'Hozircha to‘lovlar yo‘q', emptyText: 'Birinchi to‘lovdan keyin bu yerda hisoblar va cheklar paydo bo‘ladi.', choosePlan: 'Tarif tanlash', noMatch: 'Tanlangan davrda bunday holatdagi to‘lovlar yo‘q.',
    errTitle: 'To‘lovlarni yuklab bo‘lmadi', errText: 'Bir daqiqadan so‘ng sahifani yangilab ko‘ring.', retry: 'Qayta urinish', loading: 'Yuklanmoqda', m12: '12 oy', invoice: 'Hisob',
  },
};

const MONTHS: Record<Lang, string[]> = {
  ru: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'],
};

type Filter = 'all' | 'paid' | 'pending' | 'failed';
const STATUS: Record<string, { ru: string; uz: string; badge: string; icon: string; group: Filter }> = {
  paid: { ru: 'Оплачен', uz: 'To‘langan', badge: 'badge b-ok', icon: 'check', group: 'paid' },
  pending: { ru: 'Ожидает', uz: 'Kutilmoqda', badge: 'badge b-warn', icon: 'clock', group: 'pending' },
  failed: { ru: 'Ошибка', uz: 'Xato', badge: 'badge b-err', icon: 'x', group: 'failed' },
  expired: { ru: 'Истёк', uz: 'Muddati o‘tgan', badge: 'badge b-out', icon: 'clock', group: 'failed' },
  cancelled: { ru: 'Отменён', uz: 'Bekor qilingan', badge: 'badge b-out', icon: 'x', group: 'failed' },
};
const PROVIDER: Record<string, string> = { click: 'Click', payme: 'Payme', uzum: 'Uzum' };

export default function Payments(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const { data, error, loading, reload } = useApi<BillingT>('/billing');
  const [f, setF] = useState<Filter>('all');
  const [period, setPeriod] = useState('12m');

  const all = useMemo(() => (data?.invoices ?? []).map((inv) => {
    const d = fmtDate(inv.createdAt);
    const month = MONTHS[lang][Number(d.slice(3, 5)) - 1];
    const s = STATUS[inv.status] ?? { ru: inv.status, uz: inv.status, badge: 'badge b-out', icon: 'info', group: 'failed' as Filter };
    return {
      id: inv.id, ts: inv.createdAt, year: d.slice(6), date: d, no: inv.number,
      desc: `${planName(inv.plan, lang)} · ${inv.period === 'year' ? t.m12 : month}`,
      method: PROVIDER[inv.provider] ?? t.invoice, amount: fmtSum(inv.amount, lang),
      status: lang === 'ru' ? s.ru : s.uz, badge: s.badge, icon: s.icon, group: s.group, paid: inv.status === 'paid',
    };
  }), [data, lang, t]);
  const years = useMemo(() => [...new Set(all.map((r) => r.year))].sort().reverse(), [all]);
  const since = Date.now() / 1000 - 365 * 86400;
  const rows = all.filter((r) => (period === '12m' ? r.ts >= since : r.year === period) && (f === 'all' || r.group === f));

  const F: [Filter, string][] = [['all', t.all], ['paid', STATUS.paid[lang]], ['pending', STATUS.pending[lang]], ['failed', STATUS.failed[lang]]];

  let body;
  if (error && !data) {
    body = (
      <div className="empty" role="alert">
        <span className="ico err"><I n="alert" s={20} /></span>
        <p className="t16 fw6">{t.errTitle}</p><p className="muted">{t.errText}</p>
        <button type="button" className="btn btn-outline" onClick={() => void reload()}><I n="refresh" />{t.retry}</button>
      </div>
    );
  } else if (loading && !data) {
    body = (
      <div className="col g0" aria-busy="true" aria-label={t.loading}>
        {[1, 2, 3, 4, 5, 6].map((x) => <div key={x} className="row g4" style={{ padding: 16, borderBottom: '1px solid var(--border)' }}><div className="sk sk-line" style={{ width: 80 }} /><div className="sk sk-line grow" /><div className="sk sk-line" style={{ width: 96 }} /><div className="sk sk-line" style={{ width: 72 }} /></div>)}
      </div>
    );
  } else if (!all.length) {
    body = (
      <div className="empty">
        <span className="ico"><I n="receipt" s={20} /></span>
        <p className="t16 fw6">{t.emptyTitle}</p><p className="muted">{t.emptyText}</p>
        <Link to="/app/billing" className="btn btn-primary">{t.choosePlan}</Link>
      </div>
    );
  } else if (!rows.length) {
    body = <div className="empty"><span className="ico"><I n="filter" s={20} /></span><p className="muted">{t.noMatch}</p></div>;
  } else {
    const doc = (r: (typeof rows)[number], cls: string) => r.paid
      ? <button type="button" className={cls} disabled title={t.docsSoon} aria-label={`${t.receipt} ${r.no} — ${t.docsSoon}`}><I n="download" />{t.receipt}</button>
      : <span className="t12 muted">—</span>;
    body = (
      <>
        <div className="tbl-wrap dk">
          <table className="tbl">
            <thead><tr><th>{t.date}</th><th>{t.desc}</th><th className="dk-lg">{t.method}</th><th className="num">{t.amount}</th><th>{t.status}</th><th>{t.docs}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="tnum nowrap">{r.date}</td>
                  <td style={{ minWidth: 200 }}><p className="fw5">{r.desc}</p><p className="t12 muted mono nowrap">{r.no}</p><p className="t12 muted mb-t">{r.method}</p></td>
                  <td className="dk-lg"><span className="paylogo" style={{ height: 24, minWidth: 56, fontSize: 12 }}>{r.method}</span></td>
                  <td className="num fw6 nowrap">{r.amount}</td>
                  <td><span className={r.badge}><I n={r.icon} s={12} />{r.status}</span></td>
                  <td><div className="row g1">{doc(r, 'btn btn-ghost btn-sm')}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mb col g0">
          {rows.map((r) => (
            <div key={r.id} className="rowcard">
              <div className="row between g2"><span className="fw6 trunc">{r.desc}</span><span className="fw6 tnum nowrap">{r.amount}</span></div>
              <div className="row between g2"><span className="t12 muted trunc">{r.date} · {r.method}</span><span className={r.badge}><I n={r.icon} s={12} />{r.status}</span></div>
              <div className="row between g2"><span className="t12 muted mono nowrap">{r.no}</span>{r.paid && doc(r, 'btn btn-outline btn-sm')}</div>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <main className="content">
      <div className="col g2">
        <Link to="/app/billing" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }}><I n="arrow-l" />{t.back}</Link>
        <div className="page-h"><div className="col g1"><h1 className="t24 fw7">{t.title}</h1><p className="muted">{t.sub}</p></div></div>
      </div>
      <div className="card">
        <div className="row g2 wrap acc-filters">
          <select className="input select" style={{ width: 'auto' }} aria-label={t.period} value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="12m">{t.p12}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <div className="seg acc-seg" role="group" aria-label={t.status}>
            {F.map(([k, l]) => <button key={k} type="button" className={f === k ? 'is-on' : ''} aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}
          </div>
        </div>
        {body}
      </div>
    </main>
  );
}

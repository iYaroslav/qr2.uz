// Карточка пользователя: профиль, способы входа, сегмент и почему, тариф и платежи, ссылки, переходы за 30 дней,
// сеансы (без IP — их мы не храним), последние действия, действия админа. Опасные действия — через диалог.
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { fmtAgo, fmtDate, fmtDateTime, fmtDay, fmtNum, fmtPhone, fmtSum } from '../lib/format';
import { toast } from '../lib/toast';
import { Chart } from '../components/Chart';
import { CopyBtn, I } from '../components/ui';
import { Avatar } from '../components/Avatar';
import { initials } from '../pages/account-common';
import { ACTION_RU, adm, admErr, EVENT_RU, eventMeta, PLAN_RU, PROVIDER_RU, SEG, useAdm, userName, type UserCard as UC } from './api';
import { Confirm, Empty, ErrorCard, FlagBadges, SegBadge } from './kit';

const STATUS_RU: Record<string, [string, string]> = { active: ['активна', 'b-ok'], disabled: ['отключена', 'b-out'], expired: ['истекла', 'b-warn'], blocked: ['заблокирована', 'b-err'] };
const INV_RU: Record<string, string> = { paid: 'Оплачен', pending: 'Ожидает', failed: 'Ошибка', expired: 'Истёк', cancelled: 'Отменён' };

function devName(d: string): string {
  const [os, br] = d.split('/');
  return [os, br].filter((x) => x && x !== 'other').join(' · ') || 'Неизвестное устройство';
}

function trend(cur: number, prev: number): string {
  if (!prev) return cur ? 'появились переходы' : 'без переходов';
  const v = Math.round(((cur - prev) / prev) * 100);
  return (v > 0 ? '+' : '') + v + '% к прошлым 30 дням';
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="adm-dl-row"><dt className="muted">{k}</dt><dd>{children}</dd></div>;
}

type Dlg = '' | 'plan' | 'block' | 'unblock' | 'revoke';

function tsToDate(ts: number | null): string {
  if (!ts) return '';
  return new Date((ts + 5 * 3600) * 1000).toISOString().slice(0, 10);
}

export default function UserCard() {
  const { id = '' } = useParams();
  const { data, error, loading, reload } = useAdm<UC>(`/users/${encodeURIComponent(id)}`);
  const [dlg, setDlg] = useState<Dlg>('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState('start');
  const [until, setUntil] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      toast(ok);
      setDlg('');
      await reload();
    } catch (e) {
      console.error('admin action', e);
      setErr(admErr(e));
    } finally {
      setBusy(false);
    }
  };

  if (error && !loading) return <main className="content"><ErrorCard e={error} retry={reload} /></main>;
  if (!data) return <main className="content" aria-busy="true"><div className="sk sk-line l" style={{ width: 240 }} /><div className="grid c3 g4">{[1, 2, 3].map((x) => <div key={x} className="card card-b col g3"><div className="sk sk-line" /><div className="sk" style={{ height: 120 }} /></div>)}</div></main>;
  const u = data.user;
  const seg = data.segment;
  const openPlan = () => { setPlan(u.effectivePlan === 'free' ? 'start' : u.effectivePlan); setUntil(tsToDate(u.planUntil) || tsToDate(Math.floor(Date.now() / 1000) + 30 * 86400)); setErr(''); setDlg('plan'); };

  return (
    <main className="content">
      <Link to="/users" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }}><I n="arrow-l" />Пользователи</Link>
      <div className="page-h">
        <div className="row g3 minw0"><Avatar className="lg" src={u.avatar}>{initials(u.name, (u.phone || u.email || '?').slice(-2).toUpperCase())}</Avatar>
        <div className="col g2 minw0">
          <h1 className="t24 fw7 trunc">{userName(u)}</h1>
          <div className="row g1 wrap">
            <SegBadge s={seg?.segment ?? null} />
            <span className={'badge ' + (u.effectivePlan === 'free' ? 'b-out' : 'b-ok')}>{PLAN_RU[u.effectivePlan]}{u.planUntil && u.effectivePlan !== 'free' ? ' до ' + fmtDate(u.planUntil) : ''}</span>
            {seg && <FlagBadges f={seg.flags} />}
            {u.blockedAt && <span className="badge b-err"><I n="ban" s={12} />заблокирован {fmtDate(u.blockedAt)}</span>}
            {u.isAdmin && <span className="badge b-out"><I n="shield" s={12} />админ</span>}
          </div>
        </div></div>
        <div className="row g2 wrap">
          <button type="button" className="btn btn-outline btn-sm" onClick={openPlan}><I n="card" />Тариф и срок</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { setErr(''); setDlg('revoke'); }} disabled={!data.sessions.length}><I n="logout" />Завершить сеансы</button>
          {u.blockedAt
            ? <button type="button" className="btn btn-outline btn-sm" onClick={() => { setErr(''); setDlg('unblock'); }}><I n="power" />Разблокировать</button>
            : <button type="button" className="btn btn-destructive btn-sm" onClick={() => { setErr(''); setReason(''); setDlg('block'); }}><I n="ban" />Заблокировать</button>}
        </div>
      </div>

      {u.blockedAt && <div className="alert a-err" role="status"><I n="ban" /><div className="col g1 grow"><p className="fw6">Пользователь заблокирован {fmtDateTime(u.blockedAt)}</p><p className="muted">{u.blockedReason ? 'Причина: ' + u.blockedReason + '. ' : ''}Войти не может; его ссылки и страница bio показывают «Ссылка отключена».</p></div></div>}

      <div className="grid c3 g4 adm-card-grid">
        <div className="card">
          <div className="card-h"><p className="t16 fw6">Профиль</p></div>
          <dl className="card-b adm-dl">
            <Row k="Имя">{u.name || '—'}</Row>
            <Row k="Телефон">{u.phone ? <span className="row g1"><span className="mono selectable nowrap">{fmtPhone(u.phone)}</span><CopyBtn text={'+' + u.phone} label="Копировать телефон" /></span> : '—'}</Row>
            <Row k="Email">{u.email ? <span className="selectable trunc">{u.email}</span> : '—'}</Row>
            <Row k="Компания">{u.company || '—'}</Row>
            <Row k="Язык">{u.lang === 'uz' ? 'Oʻzbekcha' : 'Русский'}</Row>
            <Row k="Регистрация">{fmtDateTime(u.createdAt)}</Row>
            <Row k="Последний вход">{u.lastSeenAt ? fmtDateTime(u.lastSeenAt) : '—'}</Row>
            <Row k="Согласие">{u.consentVersion} · {fmtDate(u.consentAt)}</Row>
            <Row k="ID"><span className="mono t12 selectable">{u.id}</span></Row>
          </dl>
          <div className="card-h" style={{ borderTop: '1px solid var(--border)' }}><p className="t16 fw6">Способы входа</p></div>
          <div className="col g0">
            {data.identities.map((x) => <div key={x.provider + x.label} className="row g3 adm-li"><span className="badge b-out">{PROVIDER_RU[x.provider] ?? x.provider}</span><span className="grow trunc t12">{x.provider === 'phone' ? fmtPhone(x.label) : x.label}</span><span className="t12 muted nowrap">{fmtDate(x.createdAt)}</span></div>)}
            {!data.identities.length && <Empty icon="key" text="Нет способов входа" />}
            {u.hasPassword && <p className="t12 muted adm-li">Пароль задан</p>}
            <p className="t12 muted adm-li">{u.twoFa ? '2FA включена' : '2FA выключена'}</p>
          </div>
        </div>

        <div className="card">
          <div className="card-h"><p className="t16 fw6">Активность</p>{seg && <span className="t12 muted">на {fmtDate(seg.computedAt)}</span>}</div>
          <div className="card-b col g3">
            {seg ? (
              <>
                <div className="row g2"><SegBadge s={seg.segment} /><span className="t12 muted">{SEG[seg.segment].rule}</span></div>
                <dl className="adm-dl">
                  <Row k="Последняя активность">{seg.lastActiveAt ? fmtAgo(seg.lastActiveAt, 'ru') + ' · ' + fmtDate(seg.lastActiveAt) : 'не было'}</Row>
                  <Row k="Действий за 7 / 30 дней"><span className="tnum">{seg.events7} / {seg.events30}</span></Row>
                  <Row k="Переходов за 30 дней"><span className="tnum">{fmtNum(seg.clicks30)}</span> <span className="t12 muted">(до этого {fmtNum(seg.clicksPrev30)})</span></Row>
                  <Row k="Тренд">{trend(seg.clicks30, seg.clicksPrev30)}</Row>
                  <Row k="Признаки">{[seg.flags.paying ? 'платящий' : 'бесплатный', seg.flags.expiring ? 'тариф скоро истекает' : '', seg.flags.atLimit ? 'упёрся в лимит' : ''].filter(Boolean).join(', ')}</Row>
                </dl>
              </>
            ) : <p className="muted">Сегмент ещё не считался — пересчёт раз в сутки или кнопкой на сводке.</p>}
          </div>
          <div className="card-h" style={{ borderTop: '1px solid var(--border)' }}><p className="t16 fw6">Переходы за 30 дней</p><span className="tnum fw6">{fmtNum(data.clicks30.total)}</span></div>
          <div className="card-b"><Chart kind="bar" height={140} labels={data.clicks30.series.map((d) => fmtDay(d.day))} series={[{ name: 'Переходы', values: data.clicks30.series.map((d) => d.clicks) }]} /></div>
        </div>

        <div className="card">
          <div className="card-h"><p className="t16 fw6">Тариф и платежи</p></div>
          <dl className="card-b adm-dl">
            <Row k="Тариф">{PLAN_RU[u.effectivePlan]}{u.plan !== u.effectivePlan ? ` (был ${PLAN_RU[u.plan]}, истёк)` : ''}</Row>
            <Row k="Срок">{u.planUntil ? fmtDate(u.planUntil) : u.effectivePlan === 'free' ? '—' : 'бессрочно'}</Row>
            <Row k="Подписка">{data.billing.subscription ? `${PLAN_RU[data.billing.subscription.plan]} · ${data.billing.subscription.period === 'year' ? 'год' : 'месяц'} · ${data.billing.subscription.status}` : '—'}</Row>
          </dl>
          <div className="col g0">
            {data.billing.invoices.map((i) => (
              <div key={i.id} className="row g3 adm-li">
                <div className="col g0 grow minw0"><span className="mono t12 trunc">{i.number}</span><span className="t12 muted">{PLAN_RU[i.plan]} · {i.provider} · {fmtDate(i.createdAt)}</span></div>
                <div className="col g0 right"><span className="tnum fw5 nowrap">{fmtSum(i.amount, 'ru')}</span><span className={'t12 ' + (i.status === 'paid' ? 'ok' : 'muted')}>{INV_RU[i.status] ?? i.status}</span></div>
              </div>
            ))}
            {!data.billing.invoices.length && <Empty icon="receipt" text="Счетов нет" />}
          </div>
        </div>
      </div>

      <div className="grid c2 g4">
        <div className="card">
          <div className="card-h"><div className="col g0"><p className="t16 fw6">Ссылки</p>
            <p className="t12 muted">всего {fmtNum(data.links.total)} · QR {fmtNum(data.links.qr)} · отключено {fmtNum(data.links.disabled)} · заблокировано {fmtNum(data.links.blocked)}{data.bio ? ' · bio /b/' + data.bio.slug : ''}</p></div>
            <span className="tnum fw6" title="Переходов за всё время">{fmtNum(data.links.clicks)}</span></div>
          <div className="col g0">
            {data.links.top.map((l) => (
              <div key={l.id} className="row g3 adm-li">
                <div className="col g0 grow minw0"><span className="mono fw5 trunc acc" style={{ fontSize: 13 }}>/{l.slug}</span><span className="t12 muted trunc">{l.title || l.url}</span></div>
                <span className={'badge ' + (STATUS_RU[l.status]?.[1] ?? 'b-out')}>{STATUS_RU[l.status]?.[0] ?? l.status}</span>
                <span className="tnum fw6 nowrap">{fmtNum(l.clicks)}</span>
              </div>
            ))}
            {!data.links.top.length && <Empty icon="link" text="Ссылок нет" />}
          </div>
        </div>

        <div className="card">
          <div className="card-h"><p className="t16 fw6">Сеансы</p><span className="t12 muted">IP не храним</span></div>
          <div className="col g0">
            {data.sessions.map((s, i) => (
              <div key={i} className="row g3 adm-li">
                <I n={s.kind === 'admin' ? 'shield' : /android|ios/i.test(s.device) ? 'phone-d' : 'monitor'} s={20} className="muted" />
                <div className="col g0 grow minw0"><span className="fw5">{devName(s.device)}{s.kind === 'admin' ? ' · админка' : ''}</span><span className="t12 muted">вход {fmtDateTime(s.createdAt)} · до {fmtDate(s.expiresAt)}{s.kind === 'admin' ? (s.mfa ? ' · 2FA ✓' : ' · без 2FA') : ''}</span></div>
              </div>
            ))}
            {!data.sessions.length && <Empty icon="logout" text="Активных сеансов нет" />}
          </div>
        </div>
      </div>

      <div className="grid c2 g4">
        <div className="card">
          <div className="card-h"><p className="t16 fw6">Последние действия</p><Link to="/events" className="t12">Вся лента</Link></div>
          <div className="col g0">
            {data.events.map((e) => (
              <div key={e.id} className="row g3 adm-li">
                <span className="t12 muted tnum nowrap adm-time">{fmtDateTime(e.ts)}</span>
                <div className="col g0 grow minw0"><span className="fw5">{EVENT_RU[e.type] ?? e.type}</span>{eventMeta(e) && <span className="t12 muted trunc">{eventMeta(e)}</span>}</div>
              </div>
            ))}
            {!data.events.length && <Empty icon="history" text="Событий нет (журнал хранится 180 дней)" />}
          </div>
        </div>
        <div className="card">
          <div className="card-h"><p className="t16 fw6">Действия админа</p><Link to="/audit" className="t12">Журнал</Link></div>
          <div className="col g0">
            {data.audit.map((a) => (
              <div key={a.id} className="row g3 adm-li">
                <span className="t12 muted tnum nowrap adm-time">{fmtDateTime(a.ts)}</span>
                <div className="col g0 grow minw0"><span className="fw5">{ACTION_RU[a.action] ?? a.action}</span><span className="t12 muted trunc">{a.admin}{a.after && a.action === 'user.plan' ? ` · ${PLAN_RU[String(a.before?.plan)] ?? '—'} → ${PLAN_RU[String(a.after.plan)]}` : ''}</span></div>
              </div>
            ))}
            {!data.audit.length && <Empty icon="list-check" text="Админ ничего не менял" />}
          </div>
        </div>
      </div>

      <Confirm open={dlg === 'plan'} title="Тариф и срок" text={`Сейчас: ${PLAN_RU[u.effectivePlan]}${u.planUntil ? ' до ' + fmtDate(u.planUntil) : ''}. Изменение попадёт в журнал.`} busy={busy} cta="Сохранить" onClose={() => setDlg('')}
        onOk={() => {
          const ts = plan === 'free' || !until ? null : Math.floor(Date.parse(until + 'T23:59:59+05:00') / 1000);
          void act(() => adm.patch(`/users/${u.id}/plan`, { plan, until: ts }), 'Тариф изменён');
        }}>
        <div className="field"><label className="label" htmlFor="pl">Тариф</label>
          <select id="pl" className="input select" value={plan} onChange={(e) => setPlan(e.target.value)}>{Object.entries(PLAN_RU).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        {plan !== 'free' && <div className="field"><label className="label" htmlFor="pu">Действует до (включительно)</label><input id="pu" type="date" className="input" value={until} onChange={(e) => setUntil(e.target.value)} /><p className="help">Пусто — бессрочно.</p></div>}
        {err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}
      </Confirm>

      <Confirm open={dlg === 'block'} danger title={`Заблокировать ${userName(u)}?`} busy={busy} cta="Заблокировать" onClose={() => setDlg('')}
        text={`Все сеансы закроются, войти будет нельзя. ${fmtNum(data.links.total)} ссылок и страница bio начнут показывать «Ссылка отключена». Данные не удаляются — разблокировка всё вернёт.`}
        onOk={() => void act(() => adm.post(`/users/${u.id}/block`, { reason }), 'Пользователь заблокирован')}>
        <div className="field"><label className="label" htmlFor="br">Причина (видна только админам)</label><input id="br" className="input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="спам, фишинг, жалоба…" /></div>
        {err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}
      </Confirm>

      <Confirm open={dlg === 'unblock'} title={`Разблокировать ${userName(u)}?`} text="Пользователь снова сможет входить, ссылки заработают как раньше." busy={busy} cta="Разблокировать" onClose={() => setDlg('')}
        onOk={() => void act(() => adm.post(`/users/${u.id}/unblock`), 'Пользователь разблокирован')}>{err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}</Confirm>

      <Confirm open={dlg === 'revoke'} danger title="Завершить все сеансы?" text={`Пользователь выйдет на всех устройствах (${data.sessions.length}). Ссылки продолжат работать.`} busy={busy} cta="Завершить" onClose={() => setDlg('')}
        onOk={() => void act(() => adm.post(`/users/${u.id}/revoke-sessions`), 'Сеансы завершены')}>{err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}</Confirm>
    </main>
  );
}

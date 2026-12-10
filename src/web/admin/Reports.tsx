// Жалобы на ссылки и блокировка: открытые жалобы (заблокировать ссылку / отклонить), блокировка по слагу,
// список заблокированных ссылок с разблокировкой.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { fmtDateTime, fmtNum } from '../lib/format';
import { toast } from '../lib/toast';
import { I } from '../components/ui';
import { adm, admErr, REASON_RU, useAdm, userName, type AdminLink, type Report } from './api';
import { Confirm, Empty, ErrorCard } from './kit';

type Dlg = { kind: 'block' | 'unblock' | 'resolve'; slug: string; reportId?: string; reason?: string } | null;

export default function Reports() {
  const [status, setStatus] = useState<'open' | 'all'>('open');
  const reps = useAdm<{ items: Report[] }>(`/reports?status=${status}`);
  const blocked = useAdm<{ items: AdminLink[] }>('/links?blocked=1');
  const [dlg, setDlg] = useState<Dlg>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [slug, setSlug] = useState('');
  const [found, setFound] = useState<AdminLink[] | null>(null);

  const run = async () => {
    if (!dlg) return;
    setBusy(true);
    setErr('');
    try {
      if (dlg.kind === 'block') await adm.post(`/links/${encodeURIComponent(dlg.slug)}/block`, { reason });
      if (dlg.kind === 'unblock') await adm.post(`/links/${encodeURIComponent(dlg.slug)}/unblock`);
      if (dlg.kind === 'resolve' && dlg.reportId) await adm.post(`/reports/${dlg.reportId}/resolve`);
      toast(dlg.kind === 'block' ? 'Ссылка заблокирована' : dlg.kind === 'unblock' ? 'Ссылка разблокирована' : 'Жалоба отклонена');
      setDlg(null);
      await Promise.all([reps.reload(), blocked.reload()]);
      if (found) setFound(null);
    } catch (e) {
      console.error('reports action', e);
      setErr(admErr(e));
    } finally {
      setBusy(false);
    }
  };
  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug.trim()) return;
    try { setFound((await adm.get<{ items: AdminLink[] }>(`/links?q=${encodeURIComponent(slug.trim())}`)).items); } catch (x) { console.error('links search', x); toast(admErr(x), { kind: 'err' }); }
  };
  const open = (d: Dlg) => { setErr(''); setReason(d?.reason ?? ''); setDlg(d); };

  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">Жалобы и блокировка ссылок</h1><p className="muted">Заблокированная ссылка отдаёт заглушку «Ссылка заблокирована» (451)</p></div>
        <div className="seg" role="group" aria-label="Жалобы">
          <button type="button" className={status === 'open' ? 'is-on' : ''} aria-pressed={status === 'open'} onClick={() => setStatus('open')}>Открытые</button>
          <button type="button" className={status === 'all' ? 'is-on' : ''} aria-pressed={status === 'all'} onClick={() => setStatus('all')}>Все</button>
        </div>
      </div>

      <div className="card">
        <div className="card-h"><p className="t16 fw6">Жалобы</p><span className="t12 muted">{reps.data ? fmtNum(reps.data.items.length) : ''}</span></div>
        {reps.error && !reps.loading ? <div style={{ padding: 16 }}><ErrorCard e={reps.error} retry={reps.reload} /></div> : !reps.data ? <div className="adm-li"><div className="sk sk-line" style={{ width: '50%' }} /></div> : (
          <div className="col g0">
            {reps.data.items.map((r) => (
              <div key={r.id} className="row g3 adm-li m-col adm-rep">
                <div className="col g1 grow minw0">
                  <span className="row g2 wrap"><span className="mono fw6 acc">/{r.slug}</span><span className="badge b-warn">{REASON_RU[r.reason] ?? r.reason}</span>{r.resolved && <span className="badge b-out">закрыта</span>}{r.link?.blocked && <span className="badge b-err">ссылка заблокирована</span>}{!r.link && <span className="badge b-out">ссылки нет</span>}</span>
                  {r.link && <span className="t12 muted trunc selectable">→ {r.link.url}</span>}
                  {r.text && <span className="t12 selectable">«{r.text}»</span>}
                  <span className="t12 muted">{fmtDateTime(r.createdAt)}{r.link ? <> · <Link to={`/users/${r.link.ownerId}`}>владелец</Link></> : null}</span>
                </div>
                {!r.resolved && (
                  <div className="row g2">
                    {r.link && !r.link.blocked && <button type="button" className="btn btn-destructive btn-sm" onClick={() => open({ kind: 'block', slug: r.slug, reason: r.reason })}><I n="ban" />Заблокировать</button>}
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => open({ kind: 'resolve', slug: r.slug, reportId: r.id })}>Отклонить</button>
                  </div>
                )}
              </div>
            ))}
            {!reps.data.items.length && <Empty icon="ok" text={status === 'open' ? 'Открытых жалоб нет' : 'Жалоб не было'} />}
          </div>
        )}
      </div>

      <div className="grid c2 g4">
        <div className="card">
          <div className="card-h"><p className="t16 fw6">Найти ссылку</p></div>
          <form className="card-b row g2" onSubmit={search}>
            <input className="input grow mono" placeholder="слаг или часть адреса" value={slug} onChange={(e) => setSlug(e.target.value)} aria-label="Слаг или адрес" />
            <button type="submit" className="btn btn-outline"><I n="search" />Найти</button>
          </form>
          {found && (
            <div className="col g0">
              {found.map((l) => (
                <div key={l.id} className="row g3 adm-li">
                  <div className="col g0 grow minw0"><span className="mono fw5 acc trunc">/{l.slug}</span><span className="t12 muted trunc">{l.url}</span><Link to={`/users/${l.owner.id}`} className="t12 trunc">{userName(l.owner)}</Link></div>
                  {l.blocked ? <button type="button" className="btn btn-outline btn-sm" onClick={() => open({ kind: 'unblock', slug: l.slug })}>Разблокировать</button>
                    : <button type="button" className="btn btn-destructive btn-sm" onClick={() => open({ kind: 'block', slug: l.slug, reason: '' })}><I n="ban" />Заблокировать</button>}
                </div>
              ))}
              {!found.length && <Empty icon="search" text="Ничего не нашлось" />}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-h"><p className="t16 fw6">Заблокированные ссылки</p><span className="t12 muted">{blocked.data ? fmtNum(blocked.data.items.length) : ''}</span></div>
          {blocked.error && !blocked.loading ? <div style={{ padding: 16 }}><ErrorCard e={blocked.error} retry={blocked.reload} /></div> : (
            <div className="col g0">
              {blocked.data?.items.map((l) => (
                <div key={l.id} className="row g3 adm-li">
                  <div className="col g0 grow minw0"><span className="mono fw5 trunc">/{l.slug}</span><span className="t12 muted trunc">{l.blockedReason ? (REASON_RU[l.blockedReason] ?? l.blockedReason) + ' · ' : ''}{l.url}</span></div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => open({ kind: 'unblock', slug: l.slug })}>Разблокировать</button>
                </div>
              ))}
              {blocked.data && !blocked.data.items.length && <Empty icon="ok" text="Заблокированных ссылок нет" />}
            </div>
          )}
        </div>
      </div>

      <Confirm open={dlg?.kind === 'block'} danger title={`Заблокировать /${dlg?.slug}?`} text="Переходы по ссылке и QR-кодам будут вести на заглушку «Ссылка заблокирована». Жалобы на неё закроются." busy={busy} cta="Заблокировать" onClose={() => setDlg(null)} onOk={() => void run()}>
        <div className="field"><label className="label" htmlFor="rr">Причина</label>
          <select id="rr" className="input select" value={reason} onChange={(e) => setReason(e.target.value)}><option value="">abuse</option>{Object.entries(REASON_RU).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        {err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}
      </Confirm>
      <Confirm open={dlg?.kind === 'unblock'} title={`Разблокировать /${dlg?.slug}?`} text="Ссылка снова будет вести на адрес назначения." busy={busy} cta="Разблокировать" onClose={() => setDlg(null)} onOk={() => void run()}>{err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}</Confirm>
      <Confirm open={dlg?.kind === 'resolve'} title="Отклонить жалобу?" text={`Ссылка /${dlg?.slug} продолжит работать, жалоба уйдёт в закрытые.`} busy={busy} cta="Отклонить" onClose={() => setDlg(null)} onOk={() => void run()}>{err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}</Confirm>
    </main>
  );
}

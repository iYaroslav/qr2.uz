// Дашборд — порт prototype/Dashboard.dc.html. Данные: GET /api/stats/overview?days=, /api/me.
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type Link as LinkT, type Overview } from '../lib/api';
import { useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtAgo, fmtDay, fmtNum, fmtPct, fmtPhone } from '../lib/format';
import { regionName } from '../../shared/regions';
import { shortLabel, urlProblem } from '../lib/links-util';
import { CopyBtn, I } from '../components/ui';
import { Chart } from '../components/Chart';
import { PLAN_NAMES } from '../components/AppShell';

const T = {
  ru: {
    title: 'Дашборд', period: 'Период', limitTitle: (a: string, b: string) => `Использовано ${a} из ${b} ссылок`, limitText: 'Когда лимит закончится, новые ссылки создать не получится. Существующие продолжат работать.', upgrade: 'Повысить тариф',
    errTitle: 'Не удалось загрузить дашборд', errText: 'Сервер статистики не ответил. Ссылки при этом работают — переходы не теряются.', retry: 'Повторить', loading: 'Загрузка',
    onbTitle: 'Начните с трёх шагов', onbSub: 'Займёт пару минут. Статистика появится после первых переходов.', quick: 'Быстро сократить', quickSub: 'Вставьте ссылку — настройки можно поменять позже.', urlAria: 'Ссылка', shorten: 'Сократить',
    vsPrev: 'к прошлому периоду', clicksOverTime: 'Переходы по времени', grain: 'Шаг', day: 'День', week: 'Неделя', clicks: 'Клики', scans: 'Сканы QR', regions: 'Топ регионов', more: 'Подробнее',
    topLinks: 'Топ ссылок', allLinks: 'Все ссылки', recent: 'Последние ссылки', create: 'Создать', created: 'Ссылка создана: ',
    kClicks: 'Клики', kUnique: 'Уникальные', kScans: 'Сканы QR', kMobile: 'С мобильных', pp: 'п.п.', noPrev: 'нет данных за прошлый период', linkClicks: 'Клики по ссылке',
    last: 'последние', days: (n: number) => `${n} дней`, noClicks: 'За этот период переходов не было', noLinksYet: 'Ссылок пока нет',
    history: (plan: string, n: number) => `На тарифе «${plan}» статистика хранится ${n} дней — показаны последние ${n}.`, plans: 'Тарифы',
    regionsLock: 'Все регионы — на платных тарифах. Сейчас показан топ-3.',
    steps: [['Создайте первую ссылку', 'Вставьте адрес, задайте слаг и UTM-метки.', '/app/links/new', 'Создать ссылку'], ['Сделайте QR-код', 'Для меню, визиток и упаковки — с логотипом и рамкой.', '/app/qr', 'Создать QR'], ['Соберите страницу link-in-bio', 'Одна ссылка в профиле Instagram на все ваши ресурсы.', '/app/pages', 'Создать страницу']],
  },
  uz: {
    title: 'Panel', period: 'Davr', limitTitle: (a: string, b: string) => `${b} ta havoladan ${a} tasi ishlatilgan`, limitText: 'Limit tugagach, yangi havola yaratib bo‘lmaydi. Mavjudlari ishlashda davom etadi.', upgrade: 'Tarifni oshirish',
    errTitle: 'Panelni yuklab bo‘lmadi', errText: 'Statistika serveri javob bermadi. Havolalar esa ishlayapti — o‘tishlar yo‘qolmaydi.', retry: 'Qayta urinish', loading: 'Yuklanmoqda',
    onbTitle: 'Uch qadamdan boshlang', onbSub: 'Bir necha daqiqa oladi. Statistika birinchi o‘tishlardan keyin paydo bo‘ladi.', quick: 'Tez qisqartirish', quickSub: 'Havolani joylashtiring — sozlamalarni keyin o‘zgartirish mumkin.', urlAria: 'Havola', shorten: 'Qisqartirish',
    vsPrev: 'oldingi davrga nisbatan', clicksOverTime: 'Vaqt bo‘yicha o‘tishlar', grain: 'Qadam', day: 'Kun', week: 'Hafta', clicks: 'Bosishlar', scans: 'QR skanerlash', regions: 'Eng faol hududlar', more: 'Batafsil',
    topLinks: 'Eng faol havolalar', allLinks: 'Barcha havolalar', recent: 'So‘nggi havolalar', create: 'Yaratish', created: 'Havola yaratildi: ',
    kClicks: 'Bosishlar', kUnique: 'Noyob', kScans: 'QR skanerlash', kMobile: 'Mobil qurilmalardan', pp: 'f.p.', noPrev: 'oldingi davr uchun ma’lumot yo‘q', linkClicks: 'Havola orqali',
    last: 'so‘nggi', days: (n: number) => `${n} kun`, noClicks: 'Bu davrda o‘tishlar bo‘lmadi', noLinksYet: 'Hozircha havolalar yo‘q',
    history: (plan: string, n: number) => `«${plan}» tarifida statistika ${n} kun saqlanadi — so‘nggi ${n} kun ko‘rsatilgan.`, plans: 'Tariflar',
    regionsLock: 'Barcha hududlar — pullik tariflarda. Hozir top-3 ko‘rsatilgan.',
    steps: [['Birinchi havolani yarating', 'Manzilni kiriting, slag va UTM-teglarni belgilang.', '/app/links/new', 'Havola yaratish'], ['QR-kod yarating', 'Menyu, vizitka va qadoq uchun — logotip va ramka bilan.', '/app/qr', 'QR yaratish'], ['Link-in-bio sahifasini yig‘ing', 'Instagram profilidagi bitta havola barcha resurslaringizga.', '/app/pages', 'Sahifa yaratish']],
  },
};

const PERIODS = [7, 30, 90] as const;

/** Изменение к прошлому периоду: проценты для счётчиков, п.п. для доли. null — сравнивать не с чем. */
function delta(cur: number, prev: number): { v: number; text: string } | null {
  if (!prev) return null;
  const v = ((cur - prev) / prev) * 100;
  return { v, text: Math.abs(Math.round(v)) + '%' };
}

function Kpi({ label, icon, value, d, t }: { label: string; icon: string; value: string; d: { v: number; text: string } | null; t: typeof T.ru }) {
  return (
    <div className="card card-b kpi col g2">
      <div className="row between"><span className="t12 muted">{label}</span><span className={'i ' + icon + ' muted'} /></div>
      <span className="v">{value}</span>
      {d ? (
        <span className={'delta ' + (d.v >= 0 ? 'up' : 'down')}><span className={'i i12 ' + (d.v >= 0 ? 'i-up' : 'i-down')} />{d.text} <span className="muted fw4">{t.vsPrev}</span></span>
      ) : (
        <span className="delta muted">— <span className="fw4">{t.noPrev}</span></span>
      )}
    </div>
  );
}

function Skeleton({ label }: { label: string }) {
  return (
    <div className="col g4" aria-busy="true" aria-label={label}>
      <div className="grid c4 m-c2 g4">
        {[1, 2, 3, 4].map((x) => <div key={x} className="card card-b col g3"><div className="sk sk-line" style={{ width: '50%' }} /><div className="sk sk-kpi" /><div className="sk sk-line" style={{ width: '30%' }} /></div>)}
      </div>
      <div className="grid c3 g4">
        <div className="card card-b span2 col g4"><div className="sk sk-line l" style={{ width: '30%' }} /><div className="sk" style={{ height: 240 }} /></div>
        <div className="card card-b col g4"><div className="sk sk-line l" style={{ width: '40%' }} />{[1, 2, 3, 4, 5, 6].map((x) => <div key={x} className="sk sk-line" />)}</div>
      </div>
    </div>
  );
}

function Onboarding({ onCreated }: { onCreated(l: LinkT): void }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const me = useMe();
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const done = [me.usage.linksTotal > 0, me.usage.qrTotal > 0, false];
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const p = urlProblem(url);
    if (p) { setErr(errText(new ApiErr(422, 'url_' + p), lang)); return; }
    setBusy(true);
    setErr('');
    try {
      const l = await api.post<LinkT>('/links', { url: url.trim() });
      toast(t.created + shortLabel(l));
      setUrl('');
      onCreated(l);
    } catch (x) {
      console.error('quick shorten', x);
      setErr(errText(x, lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid c3 g4">
      <div className="card span2">
        <div className="card-h"><div className="col g1"><p className="t16 fw6">{t.onbTitle}</p><p className="t12 muted">{t.onbSub}</p></div><span className="badge b-out tnum">{done.filter(Boolean).length} / 3</span></div>
        <div className="col g0">
          {t.steps.map(([title, text, href, cta], i) => (
            <div key={href} className="row g4 px4 py3" style={{ borderBottom: '1px solid var(--border)', padding: '16px 20px' }}>
              <span className={'step-n' + (done[i] ? ' is-done' : '')}>{done[i] ? <I n="check" s={12} /> : i + 1}</span>
              <div className="col g1 grow"><p className="fw5">{title}</p><p className="t12 muted">{text}</p></div>
              <Link to={href} className={i === 0 ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}>{cta}</Link>
            </div>
          ))}
        </div>
      </div>
      <form className="card card-b col g3" onSubmit={submit} noValidate>
        <p className="t16 fw6">{t.quick}</p>
        <p className="t12 muted">{t.quickSub}</p>
        <input className={'input' + (err ? ' is-error' : '')} type="url" placeholder="https://" aria-label={t.urlAria} value={url} disabled={busy}
          onChange={(e) => { setUrl(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'quick-err' : undefined} />
        {err && <p className="ferr" id="quick-err"><I n="alert" s={12} />{err}</p>}
        <button type="submit" className="btn btn-primary w100" disabled={busy}>{busy && <I n="loader" className="spin" />}{t.shorten}</button>
      </form>
    </div>
  );
}

export default function Dashboard(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const me = useMe();
  const { refresh } = useAuth();
  const [period, setPeriod] = useState(1);
  const [grain, setGrain] = useState<'day' | 'week'>('day');
  const days = PERIODS[period];
  const { data, error, loading, reload } = useApi<Overview>(`/stats/overview?days=${days}`);

  const ru = lang === 'ru';
  const P = PERIODS.map((n) => t.days(n));
  const who = me.user.company || me.user.name || fmtPhone(me.user.phone);
  const used = me.usage.linksMonth, max = me.limits.linksPerMonth;
  const isLimit = max > 0 && used >= max * 0.9;

  const chart = useMemo(() => {
    if (!data) return null;
    const s = data.series;
    if (grain === 'day') {
      return {
        kind: 'line' as const, labels: s.map((d) => fmtDay(d.day)),
        series: [{ name: t.clicks, values: s.map((d) => d.clicks), color: 'var(--chart-1)' }, { name: t.scans, values: s.map((d) => d.scans), color: 'var(--chart-3)' }],
      };
    }
    const labels: string[] = [], c: number[] = [], q: number[] = [];
    for (let i = 0; i < s.length; i += 7) {
      const w = s.slice(i, i + 7);
      const a = w[0].day, b = w[w.length - 1].day;
      labels.push(a === b ? fmtDay(a) : a.slice(8, 10) + (a.slice(5, 7) !== b.slice(5, 7) ? '.' + a.slice(5, 7) : '') + '–' + fmtDay(b));
      c.push(w.reduce((x, d) => x + d.clicks, 0));
      q.push(w.reduce((x, d) => x + d.scans, 0));
    }
    return {
      kind: 'bar' as const, labels,
      series: [{ name: t.linkClicks, values: c.map((x, i) => x - q[i]), color: 'var(--chart-1)' }, { name: t.scans, values: q, color: 'var(--chart-3)' }],
    };
  }, [data, grain, t]);

  const onCreated = () => {
    reload();
    refresh().catch((e) => console.error('me refresh', e));
  };

  const tot = data?.totals, prev = data?.prev;
  const mobShare = tot && tot.clicks ? (tot.mobile / tot.clicks) * 100 : 0;
  const mobPrev = prev && prev.clicks ? (prev.mobile / prev.clicks) * 100 : 0;
  const regMax = data?.regions.reduce((m, r) => Math.max(m, r.count), 0) || 1;
  const planName = PLAN_NAMES[me.user.plan][ru ? 0 : 1];

  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">{t.title}</h1><p className="muted">{who} · {t.last} {P[period]}</p></div>
        <div className="row g2 wrap">
          <div className="seg" role="group" aria-label={t.period}>
            {P.map((l, i) => <button key={l} type="button" className={period === i ? 'is-on' : ''} aria-pressed={period === i} onClick={() => setPeriod(i)}>{l}</button>)}
          </div>
        </div>
      </div>

      {isLimit && (
        <div className="alert a-warn m-col" role="status">
          <I n="gauge" />
          <div className="col g1 grow"><p className="fw6">{t.limitTitle(fmtNum(used), fmtNum(max))}</p><p className="muted">{t.limitText}</p><div className="progress p-warn mt2" style={{ maxWidth: 360 }}><span style={{ width: Math.min(100, Math.round((used / max) * 100)) + '%' }} /></div></div>
          <Link to="/app/billing" className="btn btn-primary btn-sm">{t.upgrade}</Link>
        </div>
      )}

      {data?.period.limited && (
        <div className="limit"><I n="lock" /><p className="grow">{t.history(planName, data.period.historyDays)}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>
      )}

      {error && !loading ? (
        <div className="card empty" role="alert">
          <span className="ico err"><I n="alert" s={20} /></span>
          <p className="t16 fw6">{t.errTitle}</p>
          <p className="muted" style={{ maxWidth: 420 }}>{t.errText}</p>
          <button type="button" className="btn btn-outline" onClick={() => reload()}><I n="refresh" />{t.retry}</button>
        </div>
      ) : loading || !data || !tot || !prev || !chart ? (
        <Skeleton label={t.loading} />
      ) : data.linksTotal === 0 ? (
        <Onboarding onCreated={onCreated} />
      ) : (
        <>
          <div className="grid c4 m-c2 g4">
            <Kpi t={t} label={t.kClicks} icon="i-click" value={fmtNum(tot.clicks)} d={delta(tot.clicks, prev.clicks)} />
            <Kpi t={t} label={t.kUnique} icon="i-user" value={fmtNum(tot.unique)} d={delta(tot.unique, prev.unique)} />
            <Kpi t={t} label={t.kScans} icon="i-scan" value={fmtNum(tot.scans)} d={delta(tot.scans, prev.scans)} />
            <Kpi t={t} label={t.kMobile} icon="i-phone-d" value={fmtPct(tot.mobile, tot.clicks)}
              d={prev.clicks && tot.clicks ? { v: mobShare - mobPrev, text: Math.abs(Math.round(mobShare - mobPrev)) + ' ' + t.pp } : null} />
          </div>

          <div className="grid c3 g4">
            <div className="card span2">
              <div className="card-h">
                <p className="t16 fw6">{t.clicksOverTime}</p>
                <div className="seg" role="group" aria-label={t.grain}>
                  <button type="button" className={grain === 'day' ? 'is-on' : ''} aria-pressed={grain === 'day'} onClick={() => setGrain('day')}>{t.day}</button>
                  <button type="button" className={grain === 'week' ? 'is-on' : ''} aria-pressed={grain === 'week'} onClick={() => setGrain('week')}>{t.week}</button>
                </div>
              </div>
              <div className="card-b col g3">
                <Chart kind={chart.kind} height={260} labels={chart.labels} series={chart.series} />
                <div className="legend"><span><span className="sw" style={{ background: 'var(--chart-1)' }} />{t.clicks}</span><span><span className="sw" style={{ background: 'var(--chart-3)' }} />{t.scans}</span></div>
              </div>
            </div>
            <div className="card">
              <div className="card-h"><p className="t16 fw6">{t.regions}</p>{data.top[0] && <Link to={`/app/links/${data.top[0].id}`} className="t12">{t.more}</Link>}</div>
              <div className="card-b col g4">
                {data.regions.slice(0, 6).map((r) => (
                  <div key={r.key} className="hbar"><span className="trunc">{regionName(r.key, lang, true)}</span><span className="tnum right muted">{fmtNum(r.count)}</span><span className="tnum right fw5">{fmtPct(r.count, tot.clicks)}</span><span className="track"><span style={{ width: Math.round((r.count / regMax) * 100) + '%' }} /></span></div>
                ))}
                {!data.regions.length && <p className="muted center" style={{ padding: '24px 0' }}>{t.noClicks}</p>}
                {data.regionsLocked && <div className="limit"><I n="lock" /><p className="grow t12">{t.regionsLock}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>}
              </div>
            </div>
          </div>

          <div className="grid c2 g4">
            <div className="card">
              <div className="card-h"><p className="t16 fw6">{t.topLinks}</p><Link to="/app/links?sort=clicks" className="t12">{t.allLinks}</Link></div>
              <div className="col g0">
                {data.top.map((l, i) => (
                  <Link key={l.id} to={`/app/links/${l.id}`} className="row g3" style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', color: 'inherit', textDecoration: 'none' }}>
                    <span className="t12 muted tnum" style={{ width: 16 }}>{i + 1}</span>
                    <div className="col g0 grow minw0"><span className="mono fw5 trunc" style={{ fontSize: 13 }}>{shortLabel(l)}</span><span className="t12 muted trunc">{l.title || l.url}</span></div>
                    <span className="tnum fw6 nowrap">{fmtNum(l.periodClicks)}</span>
                  </Link>
                ))}
                {!data.top.length && <p className="muted center" style={{ padding: 24 }}>{t.noClicks}</p>}
              </div>
            </div>
            <div className="card">
              <div className="card-h"><p className="t16 fw6">{t.recent}</p><Link to="/app/links/new" className="btn btn-outline btn-sm"><I n="plus" />{t.create}</Link></div>
              <div className="col g0">
                {data.recent.map((l) => (
                  <div key={l.id} className="row g3" style={{ padding: '10px 12px 10px 20px', borderBottom: '1px solid var(--border)' }}>
                    <Link to={`/app/links/${l.id}`} className="col g0 grow minw0" style={{ color: 'inherit', textDecoration: 'none' }}><span className="mono fw5 trunc" style={{ fontSize: 13 }}>{shortLabel(l)}</span><span className="t12 muted trunc">{l.url}</span></Link>
                    <span className="t12 muted nowrap dk">{fmtAgo(l.createdAt, lang)}</span>
                    <CopyBtn text={l.shortUrl} label={(ru ? 'Копировать ' : 'Nusxa olish ') + shortLabel(l)} />
                  </div>
                ))}
                {!data.recent.length && <p className="muted center" style={{ padding: 24 }}>{t.noLinksYet}</p>}
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

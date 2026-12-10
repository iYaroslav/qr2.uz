// Статистика ссылки — порт prototype/LinkStats.dc.html. Данные: GET /api/links/:id/stats?days=|from=&to=,
// сравнение — тот же отчёт за прошлый период, CSV — /api/links/:id/export.csv. Регионы — RegionMap (14 областей).
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type KV, type LinkStats as Stats } from '../lib/api';
import { useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtDay, fmtNum, fmtPct } from '../lib/format';
import { regionName, UZ_REGIONS } from '../../shared/regions';
import { addDay, countryName, dayDiff, fmtIsoDay, refLabel, shortLabel, tashToday, uaLabel } from '../lib/links-util';
import { CopyBtn, I, Modal } from '../components/ui';
import { Chart, type Series } from '../components/Chart';
import { RegionMap } from '../components/RegionMap';
import { Hbar, PaywallDialog, StatusBadge, downloadApi, minPlan, PLAN_LABEL } from '../components/LinksKit';
import '../styles/pages-links.css';

const T = {
  ru: {
    back: 'Ссылки', copy: 'Копировать короткую ссылку', edit: 'Редактировать', del: 'Удалить ссылку', period: 'Период', compare: 'Сравнить с прошлым периодом',
    customTitle: 'Свой период', from: 'С', to: 'По', customWarn: (p: string, n: number) => `На тарифе «${p}» доступны последние ${n} дней`, cancel: 'Отмена', apply: 'Применить', badRange: 'Проверьте даты: «С» не позже «По»',
    errTitle: 'Не удалось загрузить статистику', errText: 'Переходы продолжают учитываться. Попробуйте обновить через минуту.', retry: 'Повторить',
    nfTitle: 'Ссылка не найдена', nfText: 'Возможно, её удалили. Вернитесь к списку ссылок.',
    noTitle: 'Переходов пока нет', noText: 'Поделитесь ссылкой в Instagram, Telegram или распечатайте QR-код — статистика появится после первого перехода.', copyLink: 'Скопировать ссылку', getQr: 'Скачать QR',
    overTime: 'Переходы по времени', grain: 'Шаг', hour: 'Час', day: 'День', week: 'Неделя', chartType: 'Тип графика', line: 'Линия', bars: 'Столбцы',
    lockTitle: (n: number) => `История старше ${n} дней`, lockText: (p: string) => `Данные за этот период сохранены. Чтобы их увидеть, перейдите на тариф «${p}».`, upgrade: (p: string) => `Перейти на «${p}»`,
    regions: 'Регионы Узбекистана', regionsSub: '14 регионов', rank: 'Рейтинг регионов', abroad: 'Вне Узбекистана', more: (n: number) => `Ещё ${n} ${n === 1 ? 'регион' : n < 5 ? 'региона' : 'регионов'}`, regionsLock: 'Все регионы — на платных тарифах. Сейчас показан топ-3.', plans: 'Тарифы',
    devices: 'Устройства', devTabs: ['Устройства', 'ОС', 'Браузеры'], refs: 'Источники переходов', source: 'Источник', clicks: 'Клики', share: 'Доля', qrSrc: 'QR-код', others: 'Другие',
    qrVsClick: 'QR или клик', linkClicks: 'Клики', scans: 'Сканы QR', qrNote: 'Сканы определяем по QR-коду с меткой ссылки.', prevPeriod: 'Прошлый период', prevLegend: 'Прошлый период (пунктир)',
    peak: 'Пик переходов', peakOf: (p: string) => `${p} переходов за период — в этот час`, peakNote: 'Время — по Ташкенту. Публикуйте посты и рассылки незадолго до пика.',
    kClicks: 'Клики', kUnique: 'Уникальные', kScans: 'Сканы QR', kMobile: 'С мобильных', pp: 'п.п.', vsPrev: 'к прошлому периоду', noPrev: 'нет данных за прошлый период',
    delTitle: 'Удалить ссылку?', delText: 'Короткая ссылка и QR-код перестанут работать, статистика будет удалена. Действие нельзя отменить.', typeSlug: 'Для подтверждения введите', delConfirm: 'Удалить навсегда', deleted: 'Ссылка удалена',
    disTitle: 'Отключить ссылку?', disText: 'Посетители увидят страницу «Ссылка отключена». Статистика сохранится, включить можно в любой момент.', disable: 'Отключить', enable: 'Включить', disabledMsg: 'Ссылка отключена', enabledMsg: 'Ссылка включена',
    exported: 'Экспорт готов', csvPaywall: 'Выгружайте переходы в CSV: время, регион, устройство, источник — для отчётов и Excel.', blocked: 'Ссылка заблокирована', blockedText: 'Переходы по ней не работают. Если это ошибка — напишите в поддержку.', loading: 'Загрузка',
    periods: ['7 дней', '30 дней', '90 дней', 'Свой'], hint: 'Наведите или выберите столбец для подробностей',
  },
  uz: {
    back: 'Havolalar', copy: 'Qisqa havoladan nusxa olish', edit: 'Tahrirlash', del: 'Havolani o‘chirish', period: 'Davr', compare: 'O‘tgan davr bilan solishtirish',
    customTitle: 'O‘z davringiz', from: 'Dan', to: 'Gacha', customWarn: (p: string, n: number) => `«${p}» tarifida so‘nggi ${n} kun mavjud`, cancel: 'Bekor qilish', apply: 'Qo‘llash', badRange: 'Sanalarni tekshiring: «Dan» «Gacha»dan keyin bo‘lmasin',
    errTitle: 'Statistikani yuklab bo‘lmadi', errText: 'O‘tishlar hisoblanishda davom etmoqda. Bir daqiqadan so‘ng yangilab ko‘ring.', retry: 'Qayta urinish',
    nfTitle: 'Havola topilmadi', nfText: 'Ehtimol, u o‘chirilgan. Havolalar ro‘yxatiga qayting.',
    noTitle: 'Hozircha o‘tishlar yo‘q', noText: 'Havolani Instagram, Telegram’da ulashing yoki QR-kodni chop eting — statistika birinchi o‘tishdan keyin paydo bo‘ladi.', copyLink: 'Havoladan nusxa olish', getQr: 'QR yuklab olish',
    overTime: 'Vaqt bo‘yicha o‘tishlar', grain: 'Qadam', hour: 'Soat', day: 'Kun', week: 'Hafta', chartType: 'Grafik turi', line: 'Chiziq', bars: 'Ustunlar',
    lockTitle: (n: number) => `${n} kundan eski tarix`, lockText: (p: string) => `Bu davr ma’lumotlari saqlangan. Ularni ko‘rish uchun «${p}» tarifiga o‘ting.`, upgrade: (p: string) => `«${p}»ga o‘tish`,
    regions: 'O‘zbekiston hududlari', regionsSub: '14 ta hudud', rank: 'Hududlar reytingi', abroad: 'O‘zbekistondan tashqarida', more: (n: number) => `Yana ${n} ta hudud`, regionsLock: 'Barcha hududlar — pullik tariflarda. Hozir top-3 ko‘rsatilgan.', plans: 'Tariflar',
    devices: 'Qurilmalar', devTabs: ['Qurilmalar', 'OT', 'Brauzerlar'], refs: 'O‘tish manbalari', source: 'Manba', clicks: 'Bosishlar', share: 'Ulush', qrSrc: 'QR-kod', others: 'Boshqalar',
    qrVsClick: 'QR yoki bosish', linkClicks: 'Bosishlar', scans: 'QR skanerlash', qrNote: 'Skanerlashlar havola belgisi bor QR-kod orqali aniqlanadi.', prevPeriod: 'O‘tgan davr', prevLegend: 'O‘tgan davr (punktir)',
    peak: 'O‘tishlar cho‘qqisi', peakOf: (p: string) => `davrdagi o‘tishlarning ${p} — shu soatda`, peakNote: 'Vaqt — Toshkent bo‘yicha. Postlar va xabarlarni cho‘qqidan biroz oldin joylang.',
    kClicks: 'Bosishlar', kUnique: 'Noyob', kScans: 'QR skanerlash', kMobile: 'Mobil qurilmalardan', pp: 'f.p.', vsPrev: 'oldingi davrga', noPrev: 'oldingi davr uchun ma’lumot yo‘q',
    delTitle: 'Havolani o‘chirasizmi?', delText: 'Qisqa havola va QR-kod ishlamay qoladi, statistika o‘chiriladi. Bu amalni bekor qilib bo‘lmaydi.', typeSlug: 'Tasdiqlash uchun kiriting:', delConfirm: 'Butunlay o‘chirish', deleted: 'Havola o‘chirildi',
    disTitle: 'Havolani o‘chirib qo‘yasizmi?', disText: 'Tashrif buyuruvchilar «Havola o‘chirilgan» sahifasini ko‘radi. Statistika saqlanadi, istalgan vaqtda yoqish mumkin.', disable: 'O‘chirib qo‘yish', enable: 'Yoqish', disabledMsg: 'Havola o‘chirib qo‘yildi', enabledMsg: 'Havola yoqildi',
    exported: 'Eksport tayyor', csvPaywall: 'O‘tishlarni CSV’ga yuklang: vaqt, hudud, qurilma, manba — hisobotlar va Excel uchun.', blocked: 'Havola bloklangan', blockedText: 'U orqali o‘tishlar ishlamaydi. Agar bu xato bo‘lsa — yordam xizmatiga yozing.', loading: 'Yuklanmoqda',
    periods: ['7 kun', '30 kun', '90 kun', 'O‘zim'], hint: 'Batafsil ma’lumot uchun ustunni tanlang',
  },
};

const PRESET = [7, 30, 90];
type Grain = 'hour' | 'day' | 'week';

function delta(cur: number, prev: number): { v: number; text: string } | null {
  if (!prev) return null;
  const v = ((cur - prev) / prev) * 100;
  return { v, text: Math.abs(Math.round(v)) + '%' };
}

function Kpi({ label, icon, value, d, t }: { label: string; icon: string; value: string; d: { v: number; text: string } | null; t: typeof T.ru }) {
  return (
    <div className="card card-b kpi col g2 ls-kpi">
      <div className="row between"><span className="t12 muted">{label}</span><I n={icon} className="muted" /></div>
      <span className="v">{value}</span>
      {d ? <span className={'delta ' + (d.v >= 0 ? 'up' : 'down')}><I n={d.v >= 0 ? 'up' : 'down'} s={12} />{d.text} <span className="muted fw4">{t.vsPrev}</span></span>
        : <span className="delta muted">— <span className="fw4">{t.noPrev}</span></span>}
    </div>
  );
}

/** Сжатие по неделям: сумма по 7 дней от начала. */
function byWeek(days: string[], vals: number[][]): { labels: string[]; vals: number[][] } {
  const labels: string[] = [];
  const out = vals.map(() => [] as number[]);
  for (let i = 0; i < days.length; i += 7) {
    const a = days[i], b = days[Math.min(days.length, i + 7) - 1];
    labels.push(a === b ? fmtDay(a) : a.slice(8, 10) + (a.slice(5, 7) !== b.slice(5, 7) ? '.' + a.slice(5, 7) : '') + '–' + fmtDay(b));
    vals.forEach((v, k) => out[k].push(v.slice(i, i + 7).reduce((s, x) => s + x, 0)));
  }
  return { labels, vals: out };
}

export default function LinkStats(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const ru = lang === 'ru';
  const me = useMe();
  const { refresh } = useAuth();
  const nav = useNavigate();
  const { id = '' } = useParams();

  const [period, setPeriod] = useState(1);
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState({ from: '', to: '' });
  const [cmp, setCmp] = useState(false);
  const [grain, setGrain] = useState<Grain>('day');
  const [kind, setKind] = useState<'line' | 'bar'>('line');
  const [devTab, setDevTab] = useState(0);
  const [abroad, setAbroad] = useState(false);
  const [dlg, setDlg] = useState<'' | 'delete' | 'disable' | 'payCsv'>('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const today = tashToday();
  const req = period === 3 && custom ? custom : { from: addDay(today, -(PRESET[period] - 1)), to: today };
  const path = period === 3 && custom ? `/links/${id}/stats?from=${custom.from}&to=${custom.to}` : `/links/${id}/stats?days=${PRESET[period]}`;
  const { data, setData, error, loading, reload } = useApi<Stats>(path);
  const prevPath = cmp && data && !data.period.limited ? `/links/${id}/stats?from=${addDay(data.period.from, -data.period.days)}&to=${addDay(data.period.from, -1)}` : null;
  const { data: prevData } = useApi<Stats>(prevPath);
  const prevOk = !!prevData && !prevData.period.limited && prevData.period.days === data?.period.days;

  const link = data?.link;
  const hist = me.limits.historyDays;
  const upPlan = PLAN_LABEL[minPlan((l) => l.historyDays > hist)][ru ? 0 : 1];
  const myPlan = PLAN_LABEL[me.user.plan][ru ? 0 : 1];

  // ── график ──
  const chart = useMemo(() => {
    if (!data) return null;
    const s = data.series;
    let missing = 0;
    let days = s.map((d) => d.day);
    let cur = s.map((d) => d.clicks), sc = s.map((d) => d.scans);
    if (data.period.limited) {
      missing = Math.max(0, dayDiff(req.from, data.period.from));
      const pad = Array.from({ length: missing }, (_, i) => addDay(req.from, i));
      days = [...pad, ...days];
      cur = [...pad.map(() => 0), ...cur];
      sc = [...pad.map(() => 0), ...sc];
    }
    const prev = prevOk && prevData ? prevData.series.map((d) => d.clicks) : null;
    let labels: string[], vals: number[][];
    if (grain === 'hour') {
      labels = data.hours.map((_, h) => String(h).padStart(2, '0') + ':00');
      const hs = data.hours;
      const series: Series[] = [{ name: t.clicks, values: hs, color: 'var(--chart-1)' }];
      return { labels, series, lockFrac: 0, kind: kind };
    }
    if (grain === 'week') {
      const w = byWeek(days, prev ? [cur, sc, prev] : [cur, sc]);
      labels = w.labels; vals = w.vals;
    } else {
      labels = days.map(fmtDay); vals = prev ? [cur, sc, prev] : [cur, sc];
    }
    const series: Series[] = kind === 'bar'
      ? [{ name: t.linkClicks, values: vals[0].map((x, i) => x - vals[1][i]), color: 'var(--chart-1)' }, { name: t.scans, values: vals[1], color: 'var(--chart-3)' }]
      : [{ name: t.clicks, values: vals[0], color: 'var(--chart-1)' }, ...(cmp && vals[2] ? [{ name: t.prevPeriod, values: vals[2], color: 'var(--chart-3)', dash: true }] : [])];
    const lockFrac = missing ? missing / days.length : 0;
    return { labels, series, lockFrac, kind };
  }, [data, prevData, prevOk, grain, kind, cmp, t, req.from]);

  const tot = data?.totals, prev = data?.prev;

  // ── регионы ──
  const reg = useMemo(() => {
    if (!data) return null;
    const uzKeys = new Set<string>([...UZ_REGIONS.map((r) => r.key), 'uz']);
    const uz = data.regions.filter((r) => uzKeys.has(r.key));
    const uzTotal = uz.reduce((s, r) => s + r.count, 0);
    const values: Record<string, number> = {};
    for (const r of uz) values[r.key] = uzTotal ? (r.count / uzTotal) * 100 : 0;
    const rank = data.regions.filter((r) => r.key !== 'abroad');
    const top = rank.slice(0, 6);
    const rest = rank.slice(6);
    const abroadN = data.regions.find((r) => r.key === 'abroad')?.count ?? 0;
    return { values, top, rest, restN: rest.reduce((s, r) => s + r.count, 0), max: rank[0]?.count ?? 1, abroadN };
  }, [data]);

  // ── источники: QR отдельно, прямые без QR ──
  const refs = useMemo(() => {
    if (!data || !tot) return [];
    const m = new Map<string, { name: string; icon: string; c: number }>();
    if (tot.scans) m.set('qr', { name: t.qrSrc, icon: 'scan', c: tot.scans });
    for (const r of data.referrers) {
      const lb = refLabel(r.key, lang);
      const c = r.key === 'direct' ? Math.max(0, r.count - tot.scans) : r.count;
      if (!c) continue;
      const k = lb.name;
      const x = m.get(k);
      if (x) x.c += c; else m.set(k, { ...lb, c });
    }
    const list = [...m.values()].sort((a, b) => b.c - a.c);
    if (list.length <= 7) return list;
    const other = list.slice(6).reduce((s, x) => s + x.c, 0);
    return [...list.slice(0, 6), { name: t.others, icon: 'more', c: other }];
  }, [data, tot, lang, t]);

  const devRows: KV[] = data ? [data.devices, data.os, data.browsers][devTab] : [];
  const devKind = (['devices', 'os', 'browsers'] as const)[devTab];
  const devMerged = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of devRows) { const n = uaLabel(devKind, r.key, lang); m.set(n, (m.get(n) ?? 0) + r.count); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [devRows, devKind, lang]);

  const peakH = data ? data.hours.reduce((b, v, h, a) => (v > a[b] ? h : b), 0) : 0;
  const hoursMax = data ? Math.max(1, ...data.hours) : 1;
  const hoursSum = data ? data.hours.reduce((s, x) => s + x, 0) : 0;

  // ── действия ──
  const setDisabled = async (disabled: boolean) => {
    if (!link) return;
    setBusy(true);
    try {
      const l = await api.patch<Stats['link']>('/links/' + link.id, { disabled });
      setData((d) => (d ? { ...d, link: l } : d));
      setDlg('');
      toast(disabled ? t.disabledMsg : t.enabledMsg);
    } catch (e) {
      console.error('toggle disabled', e);
      toast(errText(e, lang), { kind: 'err' });
    } finally {
      setBusy(false);
    }
  };
  const doDelete = async () => {
    if (!link || confirm.trim() !== link.slug) return;
    setBusy(true);
    try {
      await api.del('/links/' + link.id);
      toast(t.deleted);
      refresh().catch((e) => console.error('me refresh', e));
      nav('/app/links', { replace: true });
    } catch (e) {
      console.error('delete link', e);
      toast(errText(e, lang), { kind: 'err' });
      setBusy(false);
    }
  };
  const exportCsv = () => {
    if (!me.limits.csvExport) { setDlg('payCsv'); return; }
    const q = period === 3 && custom ? `from=${custom.from}&to=${custom.to}` : `days=${PRESET[period]}`;
    downloadApi(`/links/${id}/export.csv?${q}`, `qr2-${link?.slug ?? id}.csv`).then(() => toast(t.exported), (e) => { console.error('export csv', e); toast(errText(e, lang), { kind: 'err' }); });
  };
  const openCustom = () => { setDraft(custom ?? { from: addDay(today, -(Math.min(hist, 90) - 1)), to: today }); setCustomOpen(true); };
  const draftBad = !draft.from || !draft.to || draft.from > draft.to;
  const earliest = addDay(today, -(hist - 1));

  const nf = error instanceof ApiErr && error.status === 404;
  const rangeLabel = `${fmtDay(req.from)} – ${fmtIsoDay(req.to)}`;

  if (nf) {
    return (
      <main className="content">
        <Link to="/app/links" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }}><I n="arrow-l" />{t.back}</Link>
        <div className="card empty" role="alert"><span className="ico err"><I n="unlink" s={20} /></span><p className="t16 fw6">{t.nfTitle}</p><p className="muted">{t.nfText}</p></div>
      </main>
    );
  }

  return (
    <main className="content">
      <div className="col g4">
        <Link to="/app/links" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }}><I n="arrow-l" />{t.back}</Link>
        {link ? (
          <div className="row between ai-start wrap g4">
            <div className="col g2 minw0" style={{ maxWidth: 720 }}>
              <div className="row g2 wrap"><h1 className="t24 fw7" style={{ wordBreak: 'break-word' }}>{link.title || link.slug}</h1><StatusBadge link={link} /></div>
              <div className="row g2 wrap"><span className="mono fw5 acc selectable" style={{ fontSize: 16 }}>{shortLabel(link)}</span><CopyBtn text={link.shortUrl} label={t.copy} /></div>
              <div className="row g2 minw0"><I n="arrow-r" s={12} className="muted" /><span className="tip minw0" tabIndex={0}><a href={link.url} target="_blank" rel="noopener noreferrer" className="t12 trunc" style={{ display: 'block', maxWidth: 560, color: 'var(--muted-foreground)' }}>{link.url}</a><span className="tip-c">{link.url}</span></span></div>
            </div>
            <div className="row g2 wrap">
              <Link to={`/app/links/${link.id}/edit`} className="btn btn-outline btn-sm"><I n="pencil" />{t.edit}</Link>
              <Link to={`/app/qr?edit=${link.id}`} className="btn btn-outline btn-sm"><I n="qr" />QR</Link>
              {!link.blocked && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => { if (link.disabled) void setDisabled(false); else setDlg('disable'); }}><I n="power" />{link.disabled ? t.enable : t.disable}</button>}
              <button type="button" className="btn btn-ghost btn-icon btn-sm err" onClick={() => { setConfirm(''); setDlg('delete'); }} aria-label={t.del}><I n="trash" /></button>
            </div>
          </div>
        ) : (
          <div className="col g2" aria-busy="true"><div className="sk sk-line l" style={{ width: 280, height: 28 }} /><div className="sk sk-line" style={{ width: 180 }} /><div className="sk sk-line" style={{ width: 320 }} /></div>
        )}
      </div>

      {link?.blocked && <div className="alert a-err" role="alert"><I n="ban" /><div className="col g1 grow"><p className="fw6">{t.blocked}</p><p className="muted">{link.blockedReason || t.blockedText}</p></div></div>}

      <div className="row between wrap g3 card p3 ls-period">
        <div className="row g3 wrap">
          <div className="seg" role="group" aria-label={t.period}>
            {t.periods.map((l, i) => <button key={l} type="button" className={period === i && (i !== 3 || custom) ? 'is-on' : ''} aria-pressed={period === i} onClick={() => { if (i === 3) openCustom(); else { setPeriod(i); setCustomOpen(false); } }}>{l}</button>)}
          </div>
          <span className="t12 muted tnum">{rangeLabel}</span>
        </div>
        <div className="row g4 wrap">
          <label className="row g2 switch-hit"><button type="button" className="switch" role="switch" aria-checked={cmp} onClick={() => { setCmp(!cmp); setKind('line'); if (grain === 'hour') setGrain('day'); }} aria-label={t.compare} /><span>{t.compare}</span></label>
          <button type="button" className="btn btn-outline btn-sm" onClick={exportCsv}>{!me.limits.csvExport ? <I n="lock" /> : <I n="download" />}CSV</button>
        </div>
        {customOpen && (
          <form className="popover p4 col g3 ls-custom" onSubmit={(e) => { e.preventDefault(); if (draftBad) return; setCustom({ ...draft }); setPeriod(3); setCustomOpen(false); }}>
            <p className="fw6">{t.customTitle}</p>
            <div className="grid c2 m-c2 g2">
              <div className="field"><label className="label t12" htmlFor="df">{t.from}</label><input id="df" type="date" className="input tnum" value={draft.from} max={today} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></div>
              <div className="field"><label className="label t12" htmlFor="dt">{t.to}</label><input id="dt" type="date" className="input tnum" value={draft.to} max={today} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></div>
            </div>
            {draft.from && draft.from < earliest && <p className="t12 warn row g1"><I n="lock" s={12} />{t.customWarn(myPlan, hist)}</p>}
            {draft.from && draft.to && draft.from > draft.to && <p className="ferr"><I n="alert" s={12} />{t.badRange}</p>}
            <div className="row g2" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn btn-ghost btn-sm" onClick={() => setCustomOpen(false)}>{t.cancel}</button><button type="submit" className="btn btn-primary btn-sm" disabled={draftBad}>{t.apply}</button></div>
          </form>
        )}
      </div>

      {error && !loading ? (
        <div className="card empty" role="alert"><span className="ico err"><I n="alert" s={20} /></span><p className="t16 fw6">{t.errTitle}</p><p className="muted">{t.errText}</p><button type="button" className="btn btn-outline" onClick={() => reload()}><I n="refresh" />{t.retry}</button></div>
      ) : !data || !tot || !prev || !chart || !reg || (loading && data.link.id !== id) ? (
        <div className="col g4" aria-busy="true" aria-label={t.loading}>
          <div className="grid c4 m-c2 g4">{[1, 2, 3, 4].map((x) => <div key={x} className="card card-b col g3"><div className="sk sk-line" style={{ width: '50%' }} /><div className="sk sk-kpi" /></div>)}</div>
          <div className="card card-b col g3"><div className="sk sk-line l" style={{ width: '20%' }} /><div className="sk" style={{ height: 280 }} /></div>
          <div className="grid c2 g4"><div className="card card-b"><div className="sk" style={{ height: 220 }} /></div><div className="card card-b"><div className="sk" style={{ height: 220 }} /></div></div>
        </div>
      ) : data.link.clicks === 0 ? (
        <div className="card empty"><span className="ico"><I n="chart" s={20} /></span><p className="t16 fw6">{t.noTitle}</p><p className="muted" style={{ maxWidth: 440 }}>{t.noText}</p>
          <div className="row g2 wrap jc"><CopyBtn text={data.link.shortUrl} className="btn btn-primary" label={t.copyLink}>{t.copyLink}</CopyBtn><Link to={`/app/qr?edit=${data.link.id}`} className="btn btn-outline"><I n="qr" />{t.getQr}</Link></div>
        </div>
      ) : (
        <div className={'col g6' + (loading ? ' lk-dim' : '')} style={{ gap: 'inherit' }}>
          <div className="grid c4 m-c2 g4">
            <Kpi t={t} label={t.kClicks} icon="click" value={fmtNum(tot.clicks)} d={delta(tot.clicks, prev.clicks)} />
            <Kpi t={t} label={t.kUnique} icon="user" value={fmtNum(tot.unique)} d={delta(tot.unique, prev.unique)} />
            <Kpi t={t} label={t.kScans} icon="scan" value={fmtNum(tot.scans)} d={delta(tot.scans, prev.scans)} />
            <Kpi t={t} label={t.kMobile} icon="phone-d" value={fmtPct(tot.mobile, tot.clicks)}
              d={prev.clicks && tot.clicks ? (() => { const v = (tot.mobile / tot.clicks - prev.mobile / prev.clicks) * 100; return { v, text: Math.abs(Math.round(v)) + ' ' + t.pp }; })() : null} />
          </div>

          <div className="card">
            <div className="card-h wrap">
              <p className="t16 fw6">{t.overTime}</p>
              <div className="row g2 wrap">
                <div className="seg" role="group" aria-label={t.grain}>
                  {([['hour', t.hour], ['day', t.day], ['week', t.week]] as [Grain, string][]).map(([g, l]) => <button key={g} type="button" className={grain === g ? 'is-on' : ''} aria-pressed={grain === g} onClick={() => setGrain(g)}>{l}</button>)}
                </div>
                <div className="seg" role="group" aria-label={t.chartType}>
                  <button type="button" className={kind === 'line' ? 'is-on' : ''} aria-pressed={kind === 'line'} onClick={() => setKind('line')} aria-label={t.line}><I n="up" /></button>
                  <button type="button" className={kind === 'bar' ? 'is-on' : ''} aria-pressed={kind === 'bar'} onClick={() => { setKind('bar'); setCmp(false); }} aria-label={t.bars} disabled={grain === 'hour'}><I n="chart" /></button>
                </div>
              </div>
            </div>
            <div className="card-b col g3">
              <div className="lock-ov">
                <Chart kind={grain === 'hour' ? 'bar' : chart.kind} height={280} labels={chart.labels} series={chart.series} />
                {chart.lockFrac > 0 && grain !== 'hour' && (
                  <div className="lock-c ls-lock" style={{ width: Math.max(36, Math.round(chart.lockFrac * 100)) + '%' }}>
                    <span className="stub-ico" style={{ width: 40, height: 40 }}><I n="lock" s={20} className="acc" /></span>
                    <p className="fw6">{t.lockTitle(hist)}</p><p className="t12 muted" style={{ maxWidth: 280 }}>{t.lockText(upPlan)}</p>
                    <Link to="/app/billing" className="btn btn-primary btn-sm">{t.upgrade(upPlan)}</Link>
                  </div>
                )}
              </div>
              <div className="legend">
                {grain === 'hour' ? <span><span className="sw" style={{ background: 'var(--chart-1)' }} />{t.clicks}</span>
                  : kind === 'bar' ? <><span><span className="sw" style={{ background: 'var(--chart-1)' }} />{t.linkClicks}</span><span><span className="sw" style={{ background: 'var(--chart-3)' }} />{t.scans}</span></>
                    : <><span><span className="sw" style={{ background: 'var(--chart-1)' }} />{t.clicks}</span>{cmp && prevOk && <span><span className="sw dash" />{t.prevLegend}</span>}</>}
              </div>
            </div>
          </div>

          <div className="grid c3 g4">
            <div className="card span2">
              <div className="card-h"><p className="t16 fw6">{t.regions}</p><span className="t12 muted">{t.regionsSub}</span></div>
              <div className="card-b"><RegionMap values={reg.values} /></div>
            </div>
            <div className="card">
              <div className="card-h"><p className="t16 fw6">{t.rank}</p></div>
              <div className="card-b col g3">
                {reg.top.map((r) => <Hbar key={r.key} name={regionName(r.key, lang, true)} count={r.count} total={tot.clicks} max={reg.max} />)}
                {reg.rest.length > 0 && <Hbar name={t.more(reg.rest.length)} count={reg.restN} total={tot.clicks} max={reg.max} />}
                {!reg.top.length && <p className="muted center t12" style={{ padding: '16px 0' }}>—</p>}
                {data.regionsLocked && <div className="limit"><I n="lock" /><p className="grow t12">{t.regionsLock}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>}
                <div className="hr" />
                <button type="button" className="row between w100 ls-abroad" aria-expanded={abroad} onClick={() => setAbroad(!abroad)} disabled={!data.countries.length}>
                  <span className="row g2"><I n="globe" className="muted" /><span className="fw5">{t.abroad}</span></span>
                  <span className="row g2"><span className="tnum fw5">{fmtPct(reg.abroadN, tot.clicks)}</span>{data.countries.length > 0 && <I n={abroad ? 'chev-u' : 'chev-d'} className="muted" />}</span>
                </button>
                {abroad && <div className="col g2" style={{ paddingLeft: 24 }}>{data.countries.map((c) => <div key={c.key} className="row between t12"><span>{countryName(c.key, lang)}</span><span className="tnum muted">{fmtNum(c.count)}</span></div>)}</div>}
              </div>
            </div>
          </div>

          <div className="grid c3 g4">
            <div className="card">
              <div className="card-h" style={{ paddingBottom: 0, borderBottom: 0 }}><p className="t16 fw6">{t.devices}</p></div>
              <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
                {t.devTabs.map((l, i) => <button key={l} type="button" role="tab" className={'tab' + (devTab === i ? ' is-on' : '')} aria-selected={devTab === i} onClick={() => setDevTab(i)}>{l}</button>)}
              </div>
              <div className="card-b col g4" role="tabpanel">
                {devMerged.map(([n, c]) => <Hbar key={n} name={n} count={c} total={tot.clicks} max={devMerged[0][1]} />)}
                {!devMerged.length && <p className="muted center t12">—</p>}
              </div>
            </div>
            <div className="card">
              <div className="card-h"><p className="t16 fw6">{t.refs}</p></div>
              <table className="tbl ls-refs"><thead><tr><th>{t.source}</th><th className="num">{t.clicks}</th><th className="num">{t.share}</th></tr></thead>
                <tbody>{refs.map((r) => <tr key={r.name}><td><span className="row g2 minw0"><I n={r.icon} className="muted" /><span className="trunc">{r.name}</span></span></td><td className="num">{fmtNum(r.c)}</td><td className="num fw5">{fmtPct(r.c, tot.clicks)}</td></tr>)}</tbody>
              </table>
            </div>
            <div className="col g4">
              <div className="card">
                <div className="card-h"><p className="t16 fw6">{t.qrVsClick}</p></div>
                <div className="card-b col g3">
                  <div className="row g0" style={{ height: 12, borderRadius: 999, overflow: 'hidden', background: 'var(--muted)' }} role="img" aria-label={`${t.linkClicks} ${fmtPct(tot.clicks - tot.scans, tot.clicks)}, ${t.scans} ${fmtPct(tot.scans, tot.clicks)}`}>
                    <span style={{ width: (tot.clicks ? ((tot.clicks - tot.scans) / tot.clicks) * 100 : 0) + '%', background: 'var(--chart-1)', height: '100%' }} />
                    <span style={{ height: '100%', width: (tot.clicks ? (tot.scans / tot.clicks) * 100 : 0) + '%', background: 'var(--chart-3)', borderLeft: tot.scans && tot.scans < tot.clicks ? '2px solid var(--card)' : undefined }} />
                  </div>
                  <div className="row between t12 wrap g2">
                    <span className="row g2"><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--chart-1)' }} />{t.linkClicks} <span className="fw6 tnum">{fmtPct(tot.clicks - tot.scans, tot.clicks)}</span></span>
                    <span className="row g2"><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--chart-3)' }} />{t.scans} <span className="fw6 tnum">{fmtPct(tot.scans, tot.clicks)}</span></span>
                  </div>
                  <p className="t12 muted">{t.qrNote}</p>
                </div>
              </div>
              <div className="card">
                <div className="card-h"><p className="t16 fw6">{t.peak}</p></div>
                <div className="card-b col g3">
                  <p><span className="t24 fw7 tnum">{String(peakH).padStart(2, '0')}:00–{String((peakH + 1) % 24).padStart(2, '0')}:00</span></p>
                  <p className="t12 muted">{t.peakOf(fmtPct(data.hours[peakH] ?? 0, hoursSum))}</p>
                  <div className="ls-hours" role="img" aria-label={t.peak}>{data.hours.map((v, h) => <span key={h} className={h === peakH && v ? 'is-peak' : ''} style={{ height: Math.max(4, Math.round((v / hoursMax) * 100)) + '%' }} title={`${String(h).padStart(2, '0')}:00 — ${fmtNum(v)}`} />)}</div>
                  <div className="row between t12 muted tnum"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
                  <p className="t12 muted">{t.peakNote}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal open={dlg === 'delete'} onClose={() => setDlg('')} label={t.delTitle}>
        <form onSubmit={(e) => { e.preventDefault(); void doDelete(); }}>
          <div className="dialog-h"><h2 className="t20 fw6">{t.delTitle}</h2><p className="muted">{t.delText}</p></div>
          <div className="dialog-b"><div className="field"><label className="label" htmlFor="cf">{t.typeSlug} <span className="mono selectable">{link?.slug}</span></label><input id="cf" className="input mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" spellCheck={false} autoCapitalize="off" autoFocus /></div></div>
          <div className="dialog-f"><button type="button" className="btn btn-outline" onClick={() => setDlg('')}>{t.cancel}</button><button type="submit" className="btn btn-destructive" disabled={busy || !link || confirm.trim() !== link.slug}>{busy && <I n="loader" className="spin" />}{t.delConfirm}</button></div>
        </form>
      </Modal>
      <Modal open={dlg === 'disable'} onClose={() => setDlg('')} label={t.disTitle}>
        <div className="dialog-h"><h2 className="t20 fw6">{t.disTitle}</h2><p className="muted">{t.disText}</p></div>
        <div className="dialog-f"><button type="button" className="btn btn-outline" onClick={() => setDlg('')}>{t.cancel}</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => { void setDisabled(true); }}>{busy && <I n="loader" className="spin" />}{t.disable}</button></div>
      </Modal>
      <PaywallDialog open={dlg === 'payCsv'} onClose={() => setDlg('')} plan={minPlan((l) => l.csvExport)} text={t.csvPaywall} />
    </main>
  );
}

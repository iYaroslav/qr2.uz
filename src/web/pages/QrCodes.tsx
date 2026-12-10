// QR-коды — порт prototype/QrCodes.dc.html (список + редактор). QR привязан к короткой ссылке:
// список — GET /api/links?qr=1, сохранение — PUT /api/links/:id/qr, рендер и скачивание — на клиенте (lib/qr).
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type Link as LinkT, type LinksPage, type QrConfig } from '../lib/api';
import { useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtNum } from '../lib/format';
import { contrast, download, isInverted, qrOpts, qrPng, qrSvg, qrText, type EyeStyle, type QrOpts, type QrStyle } from '../lib/qr';
import { loadQrTemplate, saveQrTemplate, shortLabel, type LinkX } from '../lib/links-util';
import { I } from '../components/ui';
import { QrCode } from '../components/QrCode';
import { minPlan, PLAN_LABEL } from '../components/LinksKit';
import { PLANS } from '../../shared/plans';
import '../styles/pages-links.css';

const T = {
  ru: {
    title: 'QR-коды', sub: (a: string, b: string, p: string) => `${a} из ${b} в этом месяце · тариф «${p}»`, create: 'Создать QR-код', limTitle: (a: string, b: string) => `Лимит QR-кодов на этот месяц исчерпан: ${a} из ${b}`, limText: (p: string, n: string) => `Существующие коды продолжают работать. Чтобы создать новые, перейдите на «${p}» — до ${n} QR-кодов в месяц.`, upgrade: 'Повысить тариф',
    emptyTitle: 'QR-кодов пока нет', emptyText: 'Сделайте QR для меню, визиток или упаковки. Адрес можно поменять позже — печатать заново не придётся.', scansL: 'сканов', download: 'Скачать', more: 'Показать ещё',
    errTitle: 'Не удалось загрузить QR-коды', errText: 'Проверьте соединение и попробуйте ещё раз.', retry: 'Повторить',
    edTitle: (n: string) => `QR-код: ${n}`, edNew: 'Новый QR-код', saveTpl: 'Сохранить как шаблон', save: 'Сохранить',
    tContent: 'Содержимое', tColors: 'Цвета', tPattern: 'Узор', tLogo: 'Логотип', tFrame: 'Рамка', tDownload: 'Скачать',
    link: 'Ссылка', linkHelp: 'QR ведёт на короткую ссылку — назначение можно менять без перепечатки.', hasQr: 'У этой ссылки уже есть QR-код — сохранение заменит его стиль.', qrName: 'Название QR-кода', qrNamePh: 'Например, «Листовка — Чиланзар»',
    noLinks: 'Сначала создайте короткую ссылку — QR-код будет вести на неё.', newLink: 'Создать ссылку', pickLink: 'Выберите ссылку',
    fg: 'Цвет узора', bg: 'Цвет фона', fgHex: 'HEX цвета узора', bgHex: 'HEX цвета фона', contrastLabel: 'Контраст узора и фона', noGrad: 'Градиенты не поддерживаем: они ухудшают сканирование.',
    modules: 'Модули', eyesL: 'Угловые маркеры', mSquare: 'Квадраты', mBrand: 'Скруглённые (фирменный)', mDots: 'Точки', eSquare: 'Квадрат', eRounded: 'Скруглённый', eCircle: 'Круг',
    logoOn: 'Логотип в центре', logoSub: 'Используем коррекцию ошибок H, чтобы код читался', logoNote: 'Сейчас в центре — знак qr2. Загрузка своего логотипа появится позже.', logoLock: (p: string) => `Логотип в QR и SVG — на тарифе «${p}».`, plans: 'Тарифы',
    frameL: 'Рамка', fNone: 'Без рамки', fNoneSub: 'Только код', fScan: '«Сканируй»', fScanSub: 'Подпись снизу', fCustom: 'Своя подпись', fCustomSub: 'До 24 символов', caption: 'Подпись', capHelp: 'Короткий призыв: «Меню», «Скидка 10%», «Оплата»', scanCap: 'Сканируй', menuCap: 'Меню',
    format: 'Формат', size: 'Размер', svgLock: (p: string) => `SVG — на тарифе «${p}»`, printNote: 'Для печати берите SVG и размер не меньше 2 × 2 см. Проверьте код телефоном до отправки в типографию.', ecNote: (l: string) => `Коррекция ошибок: ${l}`,
    okT: 'Сканируется уверенно', okX: 'Контраст достаточный, маркеры читаются.', warnT: 'Может плохо сканироваться', warnX: 'Слишком низкий контраст: сделайте узор темнее или фон светлее.', invT: 'Светлый узор на тёмном фоне', invX: 'Часть старых сканеров не распознаёт инвертированные коды.',
    saved: 'QR-код сохранён', tplSaved: 'Стиль сохранён как шаблон', tplHint: 'Новые QR-коды будут создаваться в этом стиле', downloaded: (f: string) => `Файл ${f} готов`, editAria: 'Редактировать QR ', dlAria: 'Скачать PNG ', unsaved: 'Есть несохранённые изменения', loading: 'Загрузка',
  },
  uz: {
    title: 'QR-kodlar', sub: (a: string, b: string, p: string) => `Bu oy ${b} tadan ${a} tasi · «${p}» tarifi`, create: 'QR-kod yaratish', limTitle: (a: string, b: string) => `Bu oy uchun QR-kodlar limiti tugadi: ${a} / ${b}`, limText: (p: string, n: string) => `Mavjud kodlar ishlashda davom etadi. Yangilarini yaratish uchun «${p}»ga o‘ting — oyiga ${n} tagacha QR-kod.`, upgrade: 'Tarifni oshirish',
    emptyTitle: 'Hozircha QR-kodlar yo‘q', emptyText: 'Menyu, vizitka yoki qadoq uchun QR yarating. Manzilni keyin o‘zgartirish mumkin — qayta chop etish shart emas.', scansL: 'skanerlash', download: 'Yuklab olish', more: 'Yana ko‘rsatish',
    errTitle: 'QR-kodlarni yuklab bo‘lmadi', errText: 'Ulanishni tekshiring va qayta urinib ko‘ring.', retry: 'Qayta urinish',
    edTitle: (n: string) => `QR-kod: ${n}`, edNew: 'Yangi QR-kod', saveTpl: 'Shablon sifatida saqlash', save: 'Saqlash',
    tContent: 'Tarkib', tColors: 'Ranglar', tPattern: 'Naqsh', tLogo: 'Logotip', tFrame: 'Ramka', tDownload: 'Yuklab olish',
    link: 'Havola', linkHelp: 'QR qisqa havolaga olib boradi — manzilni qayta chop etmasdan o‘zgartirish mumkin.', hasQr: 'Bu havolada QR-kod bor — saqlash uning uslubini almashtiradi.', qrName: 'QR-kod nomi', qrNamePh: 'Masalan, «Varaqa — Chilonzor»',
    noLinks: 'Avval qisqa havola yarating — QR-kod unga olib boradi.', newLink: 'Havola yaratish', pickLink: 'Havolani tanlang',
    fg: 'Naqsh rangi', bg: 'Fon rangi', fgHex: 'Naqsh rangi HEX', bgHex: 'Fon rangi HEX', contrastLabel: 'Naqsh va fon kontrasti', noGrad: 'Gradientlarni qo‘llamaymiz: ular skanerlashni yomonlashtiradi.',
    modules: 'Modullar', eyesL: 'Burchak belgilari', mSquare: 'Kvadratlar', mBrand: 'Yumaloqlangan (brend)', mDots: 'Nuqtalar', eSquare: 'Kvadrat', eRounded: 'Yumaloqlangan', eCircle: 'Doira',
    logoOn: 'Markazda logotip', logoSub: 'Kod o‘qilishi uchun H xatolarni tuzatishdan foydalanamiz', logoNote: 'Hozir markazda — qr2 belgisi. O‘z logotipingizni yuklash keyinroq qo‘shiladi.', logoLock: (p: string) => `QR’dagi logotip va SVG — «${p}» tarifida.`, plans: 'Tariflar',
    frameL: 'Ramka', fNone: 'Ramkasiz', fNoneSub: 'Faqat kod', fScan: '«Skanerlang»', fScanSub: 'Pastda yozuv', fCustom: 'O‘z yozuvingiz', fCustomSub: '24 belgigacha', caption: 'Yozuv', capHelp: 'Qisqa chaqiriq: «Menyu», «10% chegirma», «To‘lov»', scanCap: 'Skanerlang', menuCap: 'Menyu',
    format: 'Format', size: 'O‘lcham', svgLock: (p: string) => `SVG — «${p}» tarifida`, printNote: 'Chop etish uchun SVG va kamida 2 × 2 sm o‘lchamni oling. Bosmaxonaga yuborishdan oldin kodni telefonda tekshiring.', ecNote: (l: string) => `Xatolarni tuzatish: ${l}`,
    okT: 'Ishonchli skanerlanadi', okX: 'Kontrast yetarli, belgilar o‘qiladi.', warnT: 'Yomon skanerlanishi mumkin', warnX: 'Kontrast juda past: naqshni to‘qroq yoki fonni ochroq qiling.', invT: 'Qorong‘i fonda och naqsh', invX: 'Ba’zi eski skanerlar teskari kodlarni tanimaydi.',
    saved: 'QR-kod saqlandi', tplSaved: 'Uslub shablon sifatida saqlandi', tplHint: 'Yangi QR-kodlar shu uslubda yaratiladi', downloaded: (f: string) => `${f} fayli tayyor`, editAria: 'QR’ni tahrirlash ', dlAria: 'PNG yuklab olish ', unsaved: 'Saqlanmagan o‘zgarishlar bor', loading: 'Yuklanmoqda',
  },
};

const FG = ['#0a0a0b', '#1d48a8', '#14532d', '#7c2d12', '#3f3f46', '#9db4e6'];
const BG = ['#ffffff', '#fafaf7', '#eaf0fb', '#fef3c7', '#0a0a0b'];
const SIZES = [512, 1024, 2048];
const PAGE = 48;

const qrName = (l: LinkT) => l.qr?.name || l.title || l.slug;

async function savePng(l: LinkT, o: QrOpts, px: number, name: string) {
  download(await qrPng(qrText(l.shortUrl), o, px), name);
}

export default function QrCodes(_props: Record<string, unknown>) {
  const [sp, setSp] = useSearchParams();
  const editId = sp.get('edit');
  const isNew = sp.get('new') === '1';
  if (editId || isNew) return <Editor key={editId || 'new'} editId={editId} preset={sp.get('link')} onExit={() => setSp({}, { replace: false })} onSaved={(id) => setSp({ edit: id }, { replace: true })} />;
  return <List onOpen={(id) => setSp(id ? { edit: id } : { new: '1' })} />;
}

function List({ onOpen }: { onOpen(id: string | null): void }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const ru = lang === 'ru';
  const me = useMe();
  const [size, setSize] = useState(PAGE);
  const { data, error, loading, reload } = useApi<LinksPage>(`/links?qr=1&pageSize=${Math.min(100, size)}`);
  const atLimit = me.usage.qrMonth >= me.limits.qrPerMonth;
  const up = minPlan((l) => l.qrPerMonth > me.limits.qrPerMonth);
  const upLimit = fmtNum(PLANS[up].limits.qrPerMonth);
  const items = (data?.items ?? []) as LinkX[];

  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">{t.title}</h1><p className="muted">{t.sub(fmtNum(me.usage.qrMonth), fmtNum(me.limits.qrPerMonth), PLAN_LABEL[me.user.plan][ru ? 0 : 1])}</p></div>
        <button type="button" className="btn btn-primary" onClick={() => onOpen(null)} disabled={atLimit}><I n="plus" />{t.create}</button>
      </div>
      {atLimit && (
        <div className="limit m-col"><I n="lock" /><div className="col g1 grow"><p className="fw6">{t.limTitle(fmtNum(me.usage.qrMonth), fmtNum(me.limits.qrPerMonth))}</p><p className="t12">{t.limText(PLAN_LABEL[up][ru ? 0 : 1], upLimit)}</p></div><Link to="/app/billing" className="btn btn-primary btn-sm">{t.upgrade}</Link></div>
      )}
      {error && !loading ? (
        <div className="card empty" role="alert"><span className="ico err"><I n="alert" s={20} /></span><p className="t16 fw6">{t.errTitle}</p><p className="muted">{t.errText}</p><button type="button" className="btn btn-outline" onClick={() => reload()}><I n="refresh" />{t.retry}</button></div>
      ) : !data ? (
        <div className="grid c4 m-c2 g4" aria-busy="true" aria-label={t.loading}>{[1, 2, 3, 4, 5, 6, 7, 8].map((x) => <div key={x} className="card p4 col g3"><div className="sk" style={{ aspectRatio: '1 / 1' }} /><div className="sk sk-line" style={{ width: '60%' }} /><div className="sk sk-line" style={{ width: '40%' }} /></div>)}</div>
      ) : !items.length ? (
        <div className="card empty"><span className="ico"><I n="qr" s={20} /></span><p className="t16 fw6">{t.emptyTitle}</p><p className="muted" style={{ maxWidth: 420 }}>{t.emptyText}</p><button type="button" className="btn btn-primary" onClick={() => onOpen(null)} disabled={atLimit}><I n="plus" />{t.create}</button></div>
      ) : (
        <>
          <div className="grid c4 m-c2 g4">
            {items.map((l) => {
              const o = qrOpts(l.qr);
              return (
                <div key={l.id} className="card col g0">
                  <button type="button" className="qrthumb qc-thumb" style={{ background: o.bg }} onClick={() => onOpen(l.id)} aria-label={t.editAria + qrName(l)}>
                    <QrCode text={qrText(l.shortUrl)} size={120} o={{ ...o, frame: false }} />
                  </button>
                  <div className="col g1 p4">
                    <p className="fw6 trunc">{qrName(l)}</p>
                    <Link to={`/app/links/${l.id}`} className="mono t12 acc trunc">{shortLabel(l)}</Link>
                    <div className="row between mt2">
                      <span className="t12 muted nowrap"><I n="scan" s={12} /> <span className="tnum fw5" style={{ color: 'var(--foreground)' }}>{fmtNum(l.scans ?? 0)}</span> {t.scansL}</span>
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={t.dlAria + qrName(l)} onClick={() => { savePng(l, o, 1024, `qr-${l.slug}.png`).then(() => toast(t.downloaded(`qr-${l.slug}.png`)), (e) => { console.error('qr png', e); toast(errText(e, lang), { kind: 'err' }); }); }}><I n="download" /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {data.total > items.length && size < 100 && <button type="button" className="btn btn-outline" style={{ alignSelf: 'center' }} onClick={() => setSize(100)} disabled={loading}>{loading && <I n="loader" className="spin" />}{t.more}</button>}
        </>
      )}
    </main>
  );
}

type Tab = 0 | 1 | 2 | 3 | 4 | 5;

function Editor({ editId, preset, onExit, onSaved }: { editId: string | null; preset: string | null; onExit(): void; onSaved(id: string): void }) {
  const t = useT(T);
  const { lang, device } = usePrefs();
  const ru = lang === 'ru';
  const me = useMe();
  const { refresh } = useAuth();
  const L = me.limits;
  const canLogo = L.qrLogoAndSvg;
  const lockPlan = PLAN_LABEL[minPlan((l) => l.qrLogoAndSvg)][ru ? 0 : 1];

  const [links, setLinks] = useState<LinkT[] | null>(null);
  const [loadErr, setLoadErr] = useState<unknown>(null);
  const [linkId, setLinkId] = useState<string>(editId || preset || '');
  const [cfg, setCfg] = useState<QrConfig>(() => loadQrTemplate());
  const [fgTxt, setFgTxt] = useState('');
  const [bgTxt, setBgTxt] = useState('');
  const [tab, setTab] = useState<Tab>(0);
  const [fmt, setFmt] = useState<'PNG' | 'SVG'>('PNG');
  const [px, setPx] = useState(1024);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    const one = editId ? api.get<LinkT>('/links/' + editId) : Promise.resolve(null);
    Promise.all([api.get<LinksPage>('/links?pageSize=100'), one]).then(([pg, l]) => {
      if (!live) return;
      const all = l && !pg.items.some((x) => x.id === l.id) ? [l, ...pg.items] : pg.items;
      setLinks(all);
      const cur = l ?? (preset ? all.find((x) => x.id === preset) : null) ?? all.find((x) => !x.qr) ?? all[0] ?? null;
      if (cur) {
        setLinkId(cur.id);
        if (cur.qr) setCfg({ ...cur.qr });
      }
    }, (e) => { console.error('qr editor load', e); if (live) setLoadErr(e); });
    return () => { live = false; };
  }, [editId, preset]);

  const link = links?.find((l) => l.id === linkId) ?? null;
  const o = qrOpts({ ...cfg, logo: canLogo ? cfg.logo : false, caption: cfg.caption || t.scanCap });
  useEffect(() => { setFgTxt(o.fg.replace('#', '')); setBgTxt(o.bg.replace('#', '')); }, [o.fg, o.bg]);

  const upd = (p: Partial<QrConfig>) => { setCfg((c) => ({ ...c, ...p })); setDirty(true); };
  const ratio = contrast(o.fg, o.bg);
  const inv = isInverted(o.fg, o.bg);
  const read = ratio < 4 ? 'warn' : inv ? 'inv' : 'ok';
  const isNewForLink = !!link && !link.qr;
  const qrLimitHit = isNewForLink && me.usage.qrMonth >= L.qrPerMonth;

  const save = async () => {
    if (!link) return;
    setBusy(true); setErr('');
    try {
      const config: QrConfig = { style: o.style, eyes: o.eyes, fg: o.fg, bg: o.bg, logo: canLogo && !!cfg.logo, frame: !!cfg.frame, caption: cfg.frame ? (cfg.caption || '') : '', name: (cfg.name || '').trim().slice(0, 80) };
      const l = await api.put<LinkT>(`/links/${link.id}/qr`, { config });
      setLinks((ls) => ls?.map((x) => (x.id === l.id ? l : x)) ?? ls);
      setDirty(false);
      toast(t.saved);
      if (isNewForLink) refresh().catch((e) => console.error('me refresh', e));
      onSaved(l.id);
    } catch (e) {
      console.error('qr save', e);
      setErr(errText(e, lang));
    } finally {
      setBusy(false);
    }
  };
  const saveTpl = () => {
    try { saveQrTemplate({ ...cfg, logo: canLogo && !!cfg.logo }); toast(t.tplSaved, { sub: t.tplHint }); } catch (e) { console.error('tpl save', e); toast(errText(e, lang), { kind: 'err' }); }
  };
  const doDownload = async () => {
    if (!link) return;
    const name = `qr-${link.slug}.${fmt.toLowerCase()}`;
    try {
      if (fmt === 'SVG') download(new Blob([qrSvg(qrText(link.shortUrl), o, px)], { type: 'image/svg+xml' }), name);
      else await savePng(link, o, px, name);
      toast(t.downloaded(name));
    } catch (e) {
      console.error('qr download', e);
      toast(errText(e, lang), { kind: 'err' });
    }
  };

  const hexIn = (v: string, key: 'fg' | 'bg') => {
    const h = v.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
    (key === 'fg' ? setFgTxt : setBgTxt)(h);
    if (h.length === 6) upd({ [key]: '#' + h.toLowerCase() });
  };

  const frameKind = !cfg.frame ? 'none' : cfg.caption ? 'custom' : 'scan';
  const TABS: [string, string][] = [['link', t.tContent], ['droplet', t.tColors], ['grid', t.tPattern], ['image', t.tLogo], ['frame', t.tFrame], ['download', t.tDownload]];
  const qrSize = device === 'mobile' ? 200 : 260;

  if (loadErr) {
    return (
      <main className="content">
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }} onClick={onExit}><I n="arrow-l" />{t.title}</button>
        <div className="card empty" role="alert"><span className="ico err"><I n="alert" s={20} /></span><p className="t16 fw6">{t.errTitle}</p><p className="muted">{loadErr instanceof ApiErr && loadErr.status === 404 ? errText(loadErr, lang) : t.errText}</p></div>
      </main>
    );
  }

  return (
    <main className="content">
      <div className="col g2">
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }} onClick={onExit}><I n="arrow-l" />{t.title}</button>
        <div className="page-h">
          <div className="row g2 wrap minw0"><h1 className="t24 fw7" style={{ wordBreak: 'break-word' }}>{link && link.qr ? t.edTitle(qrName(link)) : t.edNew}</h1>{dirty && <span className="badge b-warn"><span className="dot" />{t.unsaved}</span>}</div>
          <div className="row g2">
            <button type="button" className="btn btn-outline" onClick={saveTpl} aria-label={t.saveTpl}><I n="droplet" /><span className="dk">{t.saveTpl}</span></button>
            <button type="button" className="btn btn-primary" onClick={() => { void save(); }} disabled={!link || busy || qrLimitHit}>{busy ? <I n="loader" className="spin" /> : <I n="check" />}{t.save}</button>
          </div>
        </div>
      </div>
      {err && <div className="alert a-err" role="alert"><I n="alert" /><p className="grow">{err}</p>{/limit|тариф|tarif/i.test(err) && <Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link>}</div>}
      {qrLimitHit && <div className="limit m-col"><I n="lock" /><p className="grow">{t.limTitle(fmtNum(me.usage.qrMonth), fmtNum(L.qrPerMonth))}</p><Link to="/app/billing" className="btn btn-primary btn-sm">{t.upgrade}</Link></div>}

      {!links ? (
        <div className="grid c2 g6" aria-busy="true" aria-label={t.loading}><div className="card p6"><div className="sk" style={{ aspectRatio: '1 / 1' }} /></div><div className="card p6 col g4"><div className="sk sk-line l" style={{ width: '60%' }} /><div className="sk" style={{ height: 40 }} /><div className="sk" style={{ height: 40 }} /></div></div>
      ) : !links.length ? (
        <div className="card empty"><span className="ico"><I n="link" s={20} /></span><p className="muted" style={{ maxWidth: 420 }}>{t.noLinks}</p><Link to="/app/links/new" className="btn btn-primary"><I n="plus" />{t.newLink}</Link></div>
      ) : (
        <div className="grid c2 g6" style={{ alignItems: 'start' }}>
          <div className="card col g4 p6 qc-side">
            <div className="qc-prev">
              {link ? <QrCode text={qrText(link.shortUrl)} size={qrSize} o={o} aria={'QR: ' + shortLabel(link)} /> : <div className="sk" style={{ width: qrSize, height: qrSize }} />}
            </div>
            <div className={'alert w100 ' + (read === 'ok' ? 'a-ok' : 'a-warn')} role="status"><I n={read === 'ok' ? 'ok' : 'warn'} /><div className="col g0 grow"><p className="fw6">{read === 'ok' ? t.okT : read === 'warn' ? t.warnT : t.invT}</p><p className="t12 muted">{read === 'ok' ? t.okX : read === 'warn' ? t.warnX : t.invX}</p></div></div>
            {link && <p className="mono t12 muted selectable">{shortLabel(link)}</p>}
          </div>

          <div className="card">
            <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
              {TABS.map(([icon, label], i) => <button key={label} type="button" role="tab" className={'tab' + (tab === i ? ' is-on' : '')} aria-selected={tab === i} onClick={() => setTab(i as Tab)}><I n={icon} />{label}</button>)}
            </div>
            <div className="card-b col g5" role="tabpanel">
              {tab === 0 && (
                <>
                  <div className="field"><label className="label" htmlFor="ln">{t.link}</label>
                    <select id="ln" className="input select mono" style={{ fontSize: 13 }} value={linkId} disabled={!!editId} onChange={(e) => { const l = links.find((x) => x.id === e.target.value); setLinkId(e.target.value); if (l?.qr) setCfg({ ...l.qr }); setDirty(true); }}>
                      {!link && <option value="">{t.pickLink}</option>}
                      {links.map((l) => <option key={l.id} value={l.id}>{shortLabel(l)}{l.title ? ' — ' + l.title : ''}{l.qr && !editId ? ' · QR' : ''}</option>)}
                    </select>
                    <p className="help">{!editId && link?.qr ? t.hasQr : t.linkHelp}</p>
                  </div>
                  <div className="field"><label className="label" htmlFor="qn">{t.qrName}</label><input id="qn" className="input" value={cfg.name ?? ''} maxLength={80} placeholder={t.qrNamePh} onChange={(e) => upd({ name: e.target.value })} /></div>
                </>
              )}

              {tab === 1 && (
                <>
                  <div className="field"><span className="label">{t.fg}</span>
                    <div className="row g1 wrap">
                      {FG.map((c) => <button key={c} type="button" className="swatch-hit" onClick={() => upd({ fg: c })} aria-label={c} aria-pressed={o.fg === c}><span className={'swatch' + (o.fg === c ? ' is-on' : '')} style={{ background: c }} /></button>)}
                      <div className="ig" style={{ width: 132 }}><span className="add">#</span><input className="mono" value={fgTxt} onChange={(e) => hexIn(e.target.value, 'fg')} aria-label={t.fgHex} maxLength={6} spellCheck={false} autoCapitalize="off" /></div>
                    </div>
                  </div>
                  <div className="field"><span className="label">{t.bg}</span>
                    <div className="row g1 wrap">
                      {BG.map((c) => <button key={c} type="button" className="swatch-hit" onClick={() => upd({ bg: c })} aria-label={c} aria-pressed={o.bg === c}><span className={'swatch' + (o.bg === c ? ' is-on' : '')} style={{ background: c }} /></button>)}
                      <div className="ig" style={{ width: 132 }}><span className="add">#</span><input className="mono" value={bgTxt} onChange={(e) => hexIn(e.target.value, 'bg')} aria-label={t.bgHex} maxLength={6} spellCheck={false} autoCapitalize="off" /></div>
                    </div>
                  </div>
                  <div className="panel row g3"><I n="info" className="muted" /><p className="t12 muted grow" style={{ whiteSpace: 'normal' }}>{t.contrastLabel} <span className="fw6 tnum" style={{ color: 'var(--foreground)' }}>{(Math.round(ratio * 10) / 10).toString().replace('.', ',')}:1</span>. {t.noGrad}</p></div>
                </>
              )}

              {tab === 2 && (
                <>
                  <div className="field"><span className="label">{t.modules}</span>
                    <div className="seg qc-seg" role="group" aria-label={t.modules}>
                      {([['brand', t.mBrand, 'grid'], ['square', t.mSquare, 'square'], ['dots', t.mDots, 'circle']] as [QrStyle, string, string][]).map(([v, l, ic]) => <button key={v} type="button" className={o.style === v ? 'is-on' : ''} aria-pressed={o.style === v} onClick={() => upd({ style: v })}><I n={ic} />{l}</button>)}
                    </div>
                  </div>
                  <div className="field"><span className="label">{t.eyesL}</span>
                    <div className="seg qc-seg" role="group" aria-label={t.eyesL}>
                      {([['rounded', t.eRounded, 'frame'], ['square', t.eSquare, 'square'], ['circle', t.eCircle, 'circle']] as [EyeStyle, string, string][]).map(([v, l, ic]) => <button key={v} type="button" className={o.eyes === v ? 'is-on' : ''} aria-pressed={o.eyes === v} onClick={() => upd({ eyes: v })}><I n={ic} />{l}</button>)}
                    </div>
                  </div>
                </>
              )}

              {tab === 3 && (
                <>
                  {!canLogo && <div className="limit"><I n="lock" /><p className="grow">{t.logoLock(lockPlan)}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>}
                  <div className="row between g4"><div className="col g0"><p className="fw5">{t.logoOn}</p><p className="t12 muted">{t.logoSub}</p></div><button type="button" className={'switch' + (!canLogo ? ' le-sw-off' : '')} role="switch" aria-checked={canLogo && !!cfg.logo} aria-label={t.logoOn} disabled={!canLogo} onClick={() => upd({ logo: !cfg.logo })} /></div>
                  <div className="panel row g3"><I n="info" className="muted" /><p className="t12 muted grow" style={{ whiteSpace: 'normal' }}>{t.logoNote}</p></div>
                </>
              )}

              {tab === 4 && (
                <>
                  <div className="field"><span className="label">{t.frameL}</span>
                    <div className="grid c3 g2 qc-frames">
                      {([['none', t.fNone, t.fNoneSub], ['scan', t.fScan, t.fScanSub], ['custom', t.fCustom, t.fCustomSub]] as const).map(([k, l, s]) => (
                        <button key={k} type="button" className={'radio-card' + (frameKind === k ? ' is-on' : '')} aria-pressed={frameKind === k} onClick={() => upd(k === 'none' ? { frame: false } : k === 'scan' ? { frame: true, caption: '' } : { frame: true, caption: cfg.caption || t.menuCap })}><span className="fw5">{l}</span><span className="t12 muted">{s}</span></button>
                      ))}
                    </div>
                  </div>
                  {frameKind === 'custom' && <div className="field"><label className="label" htmlFor="cap">{t.caption}</label><input id="cap" className="input" value={cfg.caption ?? ''} maxLength={24} onChange={(e) => upd({ caption: e.target.value })} /><p className="help">{t.capHelp}</p></div>}
                </>
              )}

              {tab === 5 && (
                <>
                  <div className="field"><span className="label">{t.format}</span>
                    <div className="seg" role="group" aria-label={t.format}>
                      {(['PNG', 'SVG'] as const).map((f) => <button key={f} type="button" className={fmt === f ? 'is-on' : ''} aria-pressed={fmt === f} disabled={f === 'SVG' && !canLogo} title={f === 'SVG' && !canLogo ? t.svgLock(lockPlan) : undefined} onClick={() => setFmt(f)}>{f === 'SVG' && !canLogo && <I n="lock" s={12} />}{f}</button>)}
                    </div>
                    {!canLogo && <p className="help">{t.svgLock(lockPlan)}</p>}
                  </div>
                  <div className="grid c2 g4">
                    <div className="field"><label className="label" htmlFor="sz">{t.size}</label><select id="sz" className="input select" value={px} onChange={(e) => setPx(Number(e.target.value))}>{SIZES.map((s) => <option key={s} value={s}>{s} × {s} px</option>)}</select></div>
                    <div className="field"><span className="label">&nbsp;</span><p className="help" style={{ minHeight: 40, display: 'flex', alignItems: 'center' }}>{t.ecNote(o.logo ? 'H · 30%' : 'M · 15%')}</p></div>
                  </div>
                  <div className="panel row g3"><I n="printer" className="muted" /><p className="t12 muted" style={{ whiteSpace: 'normal' }}>{t.printNote}</p></div>
                  <div className="row g2 wrap"><button type="button" className="btn btn-primary" onClick={() => { void doDownload(); }} disabled={!link}><I n="download" />{t.download} {fmt}</button><button type="button" className="btn btn-outline" onClick={saveTpl}><I n="droplet" />{t.saveTpl}</button></div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

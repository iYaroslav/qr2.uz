// Список ссылок — порт prototype/Links.dc.html. Данные: GET /api/links (поиск, фильтры, сортировка, страницы),
// POST /api/links/bulk (тег, отключить, удалить), импорт CSV — построчно через POST /api/links.
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type Link as LinkT, type LinksPage } from '../lib/api';
import { useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtDate, fmtNum, fmtPhone } from '../lib/format';
import { slugProblem } from '../../shared/slug';
import { BADGES, csvBuild, csvParse, downloadText, normalizeUrl, plural, shortLabel, tashTs, urlProblem, type LinkX } from '../lib/links-util';
import { CopyBtn, I, Modal } from '../components/ui';
import { PaywallDialog, StatusBadge, useDebounced, minPlan } from '../components/LinksKit';
import '../styles/pages-links.css';

const T = {
  ru: {
    title: 'Ссылки', links: ['ссылка', 'ссылки', 'ссылок'] as [string, string, string], import: 'Импорт CSV', create: 'Создать ссылку', searchPh: 'Поиск по названию, слагу или адресу', status: 'Статус', tag: 'Тег', allTags: 'Все теги', date: 'Дата', anyDate: 'Любая дата', d7: 'За 7 дней', d30: 'За 30 дней',
    sort: 'Сортировка', sNew: 'Сначала новые', sClicks: 'По кликам', sName: 'По названию', allStatuses: 'Все статусы',
    bulk: 'Действия с выбранными', selected: 'Выбрано:', addTag: 'Добавить тег', disable: 'Отключить', enable: 'Включить', export: 'Экспорт', del: 'Удалить', clear: 'Снять выделение', selectAll: 'Выбрать все на странице',
    cName: 'Название', cDest: 'Назначение', cTags: 'Теги', cClicks: 'Клики', cClicksL: 'кликов', cDate: 'Создана', cStatus: 'Статус', actions: 'Действия', edit: 'Редактировать',
    emptyTitle: 'Ссылок пока нет', emptyText: 'Создайте первую короткую ссылку или загрузите список из CSV.',
    noResTitle: 'Ничего не нашлось', noResText: 'Попробуйте изменить запрос или сбросить фильтры.', resetFilters: 'Сбросить фильтры',
    errTitle: 'Не удалось загрузить ссылки', errText: 'Проверьте соединение и попробуйте ещё раз.', retry: 'Повторить', prev: 'Назад', next: 'Дальше',
    pageInfo: (a: number, b: number, n: string) => `${a}–${b} из ${n}`,
    delTitle: 'Удалить ссылки:', delText: 'Короткие ссылки и QR-коды на них перестанут работать, статистика удалится. Действие нельзя отменить.', delConfirm: 'Удалить навсегда', cancel: 'Отмена', andMore: (n: number) => `и ещё ${n}`,
    disTitle: 'Отключить ссылки:', disText: 'Посетители увидят страницу «Ссылка отключена». Включить обратно можно в любой момент.',
    tagTitle: 'Добавить тег', tagText: 'Тег добавится к выбранным ссылкам:', existing: 'Уже есть:', tagEmpty: 'Введите тег', tagLimit: (n: number) => `На вашем тарифе — до ${n} тегов. Выберите из существующих или повысьте тариф.`,
    impTitle: 'Импорт ссылок из CSV', impText: (n: string) => `До ${n} строк за раз. Обязательна колонка url.`, template: 'Скачать шаблон', drop: 'Перетащите файл или выберите на компьютере', dropHint: 'CSV, UTF-8, разделитель — запятая или точка с запятой',
    impOk: (n: number) => `${n} ${plural(n, ['строка готова', 'строки готовы', 'строк готовы'])}`, impErr: (n: number) => `${n} ${plural(n, ['строка с ошибкой', 'строки с ошибками', 'строк с ошибками'])}`, cSlug: 'Слаг', cResult: 'Проверка', skipErr: 'Пропустить строки с ошибками',
    impBtn: (n: number) => `Импортировать ${n} ${plural(n, ['ссылку', 'ссылки', 'ссылок'])}`, impBusy: (a: number, b: number) => `Импортируем… ${a} из ${b}`, impChecking: 'Проверяем слаги…',
    impNoUrl: 'В файле нет колонки url. Скачайте шаблон и проверьте первую строку.', impEmpty: 'В файле нет строк с данными.', impTooMany: (n: string) => `В файле больше ${n} строк — импортируем только первые ${n}.`, impRead: 'Не удалось прочитать файл. Сохраните его как CSV в UTF-8.',
    impLeft: (n: number) => `В этом месяце можно создать ещё ${n} ${plural(n, ['ссылку', 'ссылки', 'ссылок'])} — лишние строки пропустим.`,
    impPaywall: 'Загружайте до 500 ссылок за раз из таблицы: url, название, слаг, теги и срок жизни.',
    rOk: 'Готово', rUrl: 'Неверный URL', rTaken: 'Слаг занят', rReserved: 'Слаг зарезервирован', rSlug: 'Неверный слаг', rDup: 'Слаг повторяется', rDate: 'Неверная дата', rPlan: 'Срок — на платном тарифе',
    copied: 'Ссылка скопирована', exported: 'Экспорт готов: links-export.csv', deletedMsg: 'Ссылки удалены', disabledMsg: 'Ссылки отключены', enabledMsg: 'Ссылки включены', taggedMsg: 'Тег добавлен',
    importedMsg: (n: number) => `Импортировано ${n} ${plural(n, ['ссылка', 'ссылки', 'ссылок'])}`, importedErr: (n: number) => `${n} ${plural(n, ['строка не загрузилась', 'строки не загрузились', 'строк не загрузились'])}`,
    exportPaywall: 'Выгружайте ссылки и статистику в CSV для отчётов и Excel.', copyAria: 'Копировать ', selAria: 'Выбрать ', loading: 'Загрузка',
  },
  uz: {
    title: 'Havolalar', links: ['ta havola', 'ta havola', 'ta havola'] as [string, string, string], import: 'CSV import', create: 'Havola yaratish', searchPh: 'Nomi, slag yoki manzil bo‘yicha qidirish', status: 'Holat', tag: 'Teg', allTags: 'Barcha teglar', date: 'Sana', anyDate: 'Istalgan sana', d7: '7 kun ichida', d30: '30 kun ichida',
    sort: 'Saralash', sNew: 'Avval yangilari', sClicks: 'Bosishlar bo‘yicha', sName: 'Nomi bo‘yicha', allStatuses: 'Barcha holatlar',
    bulk: 'Tanlanganlar bilan amallar', selected: 'Tanlandi:', addTag: 'Teg qo‘shish', disable: 'O‘chirib qo‘yish', enable: 'Yoqish', export: 'Eksport', del: 'O‘chirish', clear: 'Tanlovni bekor qilish', selectAll: 'Sahifadagilarning hammasini tanlash',
    cName: 'Nomi', cDest: 'Manzil', cTags: 'Teglar', cClicks: 'Bosishlar', cClicksL: 'bosish', cDate: 'Yaratilgan', cStatus: 'Holat', actions: 'Amallar', edit: 'Tahrirlash',
    emptyTitle: 'Hozircha havolalar yo‘q', emptyText: 'Birinchi qisqa havolani yarating yoki ro‘yxatni CSV’dan yuklang.',
    noResTitle: 'Hech narsa topilmadi', noResText: 'So‘rovni o‘zgartirib ko‘ring yoki filtrlarni tozalang.', resetFilters: 'Filtrlarni tozalash',
    errTitle: 'Havolalarni yuklab bo‘lmadi', errText: 'Ulanishni tekshiring va qayta urinib ko‘ring.', retry: 'Qayta urinish', prev: 'Orqaga', next: 'Keyingi',
    pageInfo: (a: number, b: number, n: string) => `${n} tadan ${a}–${b}`,
    delTitle: 'Havolalarni o‘chirish:', delText: 'Qisqa havolalar va ulardagi QR-kodlar ishlamay qoladi, statistika o‘chiriladi. Bu amalni bekor qilib bo‘lmaydi.', delConfirm: 'Butunlay o‘chirish', cancel: 'Bekor qilish', andMore: (n: number) => `yana ${n} ta`,
    disTitle: 'Havolalarni o‘chirib qo‘yish:', disText: 'Tashrif buyuruvchilar «Havola o‘chirilgan» sahifasini ko‘radi. Istalgan vaqtda qayta yoqish mumkin.',
    tagTitle: 'Teg qo‘shish', tagText: 'Teg tanlangan havolalarga qo‘shiladi:', existing: 'Mavjud:', tagEmpty: 'Tegni kiriting', tagLimit: (n: number) => `Tarifingizda ${n} tagacha teg. Mavjudlaridan tanlang yoki tarifni oshiring.`,
    impTitle: 'CSV’dan havolalarni import qilish', impText: (n: string) => `Bir martada ${n} tagacha qator. url ustuni majburiy.`, template: 'Shablonni yuklab olish', drop: 'Faylni tortib keling yoki kompyuterdan tanlang', dropHint: 'CSV, UTF-8, ajratgich — vergul yoki nuqtali vergul',
    impOk: (n: number) => `${n} qator tayyor`, impErr: (n: number) => `${n} qatorda xato`, cSlug: 'Slag', cResult: 'Tekshiruv', skipErr: 'Xatoli qatorlarni o‘tkazib yuborish',
    impBtn: (n: number) => `${n} ta havolani import qilish`, impBusy: (a: number, b: number) => `Import qilinmoqda… ${b} tadan ${a}`, impChecking: 'Slaglar tekshirilmoqda…',
    impNoUrl: 'Faylda url ustuni yo‘q. Shablonni yuklab, birinchi qatorni tekshiring.', impEmpty: 'Faylda ma’lumotli qatorlar yo‘q.', impTooMany: (n: string) => `Faylda ${n} tadan ortiq qator — faqat birinchi ${n} tasi import qilinadi.`, impRead: 'Faylni o‘qib bo‘lmadi. Uni UTF-8 CSV sifatida saqlang.',
    impLeft: (n: number) => `Bu oy yana ${n} ta havola yaratish mumkin — ortiqcha qatorlar o‘tkazib yuboriladi.`,
    impPaywall: 'Jadvaldan bir martada 500 tagacha havola yuklang: url, nom, slag, teglar va muddat.',
    rOk: 'Tayyor', rUrl: 'URL noto‘g‘ri', rTaken: 'Slag band', rReserved: 'Slag zaxiralangan', rSlug: 'Slag noto‘g‘ri', rDup: 'Slag takrorlanadi', rDate: 'Sana noto‘g‘ri', rPlan: 'Muddat — pullik tarifda',
    copied: 'Havoladan nusxa olindi', exported: 'Eksport tayyor: links-export.csv', deletedMsg: 'Havolalar o‘chirildi', disabledMsg: 'Havolalar o‘chirib qo‘yildi', enabledMsg: 'Havolalar yoqildi', taggedMsg: 'Teg qo‘shildi',
    importedMsg: (n: number) => `${n} ta havola import qilindi`, importedErr: (n: number) => `${n} ta qator yuklanmadi`,
    exportPaywall: 'Hisobotlar va Excel uchun havolalar va statistikani CSV’ga yuklang.', copyAria: 'Nusxa olish ', selAria: 'Tanlash ', loading: 'Yuklanmoqda',
  },
};

const PAGE_SIZE = 20;
type Dlg = '' | 'delete' | 'disable' | 'tag' | 'import' | 'payExport';

export default function Links(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const me = useMe();
  const { refresh } = useAuth();
  const [sp, setSp] = useSearchParams();
  const status = sp.get('status') || 'all';
  const tag = sp.get('tag') || '';
  const days = sp.get('days') || '';
  const sort = sp.get('sort') || 'created';
  const page = Math.max(1, Number(sp.get('page') || 1) | 0);
  const [q, setQ] = useState(sp.get('q') || '');
  const dq = useDebounced(q.trim(), 300);

  const set = (patch: Record<string, string>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (v && !(k === 'page' && v === '1')) n.set(k, v); else n.delete(k); }
    if (!('page' in patch)) n.delete('page');
    setSp(n, { replace: true });
  };
  useEffect(() => { if ((sp.get('q') || '') !== dq) set({ q: dq }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), sort });
  if (sp.get('q')) qs.set('q', sp.get('q') as string);
  if (status !== 'all') qs.set('status', status);
  if (tag) qs.set('tag', tag);
  if (days) qs.set('days', days);
  const { data, error, loading, reload } = useApi<LinksPage>('/links?' + qs.toString());

  const [sel, setSel] = useState<Map<string, LinkT>>(new Map());
  const [dlg, setDlg] = useState<Dlg>('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setSel(new Map()); }, [status, tag, days, sp.get('q')]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = !!(sp.get('q') || status !== 'all' || tag || days);
  const rows = (data?.items ?? []) as LinkX[];
  const allSel = rows.length > 0 && rows.every((l) => sel.has(l.id));
  const toggle = (l: LinkT) => setSel((m) => { const n = new Map(m); if (n.has(l.id)) n.delete(l.id); else n.set(l.id, l); return n; });
  const toggleAll = () => setSel((m) => { const n = new Map(m); if (allSel) rows.forEach((l) => n.delete(l.id)); else rows.forEach((l) => n.set(l.id, l)); return n; });
  const selList = [...sel.values()];
  const allDisabled = selList.length > 0 && selList.every((l) => l.disabled);

  const bulk = async (action: 'delete' | 'disable' | 'enable' | 'tag', extra: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      await api.post('/links/bulk', { ids: [...sel.keys()], action, ...extra });
      toast(action === 'delete' ? t.deletedMsg : action === 'disable' ? t.disabledMsg : action === 'enable' ? t.enabledMsg : t.taggedMsg);
      setSel(new Map());
      setDlg('');
      reload();
      if (action === 'delete') refresh().catch((e) => console.error('me refresh', e));
      return null;
    } catch (e) {
      console.error('bulk', action, e);
      return errText(e, lang);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!me.limits.csvExport) { setDlg('payExport'); return; }
    const head = ['short_url', 'url', 'title', 'slug', 'tags', 'clicks', 'created', 'status'];
    downloadText('links-export.csv', csvBuild([head, ...selList.map((l) => [l.shortUrl, l.url, l.title, l.slug, l.tags.join(';'), l.clicks, fmtDate(l.createdAt), l.status])]));
    toast(t.exported);
  };

  const who = me.user.company || me.user.name || fmtPhone(me.user.phone);
  const totalAll = me.usage.linksTotal;
  const statusOpts: [string, string][] = [['all', t.allStatuses], ['active', BADGES.active[lang]], ['expired', BADGES.expired[lang]], ['disabled', BADGES.disabled[lang]], ['blocked', BADGES.blocked[lang]], ['protected', BADGES.password[lang]]];
  const tagsAll = data?.tags ?? [];

  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">{t.title}</h1><p className="muted">{fmtNum(totalAll)} {plural(totalAll, t.links)}{who ? ' · ' + who : ''}</p></div>
        <div className="row g2">
          <button type="button" className="btn btn-outline" onClick={() => setDlg('import')} aria-label={t.import}><I n="upload" /><span className="dk">{t.import}</span></button>
          <Link to="/app/links/new" className="btn btn-primary"><I n="plus" />{t.create}</Link>
        </div>
      </div>

      <div className="card">
        <div className="row g2 wrap lk-filters">
          <div className="ig grow lk-search"><span className="add" style={{ background: 'transparent', border: 0, paddingRight: 0 }}><I n="search" /></span><input type="search" placeholder={t.searchPh} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.searchPh} /></div>
          <select className="input select lk-sel" aria-label={t.status} value={status} onChange={(e) => set({ status: e.target.value === 'all' ? '' : e.target.value })}>
            {statusOpts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="input select lk-sel dk" aria-label={t.tag} value={tag} onChange={(e) => set({ tag: e.target.value })}>
            <option value="">{t.allTags}</option>
            {tag && !tagsAll.includes(tag) && <option value={tag}>{tag}</option>}
            {tagsAll.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select className="input select lk-sel dk" aria-label={t.date} value={days} onChange={(e) => set({ days: e.target.value })}>
            <option value="">{t.anyDate}</option><option value="7">{t.d7}</option><option value="30">{t.d30}</option>
          </select>
          <div className="row g2 mla">
            <span className="t12 muted dk">{t.sort}</span>
            <select className="input select lk-sel" aria-label={t.sort} value={sort} onChange={(e) => set({ sort: e.target.value === 'created' ? '' : e.target.value })}>
              <option value="created">{t.sNew}</option><option value="clicks">{t.sClicks}</option><option value="title">{t.sName}</option>
            </select>
          </div>
        </div>

        {sel.size > 0 && (
          <div className="row g2 wrap lk-bulk" role="region" aria-label={t.bulk}>
            <span className="fw6 tnum">{t.selected} {sel.size}</span>
            <span className="vr" style={{ margin: '4px 4px' }} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDlg('tag')}><I n="tag" />{t.addTag}</button>
            {allDisabled
              ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { void bulk('enable').then((m) => { if (m) toast(m, { kind: 'err' }); }); }}><I n="power" />{t.enable}</button>
              : <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDlg('disable')}><I n="power" />{t.disable}</button>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv}><I n="download" />{t.export}</button>
            <button type="button" className="btn btn-ghost btn-sm err" onClick={() => setDlg('delete')}><I n="trash" />{t.del}</button>
            <button type="button" className="btn btn-ghost btn-sm mla" onClick={() => setSel(new Map())}><I n="x" />{t.clear}</button>
          </div>
        )}

        {error && !loading ? (
          <div className="empty" role="alert"><span className="ico err"><I n="alert" s={20} /></span><p className="t16 fw6">{t.errTitle}</p><p className="muted">{t.errText}</p><button type="button" className="btn btn-outline" onClick={() => reload()}><I n="refresh" />{t.retry}</button></div>
        ) : loading && !data ? (
          <div className="col g0" aria-busy="true" aria-label={t.loading}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((x) => <div key={x} className="row g4" style={{ padding: 16, borderBottom: '1px solid var(--border)' }}><div className="sk" style={{ width: 16, height: 16 }} /><div className="col g2 grow"><div className="sk sk-line" style={{ width: '40%' }} /><div className="sk sk-line" style={{ width: '70%' }} /></div><div className="sk sk-line dk" style={{ width: 80 }} /><div className="sk sk-line dk" style={{ width: 60 }} /></div>)}
          </div>
        ) : !rows.length && !filtered && page === 1 ? (
          <div className="empty"><span className="ico"><I n="link" s={20} /></span><p className="t16 fw6">{t.emptyTitle}</p><p className="muted" style={{ maxWidth: 400 }}>{t.emptyText}</p><Link to="/app/links/new" className="btn btn-primary"><I n="plus" />{t.create}</Link></div>
        ) : !rows.length ? (
          <div className="empty"><span className="ico"><I n="search" s={20} /></span><p className="t16 fw6">{t.noResTitle}</p><p className="muted">{t.noResText}</p><button type="button" className="btn btn-outline" onClick={() => { setQ(''); setSp(new URLSearchParams(sort !== 'created' ? { sort } : {}), { replace: true }); }}>{t.resetFilters}</button></div>
        ) : (
          <>
            <div className={'tbl-wrap dk' + (loading ? ' lk-dim' : '')}>
              <table className="tbl lk-tbl">
                <thead><tr>
                  <th style={{ width: 40 }}><input type="checkbox" className="check" aria-label={t.selectAll} checked={allSel} onChange={toggleAll} /></th>
                  <th>{t.cName}</th><th>{t.cDest}</th><th className="dk-lg">{t.cTags}</th><th className="num">{t.cClicks}</th><th className="dk-lg">{t.cDate}</th><th>{t.cStatus}</th><th style={{ width: 88 }}><span className="hidden">{t.actions}</span></th>
                </tr></thead>
                <tbody>
                  {rows.map((l) => {
                    const on = sel.has(l.id);
                    return (
                      <tr key={l.id} className={on ? 'is-sel' : ''}>
                        <td><input type="checkbox" className="check" checked={on} onChange={() => toggle(l)} aria-label={t.selAria + shortLabel(l)} /></td>
                        <td style={{ maxWidth: 260 }}><div className="col g0 minw0"><Link to={`/app/links/${l.id}`} className="fw5 trunc" style={{ color: 'var(--foreground)' }}>{l.title || l.slug}</Link><span className="mono trunc" style={{ fontSize: 13, color: 'var(--accent)' }}>{shortLabel(l)}</span></div></td>
                        <td style={{ maxWidth: 300 }}><div className="row g2 minw0"><span className="tip minw0" tabIndex={0}><span className="trunc muted" style={{ maxWidth: 240, display: 'block' }}>{l.url}</span><span className="tip-c">{l.url}</span></span></div></td>
                        <td className="dk-lg"><div className="row g1 wrap">{l.tags.map((x) => <button type="button" key={x} className="tag lk-tagbtn" onClick={() => set({ tag: x })}>{x}</button>)}</div></td>
                        <td className="num fw5">{fmtNum(l.clicks)}</td>
                        <td className="dk-lg muted nowrap">{fmtDate(l.createdAt)}</td>
                        <td><StatusBadge link={l} /></td>
                        <td><div className="row g1"><CopyBtn text={l.shortUrl} className="btn btn-ghost btn-icon btn-sm" label={t.copyAria + shortLabel(l)} /><Link to={`/app/links/${l.id}/edit`} className="btn btn-ghost btn-icon btn-sm" aria-label={t.edit}><I n="pencil" /></Link></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className={'mb col g0' + (loading ? ' lk-dim' : '')}>
              {rows.map((l) => {
                const on = sel.has(l.id);
                return (
                  <div key={l.id} className="rowcard" style={on ? { background: 'var(--accent-soft)' } : undefined}>
                    <div className="row g3 ai-start">
                      <span className="check-wrap" style={{ margin: '-12px -14px' }}><input type="checkbox" className="check" checked={on} onChange={() => toggle(l)} aria-label={t.selAria + shortLabel(l)} /></span>
                      <div className="col g1 grow minw0">
                        <div className="row between g2"><Link to={`/app/links/${l.id}`} className="fw6 trunc" style={{ color: 'var(--foreground)' }}>{l.title || l.slug}</Link><StatusBadge link={l} /></div>
                        <span className="mono trunc acc" style={{ fontSize: 13 }}>{shortLabel(l)}</span>
                        <span className="t12 muted trunc">{l.url}</span>
                        <div className="row between g2 mt1"><span className="t12 muted"><span className="fw6 tnum" style={{ color: 'var(--foreground)' }}>{fmtNum(l.clicks)}</span> {t.cClicksL} · {fmtDate(l.createdAt)}</span><CopyBtn text={l.shortUrl} className="btn btn-ghost btn-sm tap" label={t.copyAria + shortLabel(l)} /></div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="row between wrap g2" style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
              <span className="t12 muted tnum">{data ? t.pageInfo((page - 1) * PAGE_SIZE + 1, (page - 1) * PAGE_SIZE + rows.length, fmtNum(data.total)) : ''}</span>
              <div className="row g1">
                <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1 || loading} onClick={() => set({ page: String(page - 1) })} aria-label={t.prev}><I n="chev-l" /><span className="dk">{t.prev}</span></button>
                <button type="button" className="btn btn-outline btn-sm" disabled={!data || page * PAGE_SIZE >= data.total || loading} onClick={() => set({ page: String(page + 1) })}>{t.next}<I n="chev-r" /></button>
              </div>
            </div>
          </>
        )}
      </div>

      <Modal open={dlg === 'delete'} onClose={() => setDlg('')} label={t.delTitle}>
        <div className="dialog-h"><span className="stub-ico err" style={{ width: 40, height: 40, marginBottom: 8 }}><I n="trash" s={20} /></span><h2 className="t20 fw6">{t.delTitle} {sel.size}?</h2><p className="muted">{t.delText}</p></div>
        <div className="dialog-b"><ul className="col g1 t12 muted" style={{ margin: 0, paddingLeft: 16 }}>{selList.slice(0, 8).map((l) => <li key={l.id} className="mono">{shortLabel(l)}</li>)}{selList.length > 8 && <li>{t.andMore(selList.length - 8)}</li>}</ul></div>
        <div className="dialog-f"><button type="button" className="btn btn-outline" onClick={() => setDlg('')}>{t.cancel}</button><button type="button" className="btn btn-destructive" disabled={busy} onClick={() => { void bulk('delete').then((m) => { if (m) toast(m, { kind: 'err' }); }); }}>{busy && <I n="loader" className="spin" />}{t.delConfirm}</button></div>
      </Modal>

      <Modal open={dlg === 'disable'} onClose={() => setDlg('')} label={t.disTitle}>
        <div className="dialog-h"><h2 className="t20 fw6">{t.disTitle} {sel.size}?</h2><p className="muted">{t.disText}</p></div>
        <div className="dialog-f"><button type="button" className="btn btn-outline" onClick={() => setDlg('')}>{t.cancel}</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => { void bulk('disable').then((m) => { if (m) toast(m, { kind: 'err' }); }); }}>{busy && <I n="loader" className="spin" />}{t.disable}</button></div>
      </Modal>

      {dlg === 'tag' && <TagDialog t={t} count={sel.size} tags={tagsAll} limit={me.limits.tags} busy={busy} onClose={() => setDlg('')} onSubmit={(x) => bulk('tag', { tag: x })} />}
      {dlg === 'import' && <ImportDialog t={t} onClose={() => setDlg('')} onDone={() => { reload(); refresh().catch((e) => console.error('me refresh', e)); }} />}
      <PaywallDialog open={dlg === 'payExport'} onClose={() => setDlg('')} plan={minPlan((l) => l.csvExport)} text={t.exportPaywall} />
    </main>
  );
}

function TagDialog({ t, count, tags, limit, busy, onClose, onSubmit }: { t: typeof T.ru; count: number; tags: string[]; limit: number | null; busy: boolean; onClose(): void; onSubmit(tag: string): Promise<string | null> }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const full = limit !== null && tags.length >= limit;
  const submit = async () => {
    const x = v.trim().slice(0, 30);
    if (!x) { setErr(t.tagEmpty); return; }
    if (full && !tags.includes(x)) { setErr(t.tagLimit(limit as number)); return; }
    const m = await onSubmit(x);
    if (m) setErr(m);
  };
  return (
    <Modal open onClose={onClose} title={t.tagTitle} sub={`${t.tagText} ${count}`}>
      <form className="dialog-b col g3" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate id="tag-form">
        <div className="field">
          <label className="label" htmlFor="tg">{t.tag}</label>
          <input id="tg" className={'input' + (err ? ' is-error' : '')} placeholder="black-friday" value={v} maxLength={30} autoFocus onChange={(e) => { setV(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'tg-e' : undefined} />
          {err && <p className="ferr" id="tg-e"><I n="alert" s={12} />{err}</p>}
        </div>
        {tags.length > 0 && <div className="row g1 wrap"><span className="t12 muted">{t.existing}</span>{tags.slice(0, 20).map((x) => <button type="button" key={x} className="tag lk-tagbtn" onClick={() => { setV(x); setErr(''); }}>{x}</button>)}</div>}
      </form>
      <div className="dialog-f"><button type="button" className="btn btn-outline" onClick={onClose}>{t.cancel}</button><button type="submit" form="tag-form" className="btn btn-primary" disabled={busy}>{busy && <I n="loader" className="spin" />}{t.addTag}</button></div>
    </Modal>
  );
}

// ── импорт CSV ────────────────────────────────────────────────
type RowRes = 'ok' | 'url' | 'taken' | 'reserved' | 'slug' | 'dup' | 'date' | 'plan';
interface ImpRow { n: number; url: string; title: string; slug: string; tags: string[]; expires: number | null; res: RowRes }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function ImportDialog({ t, onClose, onDone }: { t: typeof T.ru; onClose(): void; onDone(): void }) {
  const { lang } = usePrefs();
  const me = useMe();
  const max = me.limits.csvImport;
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState('');
  const [rows, setRows] = useState<ImpRow[] | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  const [checking, setChecking] = useState(false);
  const [skip, setSkip] = useState(true);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const [failed, setFailed] = useState<Map<number, string>>(new Map());

  if (!max) return <PaywallDialog open onClose={onClose} plan={minPlan((l) => l.csvImport > 0)} text={t.impPaywall} />;

  const tpl = () => downloadText('qr2-import-template.csv', csvBuild([['url', 'title', 'slug', 'tags', 'expires_at'], ['https://example.uz/aksiya', lang === 'ru' ? 'Акция' : 'Aksiya', 'sale-a', 'sale;instagram', '2026-12-31']]));

  const read = async (f: File) => {
    setErr(''); setNote(''); setRows(null); setFailed(new Map());
    let text: string;
    try { text = await f.text(); } catch (e) { console.error('csv read', e); setErr(t.impRead); return; }
    const all = csvParse(text);
    if (!all.length) { setErr(t.impEmpty); return; }
    const head = all[0].map((h) => h.trim().toLowerCase());
    const ix = (k: string) => head.indexOf(k);
    if (ix('url') < 0) { setErr(t.impNoUrl); return; }
    let body = all.slice(1);
    if (!body.length) { setErr(t.impEmpty); return; }
    if (body.length > max) { setNote(t.impTooMany(fmtNum(max))); body = body.slice(0, max); }
    setFile(f.name);
    const seen = new Set<string>();
    const parsed: ImpRow[] = body.map((r, i) => {
      const g = (k: string) => (ix(k) >= 0 ? (r[ix(k)] ?? '').trim() : '');
      const url = g('url'), slug = g('slug'), exp = g('expires_at');
      const tags = g('tags').split(/[;|]/).map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, 10);
      let res: RowRes = 'ok';
      let expires: number | null = null;
      if (urlProblem(url)) res = 'url';
      else if (slug) {
        const p = slugProblem(slug);
        if (p === 'reserved') res = 'reserved';
        else if (p) res = 'slug';
        else if (seen.has(slug.toLowerCase())) res = 'dup';
        seen.add(slug.toLowerCase());
      }
      if (res === 'ok' && exp) {
        const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?$/.exec(exp) || /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(exp);
        const ts = !m ? NaN : m.length === 4 && m[3] && m[3].length === 4 ? tashTs(`${m[3]}-${m[2]}-${m[1]}`, '23:59') : tashTs(m[1], m[2] || '23:59');
        if (!Number.isFinite(ts) || ts <= Date.now() / 1000) res = 'date';
        else if (!me.limits.expiryAndPassword) res = 'plan';
        else expires = ts;
      }
      return { n: i + 2, url, title: g('title').slice(0, 200), slug, tags, expires, res };
    });
    setRows(parsed);
    // занятость слагов — на сервере
    const toCheck = parsed.filter((r) => r.res === 'ok' && r.slug);
    if (toCheck.length) {
      setChecking(true);
      try {
        for (let i = 0; i < toCheck.length; i += 8) {
          await Promise.all(toCheck.slice(i, i + 8).map(async (r) => {
            const c = await api.get<{ ok: boolean; problem: string | null }>('/links/check-slug?slug=' + encodeURIComponent(r.slug));
            if (!c.ok) r.res = c.problem === 'taken' ? 'taken' : c.problem === 'reserved' ? 'reserved' : 'slug';
          }));
        }
        setRows([...parsed]);
      } catch (e) {
        console.error('check slugs', e);
        setErr(errText(e, lang));
      } finally {
        setChecking(false);
      }
    }
  };

  const okRows = rows?.filter((r) => r.res === 'ok') ?? [];
  const badRows = rows ? rows.length - okRows.length : 0;
  const left = Math.max(0, me.limits.linksPerMonth - me.usage.linksMonth);
  const toImport = okRows.slice(0, left);
  const canImport = !!rows && !checking && !prog && toImport.length > 0 && (skip || badRows === 0);

  const run = async () => {
    const list = toImport;
    const fails = new Map<number, string>();
    let done = 0, okN = 0;
    setProg([0, list.length]);
    for (const r of list) {
      const body: Record<string, unknown> = { url: normalizeUrl(r.url), title: r.title, tags: r.tags };
      if (r.slug) body.slug = r.slug;
      if (r.expires) body.expiresAt = r.expires;
      for (let attempt = 0; ; attempt++) {
        try {
          await api.post('/links', body);
          okN++;
          break;
        } catch (e) {
          if (e instanceof ApiErr && e.status === 429 && attempt < 5) {
            await sleep(Math.min(60, Number(e.extra.retryAfter) || 10) * 1000);
            continue;
          }
          console.error('import row', r.n, e);
          fails.set(r.n, errText(e, lang));
          break;
        }
      }
      done++;
      setProg([done, list.length]);
    }
    setProg(null);
    setFailed(fails);
    onDone();
    if (okN) toast(t.importedMsg(okN), fails.size ? { sub: t.importedErr(fails.size), kind: 'info', ms: 4000 } : {});
    if (!fails.size) onClose();
  };

  const msg: Record<RowRes, string> = { ok: t.rOk, url: t.rUrl, taken: t.rTaken, reserved: t.rReserved, slug: t.rSlug, dup: t.rDup, date: t.rDate, plan: t.rPlan };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void read(f); };

  return (
    <Modal open onClose={() => { if (!prog) onClose(); }} size="lg" label={t.impTitle}>
      <div className="dialog-h"><h2 className="t20 fw6">{t.impTitle}</h2><p className="muted">{t.impText(fmtNum(max))} <button type="button" className="btn-link lk-linkbtn" onClick={tpl}>{t.template}</button></p></div>
      <div className="dialog-b col g4">
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ''; }} />
        {!rows ? (
          <>
            <button type="button" className={'col g2 lk-drop' + (over ? ' is-over' : '')} onClick={() => fileRef.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
              <I n="upload" s={24} className="muted" /><span className="fw5">{t.drop}</span><span className="t12 muted">{t.dropHint}</span>
            </button>
            <div className="codeblock" style={{ fontSize: 12 }}>{'url,title,slug,tags,expires_at\nhttps://example.uz/aksiya,' + (lang === 'ru' ? 'Акция' : 'Aksiya') + ',sale-a,"sale;instagram",2026-12-31'}</div>
          </>
        ) : (
          <>
            <div className="row g2 wrap">
              <button type="button" className="badge b-out lk-tagbtn" onClick={() => fileRef.current?.click()} disabled={!!prog}><I n="file" s={12} />{file}</button>
              <span className="badge b-ok"><I n="check" s={12} />{t.impOk(okRows.length)}</span>
              {badRows > 0 && <span className="badge b-err"><I n="alert" s={12} />{t.impErr(badRows)}</span>}
              {checking && <span className="badge b-out"><I n="loader" s={12} className="spin" />{t.impChecking}</span>}
            </div>
            {okRows.length > left && <div className="alert a-warn"><I n="gauge" /><p className="grow">{t.impLeft(left)}</p></div>}
            <div className="card tbl-wrap" style={{ maxHeight: 240, overflow: 'auto' }}>
              <table className="tbl"><thead><tr><th>#</th><th>URL</th><th>{t.cSlug}</th><th>{t.cResult}</th></tr></thead>
                <tbody>{rows.map((r) => {
                  const f = failed.get(r.n);
                  const ok = r.res === 'ok' && !f;
                  return <tr key={r.n}><td className="muted tnum">{r.n}</td><td className="trunc" style={{ maxWidth: 220 }}>{r.url || '—'}</td><td className="mono" style={{ fontSize: 13 }}>{r.slug || '—'}</td><td><span className={'badge ' + (ok ? 'b-ok' : 'b-err')} title={f}><I n={ok ? 'check' : 'alert'} s={12} />{f ? f : msg[r.res]}</span></td></tr>;
                })}</tbody>
              </table>
            </div>
            {badRows > 0 && <label className="row g2"><input type="checkbox" className="check" checked={skip} onChange={(e) => setSkip(e.target.checked)} />{t.skipErr}</label>}
          </>
        )}
        {note && <p className="help row g1"><I n="info" s={12} />{note}</p>}
        {err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}
      </div>
      <div className="dialog-f">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={!!prog}>{t.cancel}</button>
        <button type="button" className="btn btn-primary" disabled={!canImport} onClick={() => { void run(); }}>{prog && <I n="loader" className="spin" />}{prog ? t.impBusy(prog[0], prog[1]) : t.impBtn(toImport.length)}</button>
      </div>
    </Modal>
  );
}

// Редактор страницы link-in-bio — порт prototype/BioEditor.dc.html: блоки (перетаскивание + ↑/↓ с клавиатуры, видимость, удаление),
// оформление, настройки и живое превью. Черновик автоматически сохраняется на сервере (PUT /api/me/bio), публикация —
// POST /api/me/bio/publish, публичная страница /b/<slug> читает GET /api/bio/:slug (формат — src/shared/bio.ts).
// Ссылки для блоков подсказываются из реального списка ссылок пользователя (GET /api/links).
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type LinksPage } from '../lib/api';
import { useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtDateTime } from '../lib/format';
import { I } from '../components/ui';
import { slugProblem } from '../../shared/slug';
import { BIO_COLORS, type BioDraft as Draft, type BioDraftBlock as Block, type BioKind as Kind } from '../../shared/bio';
import { initials, planName } from './account-common';

interface OwnerPage { id: string; draft: Draft; dirty: boolean; slug: string | null; publishedAt: number | null; updatedAt: number }

const T = {
  ru: {
    title: 'Страницы', sub: (n: number, p: string) => `Link-in-bio · до ${n} на тарифе «${p}»`, untitled: 'Моя страница', draft: 'Черновик', published: 'Опубликована',
    preview: 'Открыть страницу', publish: 'Опубликовать', update: 'Опубликовать изменения', upToDate: 'Опубликовано', publishedMsg: 'Страница опубликована',
    draftNote: 'Изменения сохраняются в черновике автоматически. Посетители увидят их после публикации.', savedAt: (d: string) => `Черновик сохранён ${d}`, saving: 'Сохраняем…', saveErr: 'Черновик не сохранился — проверьте интернет, повторим при следующем изменении.',
    loadErr: 'Не удалось загрузить страницу', retry: 'Повторить', needSlug: 'Укажите адрес страницы, чтобы опубликовать', slugFree: 'Адрес свободен', slugBusy: 'Адрес занят — выберите другой', slugEmpty: 'Укажите адрес страницы',
    tBlocks: 'Блоки', tLook: 'Оформление', tSettings: 'Настройки', blocks: 'Блоки страницы', drag: 'Перетащите, чтобы изменить порядок', addBlock: 'Добавить блок', noBlocks: 'На странице пока нет блоков', noBlocksText: 'Добавьте ссылки, заголовки и соцсети.',
    aLink: 'Ссылка', aHead: 'Заголовок', aText: 'Текст', aSocial: 'Соцсеть', aDiv: 'Разделитель', up: 'Выше: ', down: 'Ниже: ', hide: 'Скрыть: ', show: 'Показать: ', rm: 'Удалить: ', edit: 'Изменить: ',
    newLink: 'Новая ссылка', newHead: 'Заголовок', newText: 'Короткий текст о вас', social: 'Соцсети', divider: 'Разделитель',
    btnText: 'Текст кнопки', url: 'Адрес', urlHelp: 'Начните вводить — подскажем ваши короткие ссылки', urlErr: 'Адрес должен начинаться с https:// или http://', text: 'Текст', done: 'Готово',
    name: 'Имя', bio: 'Описание', pageTheme: 'Тема страницы', light: 'Светлая', dark: 'Тёмная', btnColor: 'Цвет кнопок', colorHelp: 'Ограниченный набор, чтобы текст на кнопках всегда читался', font: 'Шрифт', serif: 'С засечками',
    address: 'Адрес страницы', slugChars: 'Только латиница, цифры, «-» и «_», без пробелов', slugShort: 'Минимум 3 символа', slugLong: 'Максимум 64 символа', slugTaken: 'Адрес зарезервирован системой', slugHelp: 'Латиница, цифры, «-» и «_»',
    seo: 'Заголовок для поиска и превью', footer: 'Подпись «Сделано в QR2.uz»', footerSub: 'Показывается внизу страницы', footerLock: 'Отключается на любом платном тарифе. На бесплатном подпись видна всегда.',
    livePreview: 'Предпросмотр', madeIn: 'Сделано в', colors: ['Синий', 'Графит', 'Зелёный', 'Кирпичный', 'Фиолетовый'],
  },
  uz: {
    title: 'Sahifalar', sub: (n: number, p: string) => `Link-in-bio · «${p}» tarifida ${n} tagacha`, untitled: 'Mening sahifam', draft: 'Qoralama', published: 'Nashr etilgan',
    preview: 'Sahifani ochish', publish: 'Nashr etish', update: 'O‘zgarishlarni nashr etish', upToDate: 'Nashr etilgan', publishedMsg: 'Sahifa nashr etildi',
    draftNote: 'O‘zgarishlar qoralamada avtomatik saqlanadi. Tashrif buyuruvchilar ularni nashrdan keyin ko‘radi.', savedAt: (d: string) => `Qoralama saqlandi: ${d}`, saving: 'Saqlanmoqda…', saveErr: 'Qoralama saqlanmadi — internetni tekshiring, keyingi o‘zgarishda qayta urinamiz.',
    loadErr: 'Sahifani yuklab bo‘lmadi', retry: 'Qayta urinish', needSlug: 'Nashr etish uchun sahifa manzilini kiriting', slugFree: 'Manzil bo‘sh', slugBusy: 'Manzil band — boshqasini tanlang', slugEmpty: 'Sahifa manzilini kiriting',
    tBlocks: 'Bloklar', tLook: 'Bezak', tSettings: 'Sozlamalar', blocks: 'Sahifa bloklari', drag: 'Tartibni o‘zgartirish uchun torting', addBlock: 'Blok qo‘shish', noBlocks: 'Sahifada hozircha bloklar yo‘q', noBlocksText: 'Havolalar, sarlavhalar va ijtimoiy tarmoqlarni qo‘shing.',
    aLink: 'Havola', aHead: 'Sarlavha', aText: 'Matn', aSocial: 'Ijtimoiy tarmoq', aDiv: 'Ajratgich', up: 'Yuqoriga: ', down: 'Pastga: ', hide: 'Yashirish: ', show: 'Ko‘rsatish: ', rm: 'O‘chirish: ', edit: 'Tahrirlash: ',
    newLink: 'Yangi havola', newHead: 'Sarlavha', newText: 'Siz haqingizda qisqa matn', social: 'Ijtimoiy tarmoqlar', divider: 'Ajratgich',
    btnText: 'Tugma matni', url: 'Manzil', urlHelp: 'Yozishni boshlang — qisqa havolalaringizni taklif qilamiz', urlErr: 'Manzil https:// yoki http:// bilan boshlanishi kerak', text: 'Matn', done: 'Tayyor',
    name: 'Ism', bio: 'Tavsif', pageTheme: 'Sahifa mavzusi', light: 'Yorug‘', dark: 'Qorong‘i', btnColor: 'Tugmalar rangi', colorHelp: 'Tugmadagi matn doim o‘qilishi uchun cheklangan to‘plam', font: 'Shrift', serif: 'Serifli',
    address: 'Sahifa manzili', slugChars: 'Faqat lotin harflari, raqamlar, «-» va «_», bo‘sh joysiz', slugShort: 'Kamida 3 ta belgi', slugLong: 'Ko‘pi bilan 64 ta belgi', slugTaken: 'Manzil tizim tomonidan band qilingan', slugHelp: 'Lotin harflari, raqamlar, «-» va «_»',
    seo: 'Qidiruv va oldindan ko‘rish uchun sarlavha', footer: '«QR2.uz’da yaratildi» yozuvi', footerSub: 'Sahifa pastida ko‘rsatiladi', footerLock: 'Istalgan pullik tarifda o‘chiriladi. Bepul tarifda yozuv doim ko‘rinadi.',
    livePreview: 'Oldindan ko‘rish', madeIn: 'Yaratildi:', colors: ['Ko‘k', 'Grafit', 'Yashil', 'G‘isht', 'Binafsha'],
  },
};

const COLORS = BIO_COLORS;
const ICON: Record<Kind, string> = { link: 'link', head: 'heading', text: 'type', div: 'minus', social: 'instagram' };
const SERIF = "Georgia, 'Times New Roman', serif";

const uid = () => Math.random().toString(36).slice(2, 10);
const mk = (k: Kind, label: string, url = ''): Block => ({ id: uid(), k, label, url, vis: true, ig: '', tg: '', yt: '' });
const bare = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const urlBad = (u: string) => !!u.trim() && !/^https?:\/\/\S+\.\S+/i.test(u.trim());


export default function BioEditor(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const me = useMe();
  const { config } = useAuth();
  const paid = me.user.plan !== 'free';
  const host = config?.shortHost ?? 'qr2.uz';
  const links = useApi<LinksPage>('/links?sort=clicks&pageSize=50');
  const srv = useApi<{ page: OwnerPage | null }>('/me/bio');
  const [page, setPage] = useState<OwnerPage | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [drag, setDrag] = useState(-1);
  const [over, setOver] = useState(-1);
  const [save, setSave] = useState<'idle' | 'saving' | 'error'>('idle');
  const [busy, setBusy] = useState(false);
  const [slugSrv, setSlugSrv] = useState<{ slug: string; reason: string | null } | null>(null);
  const [pending, setPending] = useState(false);
  const pendRef = useRef(false);
  const verRef = useRef(0);

  // черновик с сервера; если страницы ещё нет — имя из профиля и три самые популярные ссылки
  useEffect(() => {
    if (draft || !srv.data) return;
    if (srv.data.page) { setPage(srv.data.page); setDraft(srv.data.page.draft); return; }
    if (!links.data && !links.error) return;
    const top = (links.data?.items ?? []).filter((l) => l.status === 'active').slice(0, 3);
    setDraft({
      v: 1, name: me.user.company || me.user.name || t.untitled, bio: '', dark: false, color: 0, serif: false, slug: '', seo: '', foot: true,
      blocks: top.map((l) => mk('link', l.title || bare(l.url), l.shortUrl)), savedAt: 0,
    });
  }, [draft, srv.data, links.data, links.error, me.user.company, me.user.name, t.untitled]);

  // автосохранение черновика на сервере после каждого изменения
  useEffect(() => {
    if (!draft || !pendRef.current) return;
    const h = setTimeout(() => {
      if (!pendRef.current) return;
      const v = verRef.current;
      setSave('saving');
      api.put<{ page: OwnerPage }>('/me/bio', { draft: { ...draft, savedAt: Math.floor(Date.now() / 1000) } }).then(
        (r) => { setPage(r.page); setSave('idle'); if (verRef.current === v) { pendRef.current = false; setPending(false); } },
        (e) => { console.error('bio draft save', e); setSave('error'); },
      );
    }, 800);
    return () => clearTimeout(h);
  }, [draft]);

  // занятость адреса — через 600 мс после ввода
  const slugVal = draft?.slug ?? '';
  useEffect(() => {
    if (!slugVal || slugProblem(slugVal)) return;
    const h = setTimeout(() => {
      api.get<{ ok: boolean; reason?: string }>('/me/bio/slug?slug=' + encodeURIComponent(slugVal)).then(
        (r) => setSlugSrv({ slug: slugVal, reason: r.ok ? null : r.reason ?? 'slug_taken' }),
        (e) => console.error('bio slug check', e),
      );
    }, 600);
    return () => clearTimeout(h);
  }, [slugVal]);

  const slugErr = useMemo(() => {
    if (!draft?.slug) return null;
    const p = slugProblem(draft.slug);
    if (p) return p === 'short' ? t.slugShort : p === 'long' ? t.slugLong : p === 'chars' ? t.slugChars : t.slugTaken;
    if (slugSrv && slugSrv.slug === draft.slug && slugSrv.reason) return slugSrv.reason === 'slug_taken' ? t.slugBusy : t.slugTaken;
    return null;
  }, [draft?.slug, slugSrv, t]);
  const slugOk = !!draft?.slug && !slugErr && slugSrv?.slug === draft.slug && !slugSrv.reason;

  if (!draft && srv.error && !srv.data) {
    return (
      <main className="content"><div className="page-h"><h1 className="t24 fw7">{t.title}</h1></div>
        <div className="card empty" role="alert"><span className="ico err"><I n="alert" s={20} /></span><p className="t16 fw6">{t.loadErr}</p><p className="muted">{errText(srv.error, lang)}</p>
          <button type="button" className="btn btn-outline" onClick={() => void srv.reload()}><I n="refresh" />{t.retry}</button></div></main>
    );
  }
  if (!draft) {
    return <main className="content"><div className="page-h"><h1 className="t24 fw7">{t.title}</h1></div><div className="card card-b col g3" aria-busy="true"><div className="sk sk-line l" style={{ width: '30%' }} />{[1, 2, 3, 4].map((x) => <div key={x} className="sk" style={{ height: 48 }} />)}</div></main>;
  }

  const set = (p: Partial<Draft>) => { pendRef.current = true; verRef.current++; setPending(true); setDraft({ ...draft, ...p }); };
  const published = !!page?.publishedAt;
  const dirty = !page || page.dirty || pending;
  const upToDate = published && !dirty;
  const publish = async () => {
    if (!draft.slug) { setTab(2); toast(t.needSlug, { kind: 'err' }); return; }
    if (slugErr) { setTab(2); return; }
    setBusy(true);
    const v = verRef.current;
    try {
      const r = await api.post<{ page: OwnerPage }>('/me/bio/publish', { draft: { ...draft, savedAt: Math.floor(Date.now() / 1000) } });
      if (verRef.current === v) { pendRef.current = false; setPending(false); }
      setPage(r.page);
      setSave('idle');
      toast(t.publishedMsg, { sub: `${host}/b/${r.page.slug}` });
    } catch (e) {
      console.error('bio publish', e);
      const code = e instanceof ApiErr ? e.code : '';
      if (code.startsWith('slug_')) { setTab(2); setSlugSrv({ slug: draft.slug, reason: code === 'slug_taken' ? 'slug_taken' : 'slug_reserved' }); }
      toast(code === 'slug_taken' ? t.slugBusy : code === 'slug_empty' ? t.slugEmpty : errText(e, lang), { kind: 'err' });
    } finally {
      setBusy(false);
    }
  };
  const setBlock = (i: number, p: Partial<Block>) => set({ blocks: draft.blocks.map((b, j) => (j === i ? { ...b, ...p } : b)) });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= draft.blocks.length || from === to) return;
    const b = draft.blocks.slice();
    const [x] = b.splice(from, 1);
    b.splice(to, 0, x);
    set({ blocks: b });
  };
  const add = (k: Kind) => {
    const b = mk(k, k === 'link' ? t.newLink : k === 'head' ? t.newHead : k === 'text' ? t.newText : k === 'social' ? t.social : t.divider);
    set({ blocks: [...draft.blocks, b] });
    if (k !== 'div') setOpen(b.id);
  };
  const metaOf = (b: Block) => b.k === 'link' ? (b.url ? bare(b.url) : '—') : b.k === 'head' ? t.aHead : b.k === 'social' ? [b.ig && 'Instagram', b.tg && 'Telegram', b.yt && 'YouTube'].filter(Boolean).join(', ') || '—' : b.k === 'text' ? t.aText : '';
  const labelOf = (b: Block) => b.k === 'div' ? t.divider : b.k === 'social' ? t.social : b.label;

  const visible = draft.blocks.filter((b) => b.vis);
  const firstLink = visible.find((b) => b.k === 'link')?.id;
  const c = COLORS[draft.color] ?? COLORS[0];
  const shortOpts = links.data?.items ?? [];
  const TABS = [t.tBlocks, t.tLook, t.tSettings];

  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1 minw0">
          <p className="t12 muted">{t.title} · {t.sub(me.limits.bioPages, planName(me.user.plan, lang))}</p>
          <div className="row g2 wrap"><h1 className="t24 fw7 acc-break">{draft.name.trim() || t.untitled}</h1><span className={upToDate ? 'badge b-ok' : 'badge b-warn'}><span className="dot" />{upToDate ? t.published : t.draft}</span></div>
        </div>
        <div className="row g2 wrap">
          {published && page?.slug
            ? <a href={'/b/' + encodeURIComponent(page.slug)} target="_blank" rel="noopener" className="btn btn-outline"><I n="ext" />{t.preview}</a>
            : <button type="button" className="btn btn-outline" disabled><I n="ext" />{t.preview}</button>}
          <button type="button" className="btn btn-primary" onClick={() => void publish()} disabled={busy || upToDate || !!slugErr}>{busy ? <I n="loader" className="spin" /> : <I n="upload" />}{upToDate ? t.upToDate : published ? t.update : t.publish}</button>
        </div>
      </div>
      {(dirty || save === 'error') && (
        <div className={'alert ' + (save === 'error' ? 'a-warn' : 'a-info')} role="status"><I n={save === 'error' ? 'alert' : 'info'} />
          <div className="col g1 grow"><p>{save === 'error' ? t.saveErr : t.draftNote}</p>{save === 'saving' ? <p className="t12 muted">{t.saving}</p> : page && save === 'idle' ? <p className="t12 muted">{t.savedAt(fmtDateTime(page.updatedAt))}</p> : null}</div>
        </div>
      )}

      <div className="grid c2 g6 acc-bio" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
            {TABS.map((l, i) => <button key={l} type="button" role="tab" className={'tab' + (tab === i ? ' is-on' : '')} aria-selected={tab === i} onClick={() => setTab(i)}>{l}</button>)}
          </div>
          <div className="card-b col g4">
            {tab === 0 && (
              <>
                {!draft.blocks.length && <div className="empty acc-noblocks"><I n="list" s={20} className="muted" /><p className="fw6">{t.noBlocks}</p><p className="t12 muted">{t.noBlocksText}</p></div>}
                <ol className="col g2 acc-blocks" aria-label={t.blocks}>
                  {draft.blocks.map((b, i) => {
                    const label = labelOf(b);
                    const isOpen = open === b.id;
                    return (
                      <li key={b.id} className={'acc-block' + (b.vis ? '' : ' is-hidden') + (over === i && drag !== i ? ' is-over' : '') + (drag === i ? ' is-drag' : '')}
                        draggable={!isOpen}
                        onDragStart={(e: DragEvent) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); setDrag(i); }}
                        onDragOver={(e) => { e.preventDefault(); if (over !== i) setOver(i); }}
                        onDragEnd={() => { setDrag(-1); setOver(-1); }}
                        onDrop={(e) => { e.preventDefault(); const from = drag; setDrag(-1); setOver(-1); if (from >= 0) move(from, i); }}>
                        <div className="row g2">
                          <span className="i i-grip drag" title={t.drag} aria-hidden="true" />
                          <I n={ICON[b.k]} className="muted" />
                          <button type="button" className="col g0 grow minw0 acc-block-l" onClick={() => setOpen(isOpen ? null : b.id)} aria-expanded={b.k === 'div' ? undefined : isOpen} aria-label={t.edit + label} disabled={b.k === 'div'}>
                            <span className="fw5 trunc">{label}</span>{metaOf(b) && <span className="t12 muted trunc">{metaOf(b)}</span>}
                          </button>
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={t.up + label}><I n="chev-u" /></button>
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => move(i, i + 1)} disabled={i === draft.blocks.length - 1} aria-label={t.down + label}><I n="chev-d" /></button>
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setBlock(i, { vis: !b.vis })} aria-pressed={!b.vis} aria-label={(b.vis ? t.hide : t.show) + label}><I n={b.vis ? 'eye' : 'eye-off'} /></button>
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => { set({ blocks: draft.blocks.filter((x) => x.id !== b.id) }); if (isOpen) setOpen(null); }} aria-label={t.rm + label}><I n="trash" /></button>
                        </div>
                        {isOpen && (
                          <div className="col g3 acc-block-ed">
                            {b.k === 'link' && (
                              <>
                                <div className="field"><label className="label" htmlFor={'bl-' + b.id}>{t.btnText}</label><input id={'bl-' + b.id} className="input" value={b.label} maxLength={80} onChange={(e) => setBlock(i, { label: e.target.value })} autoFocus /></div>
                                <div className="field"><label className="label" htmlFor={'bu-' + b.id}>{t.url}</label>
                                  <input id={'bu-' + b.id} className={'input mono' + (urlBad(b.url) ? ' is-error' : '')} value={b.url} list="bio-links" inputMode="url" placeholder={`https://${host}/…`} spellCheck={false} onChange={(e) => setBlock(i, { url: e.target.value.trim() })} aria-invalid={urlBad(b.url) || undefined} />
                                  {urlBad(b.url) ? <p className="ferr"><I n="alert" s={12} />{t.urlErr}</p> : <p className="help">{t.urlHelp}</p>}
                                </div>
                              </>
                            )}
                            {(b.k === 'head' || b.k === 'text') && (
                              <div className="field"><label className="label" htmlFor={'bt-' + b.id}>{t.text}</label>
                                {b.k === 'head'
                                  ? <input id={'bt-' + b.id} className="input" value={b.label} maxLength={60} onChange={(e) => setBlock(i, { label: e.target.value })} autoFocus />
                                  : <textarea id={'bt-' + b.id} className="input textarea" value={b.label} maxLength={280} onChange={(e) => setBlock(i, { label: e.target.value })} autoFocus />}
                              </div>
                            )}
                            {b.k === 'social' && (
                              <div className="grid c3 g3">
                                {([['ig', 'Instagram', 'instagram.com/…'], ['tg', 'Telegram', 't.me/…'], ['yt', 'YouTube', 'youtube.com/@…']] as const).map(([f, n, ph]) => (
                                  <div key={f} className="field"><label className="label" htmlFor={`bs-${f}-${b.id}`}>{n}</label><input id={`bs-${f}-${b.id}`} className="input mono" value={b[f]} placeholder={ph} spellCheck={false} onChange={(e) => setBlock(i, { [f]: e.target.value.trim() } as Partial<Block>)} /></div>
                                ))}
                              </div>
                            )}
                            <button type="button" className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(null)}><I n="check" />{t.done}</button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <datalist id="bio-links">{shortOpts.map((l) => <option key={l.id} value={l.shortUrl}>{l.title || bare(l.url)}</option>)}</datalist>
                <div className="col g2"><span className="t12 muted">{t.addBlock}</span>
                  <div className="row g2 wrap">
                    {([['link', t.aLink], ['head', t.aHead], ['text', t.aText], ['social', t.aSocial], ['div', t.aDiv]] as [Kind, string][]).map(([k, l]) => (
                      <button key={k} type="button" className="btn btn-outline btn-sm" onClick={() => add(k)}><I n={ICON[k]} />{l}</button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 1 && (
              <>
                <div className="row g4"><span className="avatar lg" style={{ width: 64, height: 64, fontSize: 22 }}>{initials(draft.name, 'QR')}</span></div>
                <div className="field"><label className="label" htmlFor="bio-name">{t.name}</label><input id="bio-name" className="input" value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></div>
                <div className="field"><label className="label" htmlFor="bio-bio">{t.bio}</label><textarea id="bio-bio" className="input textarea" maxLength={160} value={draft.bio} onChange={(e) => set({ bio: e.target.value })} /><p className="help tnum">{draft.bio.length} / 160</p></div>
                <div className="field"><span className="label">{t.pageTheme}</span>
                  <div className="seg" role="group" aria-label={t.pageTheme} style={{ alignSelf: 'flex-start' }}>
                    <button type="button" className={draft.dark ? '' : 'is-on'} aria-pressed={!draft.dark} onClick={() => set({ dark: false })}><I n="sun" />{t.light}</button>
                    <button type="button" className={draft.dark ? 'is-on' : ''} aria-pressed={draft.dark} onClick={() => set({ dark: true })}><I n="moon" />{t.dark}</button>
                  </div>
                </div>
                <div className="field"><span className="label">{t.btnColor}</span>
                  <div className="row g1 wrap">{COLORS.map(([bg], i) => (
                    <button key={i} type="button" className="swatch-hit" onClick={() => set({ color: i })} aria-label={t.colors[i]} aria-pressed={draft.color === i}><span className={'swatch' + (draft.color === i ? ' is-on' : '')} style={{ background: bg }} /></button>
                  ))}</div>
                  <p className="help">{t.colorHelp}</p>
                </div>
                <div className="field"><span className="label">{t.font}</span>
                  <div className="seg" role="group" aria-label={t.font} style={{ alignSelf: 'flex-start' }}>
                    <button type="button" className={draft.serif ? '' : 'is-on'} aria-pressed={!draft.serif} onClick={() => set({ serif: false })}>Inter</button>
                    <button type="button" className={draft.serif ? 'is-on' : ''} aria-pressed={draft.serif} onClick={() => set({ serif: true })} style={{ fontFamily: SERIF }}>{t.serif}</button>
                  </div>
                </div>
              </>
            )}

            {tab === 2 && (
              <>
                <div className="field"><label className="label" htmlFor="bio-slug">{t.address}</label>
                  <div className={'ig' + (slugErr ? ' is-error' : '')}><span className="add mono">{host}/b/</span><input id="bio-slug" className="mono" value={draft.slug} maxLength={64} spellCheck={false} placeholder="my-shop" onChange={(e) => set({ slug: e.target.value.trim() })} aria-invalid={!!slugErr || undefined} aria-describedby="bio-slug-h" /></div>
                  {slugErr ? <p className="ferr" id="bio-slug-h"><I n="alert" s={12} />{slugErr}</p> : slugOk ? <p className="help ok" id="bio-slug-h">{t.slugFree}</p> : <p className="help" id="bio-slug-h">{t.slugHelp}</p>}
                </div>
                <div className="field"><label className="label" htmlFor="bio-seo">{t.seo}</label><input id="bio-seo" className="input" value={draft.seo} maxLength={120} placeholder={draft.name} onChange={(e) => set({ seo: e.target.value })} /></div>
                <div className="row between g4"><div className="col g0"><p className="fw5">{t.footer}</p><p className="t12 muted">{t.footerSub}</p></div>
                  <button type="button" className="switch" role="switch" aria-checked={paid ? draft.foot : true} disabled={!paid} onClick={() => set({ foot: !draft.foot })} aria-label={t.footer} /></div>
                <p className="help">{t.footerLock}{!paid && <> <Link to="/app/billing">{planName('start', lang)} →</Link></>}</p>
              </>
            )}
          </div>
        </div>

        <div className="col g3 acc-pv-col">
          <span className="t12 muted trunc" style={{ maxWidth: '100%' }}>{t.livePreview} · {host}/b/{draft.slug || '…'}</span>
          <div className={'phone-frame ' + (draft.dark ? 'dark' : 'qr')} style={draft.serif ? { fontFamily: SERIF } : undefined}>
            <div className="acc-pv">
              <span className="avatar lg" style={{ width: 72, height: 72 }}>{initials(draft.name, 'QR')}</span>
              <div className="col g1" style={{ alignItems: 'center', textAlign: 'center' }}><p className="t16 fw7 acc-break">{draft.name}</p>{draft.bio && <p className="t12 muted acc-break" style={{ maxWidth: 280 }}>{draft.bio}</p>}</div>
              <div className="col g2 w100">
                {visible.map((b) => {
                  if (b.k === 'link') return <span key={b.id} className="acc-pv-btn" style={b.id === firstLink ? { background: c[0], color: c[1], borderColor: 'transparent' } : undefined}>{b.label}</span>;
                  if (b.k === 'head') return <p key={b.id} className="t12 fw6 muted upper acc-break" style={{ marginTop: 4 }}>{b.label}</p>;
                  if (b.k === 'text') return <p key={b.id} className="t12 muted center acc-break">{b.label}</p>;
                  if (b.k === 'div') return <span key={b.id} className="hr" style={{ margin: '4px 0' }} />;
                  const nets = [b.ig && 'instagram', b.tg && 'send', b.yt && 'youtube'].filter(Boolean) as string[];
                  return <div key={b.id} className="row g2 jc">{(nets.length ? nets : ['instagram', 'send', 'youtube']).map((n) => <I key={n} n={n} s={20} className={nets.length ? '' : 'muted'} />)}</div>;
                })}
              </div>
              {(paid ? draft.foot : true) && <p className="t12 muted" style={{ marginTop: 'auto' }}>{t.madeIn} QR2.uz</p>}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

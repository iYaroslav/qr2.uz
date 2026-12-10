// Создание и редактирование ссылки — порт prototype/LinkEdit.dc.html.
// /app/links/new → POST /api/links (+ PUT /qr), /app/links/:id/edit → PATCH /api/links/:id. Слаг — GET /api/links/check-slug.
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type Link as LinkT, type LinksPage } from '../lib/api';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtNum } from '../lib/format';
import { slugProblem } from '../../shared/slug';
import { qrOpts, qrText, QR_DEFAULTS } from '../lib/qr';
import { loadQrTemplate, normalizeUrl, shortLabel, splitUtm, tashParts, tashToday, tashTs, urlProblem, utmQuery, UTM_EMPTY, UTM_KEYS, withUtm, type Utm } from '../lib/links-util';
import { I, Modal } from '../components/ui';
import { QrCode } from '../components/QrCode';
import { useBeforeUnload, minPlan, PLAN_LABEL } from '../components/LinksKit';
import '../styles/pages-links.css';

const T = {
  ru: {
    back: 'Ссылки', title: 'Новая ссылка', titleEdit: 'Редактирование ссылки', unsaved: 'Есть несохранённые изменения', srvTitle: 'Не удалось сохранить ссылку', srvText: 'Введённые данные не потеряны — попробуйте ещё раз.', retry: 'Повторить',
    okTitle: 'Ссылка создана', leadsTo: 'Ведёт на', toStats: 'Статистика', editQr: 'Настроить QR', another: 'Создать ещё', copy: 'Копировать', copied: 'Скопировано',
    sDest: 'Куда ведёт ссылка', url: 'Адрес назначения', urlLock: (p: string) => `Менять адрес назначения у созданной ссылки можно на тарифе «${p}». Сейчас адрес и UTM-метки только для чтения.`,
    name: 'Название', namePh: 'Чтобы находить ссылку в списке', nameHelp: 'Видите только вы и команда',
    sShort: 'Короткая ссылка', domain: 'Домен', ownDomain: 'Свой домен', slug: 'Слаг', auto: 'Сгенерировать', slugPh: 'например, sale-dec',
    domLock: (p: string) => `Свои домены доступны на тарифе «${p}». Сейчас ссылка будет создана на qr2.uz.`, domSetup: 'Свой домен подключается в разделе «Домены». Пока ссылка будет создана на qr2.uz.', domains: 'Домены', plans: 'Тарифы',
    slugLimit: (a: string) => `Свои слаги на этот месяц закончились (${a}). Ссылка получит случайный слаг.`, slugLocked: 'Слаг нельзя поменять после первого перехода — иначе перестанут работать уже напечатанные QR-коды и ссылки.',
    tags: 'Теги', rmTag: 'Удалить тег', tagPh: 'Добавьте тег и нажмите Enter', tagMax: 'Не больше 10 тегов у одной ссылки', tagLimit: (n: number) => `На вашем тарифе — до ${n} тегов. Выберите из существующих.`,
    sUtm: 'UTM-метки', utmSub: 'Чтобы видеть источник в Google Analytics и Яндекс Метрике', presets: 'Пресеты:', finalUrl: 'Итоговый адрес', optional: 'необязательно', flyer: 'Листовка с QR',
    sLimits: 'Ограничения', expire: 'Срок жизни', expireSub: 'После даты ссылка перестанет открываться', date: 'Дата', time: 'Время', tz: 'Часовой пояс', expPast: 'Дата уже прошла', expEmpty: 'Укажите дату',
    pw: 'Пароль', pwSub: 'Посетитель введёт пароль перед переходом', pwLabel: 'Пароль для перехода', pwKeep: 'Пароль задан. Оставьте пустым, чтобы не менять', pwEmpty: 'Введите пароль',
    limLock: (p: string) => `Срок жизни и пароль — на тарифе «${p}».`,
    qr: 'Создать QR-код', qrEdit: 'QR-код', qrSub: 'Появится в разделе «QR-коды», стиль можно настроить', qrLimit: (a: string) => `Лимит QR-кодов на этот месяц исчерпан (${a}).`, qrOffWarn: 'При сохранении QR-код удалится из раздела «QR-коды». Уже напечатанные коды продолжат работать.',
    saveHint: 'Слаг можно поменять только до первого перехода', cancel: 'Отмена', save: 'Создать ссылку', saveEdit: 'Сохранить', saving: 'Сохраняем…', preview: 'Предпросмотр', until: 'До', pwShort: 'Пароль',
    leaveTitle: 'Уйти без сохранения?', leaveText: 'Изменения в ссылке не сохранятся.', leave: 'Уйти', stay: 'Остаться',
    sFree: 'Свободен', sTaken: 'Занят — выберите другой слаг', sReserved: 'Зарезервирован системой — выберите другой', sChecking: 'Проверяем…', sChars: 'Только латиница, цифры, «-» и «_»', sShort2: 'Минимум 3 символа', sLong: 'Максимум 64 символа', sEmpty: 'Оставьте пустым — сгенерируем автоматически', sCur: 'Текущий слаг',
    saved: 'Изменения сохранены', qrFail: 'Ссылка сохранена, но QR-код не создан', notFound: 'Ссылка не найдена', notFoundText: 'Возможно, её удалили. Вернитесь к списку ссылок.', loadErr: 'Не удалось загрузить ссылку', loading: 'Загрузка',
  },
  uz: {
    back: 'Havolalar', title: 'Yangi havola', titleEdit: 'Havolani tahrirlash', unsaved: 'Saqlanmagan o‘zgarishlar bor', srvTitle: 'Havolani saqlab bo‘lmadi', srvText: 'Kiritilgan ma’lumotlar yo‘qolmagan — qayta urinib ko‘ring.', retry: 'Qayta urinish',
    okTitle: 'Havola yaratildi', leadsTo: 'Manzil:', toStats: 'Statistika', editQr: 'QR’ni sozlash', another: 'Yana yaratish', copy: 'Nusxa olish', copied: 'Nusxa olindi',
    sDest: 'Havola qayerga olib boradi', url: 'Manzil', urlLock: (p: string) => `Yaratilgan havola manzilini «${p}» tarifida o‘zgartirish mumkin. Hozir manzil va UTM-teglar faqat o‘qish uchun.`,
    name: 'Nomi', namePh: 'Ro‘yxatda topish uchun', nameHelp: 'Faqat siz va jamoa ko‘radi',
    sShort: 'Qisqa havola', domain: 'Domen', ownDomain: 'O‘z domeningiz', slug: 'Slag', auto: 'Yaratish', slugPh: 'masalan, sale-dec',
    domLock: (p: string) => `O‘z domenlari «${p}» tarifida mavjud. Hozir havola qr2.uz’da yaratiladi.`, domSetup: 'O‘z domeningiz «Domenlar» bo‘limida ulanadi. Hozircha havola qr2.uz’da yaratiladi.', domains: 'Domenlar', plans: 'Tariflar',
    slugLimit: (a: string) => `Bu oy uchun o‘z slaglaringiz tugadi (${a}). Havolaga tasodifiy slag beriladi.`, slugLocked: 'Birinchi o‘tishdan keyin slagni o‘zgartirib bo‘lmaydi — aks holda chop etilgan QR-kodlar va havolalar ishlamay qoladi.',
    tags: 'Teglar', rmTag: 'Tegni o‘chirish', tagPh: 'Teg qo‘shing va Enter bosing', tagMax: 'Bitta havolada 10 tadan ko‘p teg bo‘lmaydi', tagLimit: (n: number) => `Tarifingizda ${n} tagacha teg. Mavjudlaridan tanlang.`,
    sUtm: 'UTM-teglar', utmSub: 'Google Analytics va Yandex Metrikada manbani ko‘rish uchun', presets: 'Andozalar:', finalUrl: 'Yakuniy manzil', optional: 'ixtiyoriy', flyer: 'QR varaqa',
    sLimits: 'Cheklovlar', expire: 'Amal qilish muddati', expireSub: 'Sanadan keyin havola ochilmaydi', date: 'Sana', time: 'Vaqt', tz: 'Vaqt mintaqasi', expPast: 'Sana allaqachon o‘tgan', expEmpty: 'Sanani kiriting',
    pw: 'Parol', pwSub: 'O‘tishdan oldin parol so‘raladi', pwLabel: 'O‘tish uchun parol', pwKeep: 'Parol o‘rnatilgan. O‘zgartirmaslik uchun bo‘sh qoldiring', pwEmpty: 'Parolni kiriting',
    limLock: (p: string) => `Muddat va parol — «${p}» tarifida.`,
    qr: 'QR-kod yaratish', qrEdit: 'QR-kod', qrSub: '«QR-kodlar» bo‘limida paydo bo‘ladi, uslubni sozlash mumkin', qrLimit: (a: string) => `Bu oy uchun QR-kodlar limiti tugadi (${a}).`, qrOffWarn: 'Saqlaganda QR-kod «QR-kodlar» bo‘limidan o‘chiriladi. Chop etilgan kodlar ishlashda davom etadi.',
    saveHint: 'Slagni faqat birinchi o‘tishgacha o‘zgartirish mumkin', cancel: 'Bekor qilish', save: 'Havola yaratish', saveEdit: 'Saqlash', saving: 'Saqlanmoqda…', preview: 'Oldindan ko‘rish', until: 'Gacha:', pwShort: 'Parol',
    leaveTitle: 'Saqlamasdan chiqasizmi?', leaveText: 'Havoladagi o‘zgarishlar saqlanmaydi.', leave: 'Chiqish', stay: 'Qolish',
    sFree: 'Bo‘sh', sTaken: 'Band — boshqa slag tanlang', sReserved: 'Tizim tomonidan zaxiralangan — boshqasini tanlang', sChecking: 'Tekshirilmoqda…', sChars: 'Faqat lotin harflari, raqamlar, «-» va «_»', sShort2: 'Kamida 3 ta belgi', sLong: 'Ko‘pi bilan 64 ta belgi', sEmpty: 'Bo‘sh qoldiring — avtomatik yaratamiz', sCur: 'Joriy slag',
    saved: 'O‘zgarishlar saqlandi', qrFail: 'Havola saqlandi, lekin QR-kod yaratilmadi', notFound: 'Havola topilmadi', notFoundText: 'Ehtimol, u o‘chirilgan. Havolalar ro‘yxatiga qayting.', loadErr: 'Havolani yuklab bo‘lmadi', loading: 'Yuklanmoqda',
  },
};

type SlugState = '' | 'checking' | 'free' | 'taken' | 'reserved' | 'chars' | 'short' | 'long' | 'same';

interface Form {
  url: string; title: string; slug: string; tags: string[]; utmOn: boolean; utm: Utm; preset: number;
  expOn: boolean; expDate: string; expTime: string; pwOn: boolean; pw: string; qrOn: boolean;
}

const EMPTY: Form = { url: '', title: '', slug: '', tags: [], utmOn: false, utm: { ...UTM_EMPTY }, preset: -1, expOn: false, expDate: '', expTime: '23:59', pwOn: false, pw: '', qrOn: true };

function formOf(l: LinkT): Form {
  const s = splitUtm(l.url);
  const e = l.expiresAt ? tashParts(l.expiresAt) : null;
  return { url: s.base, title: l.title, slug: l.slug, tags: [...l.tags], utmOn: s.has, utm: s.utm, preset: -1, expOn: !!e, expDate: e?.date ?? '', expTime: e?.time ?? '23:59', pwOn: l.hasPassword, pw: '', qrOn: !!l.qr };
}

const SLUG_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export default function LinkEdit(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const ru = lang === 'ru';
  const me = useMe();
  const { refresh, config } = useAuth();
  const nav = useNavigate();
  const { id } = useParams();
  const isEdit = !!id;
  const host = config?.shortHost || 'qr2.uz';
  const L = me.limits, U = me.usage;
  const planName = (p: Parameters<typeof minPlan>[0]) => PLAN_LABEL[minPlan(p)][ru ? 0 : 1];

  const [orig, setOrig] = useState<LinkT | null>(null);
  const [loadErr, setLoadErr] = useState<unknown>(null);
  const [f, setF] = useState<Form>(() => ({ ...EMPTY, qrOn: U.qrMonth < L.qrPerMonth }));
  const [dirty, setDirty] = useState(false);
  const [phase, setPhase] = useState<'form' | 'saving' | 'success'>('form');
  const [created, setCreated] = useState<LinkT | null>(null);
  const [errs, setErrs] = useState<{ url?: string; slug?: string; exp?: string; pw?: string; tags?: string }>({});
  const [srvErr, setSrvErr] = useState('');
  const [planErr, setPlanErr] = useState('');
  const [slugState, setSlugState] = useState<SlugState>('');
  const [domain, setDomain] = useState('main');
  const [tagInput, setTagInput] = useState('');
  const [allTags, setAllTags] = useState<string[]>([]);
  const [leave, setLeave] = useState(false);
  const [copied, setCopied] = useState(false);
  const slugTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const slugSeq = useRef(0);

  useBeforeUnload(dirty && phase !== 'success');

  useEffect(() => {
    api.get<LinksPage>('/links?pageSize=1').then((r) => setAllTags(r.tags), (e) => console.error('tags', e));
  }, []);

  useEffect(() => {
    if (!id) { setOrig(null); return; }
    let live = true;
    setLoadErr(null);
    api.get<LinkT>('/links/' + id).then((l) => {
      if (!live) return;
      setOrig(l);
      setF(formOf(l));
      setSlugState('same');
      setDirty(false);
    }, (e) => { console.error('load link', e); if (live) setLoadErr(e); });
    return () => { live = false; };
  }, [id]);

  const upd = (p: Partial<Form>) => { setF((x) => ({ ...x, ...p })); setDirty(true); };

  // ── слаг: проверка через 600 мс ──
  const checkSlug = (v: string) => {
    clearTimeout(slugTimer.current);
    const my = ++slugSeq.current;
    if (!v) { setSlugState(''); return; }
    if (orig && v === orig.slug) { setSlugState('same'); return; }
    const p = slugProblem(v);
    if (p) { setSlugState(p); return; }
    setSlugState('checking');
    slugTimer.current = setTimeout(() => {
      api.get<{ ok: boolean; problem: string | null }>(`/links/check-slug?slug=${encodeURIComponent(v)}${orig ? '&except=' + orig.id : ''}`).then((r) => {
        if (my !== slugSeq.current) return;
        setSlugState(r.ok ? 'free' : ((r.problem as SlugState) || 'taken'));
      }, (e) => { console.error('check slug', e); if (my === slugSeq.current) setSlugState(''); });
    }, 600);
  };
  useEffect(() => () => clearTimeout(slugTimer.current), []);

  const slugLimitHit = !isEdit && L.customSlugsPerMonth !== null && U.customSlugsMonth >= L.customSlugsPerMonth;
  const slugLocked = isEdit && !!orig && orig.clicks > 0;
  const urlLocked = isEdit && !L.editDestination;
  const limLocked = !L.expiryAndPassword;
  const qrLimitHit = U.qrMonth >= L.qrPerMonth && !(orig && orig.qr);

  const ss = slugState;
  const slugBad = ss === 'taken' || ss === 'reserved' || ss === 'chars' || ss === 'short' || ss === 'long';
  const slugMsg = errs.slug || (ss === 'free' ? t.sFree : ss === 'taken' ? t.sTaken : ss === 'reserved' ? t.sReserved : ss === 'checking' ? t.sChecking : ss === 'chars' ? t.sChars : ss === 'short' ? t.sShort2 : ss === 'long' ? t.sLong : ss === 'same' ? t.sCur : t.sEmpty);

  const base = f.url.trim();
  const finalUrl = f.utmOn ? withUtm(base ? normalizeUrl(base) : 'https://…', f.utm) : base ? normalizeUrl(base) : 'https://…';
  const uq = f.utmOn ? utmQuery(base ? normalizeUrl(base) : 'https://…', f.utm) : '';
  const shown = created ?? null;
  const slugShown = f.slug.trim() || (orig ? orig.slug : '');
  const shortUrl = host + '/' + (slugShown || '…');
  const qrO = useMemo(() => qrOpts(orig?.qr ?? loadQrTemplate()), [orig]);

  const PR: [string, Utm][] = [
    ['Instagram bio', { source: 'instagram', medium: 'bio', campaign: '', term: '', content: '' }],
    ['Telegram', { source: 'telegram', medium: 'channel', campaign: '', term: '', content: 'post' }],
    [t.flyer, { source: 'offline', medium: 'qr', campaign: '', term: '', content: '' }],
    ['Google Ads', { source: 'google', medium: 'cpc', campaign: '', term: '', content: '' }],
  ];

  // ── теги ──
  const addTag = (raw: string) => {
    const x = raw.trim().replace(/,$/, '').slice(0, 30);
    if (!x || f.tags.includes(x)) { setTagInput(''); return; }
    if (f.tags.length >= 10) { setErrs((e) => ({ ...e, tags: t.tagMax })); return; }
    if (L.tags !== null && !allTags.includes(x) && new Set([...allTags, ...f.tags]).size >= L.tags) { setErrs((e) => ({ ...e, tags: t.tagLimit(L.tags as number) })); return; }
    upd({ tags: [...f.tags, x] });
    setTagInput('');
    setErrs((e) => ({ ...e, tags: undefined }));
  };
  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(tagInput); }
    else if (e.key === 'Backspace' && !tagInput && f.tags.length) upd({ tags: f.tags.slice(0, -1) });
  };

  // ── сохранение ──
  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (phase === 'saving') return;
    const ne: typeof errs = {};
    const up = urlProblem(base);
    if (up && !(urlLocked)) ne.url = errText(new ApiErr(422, 'url_' + up), lang);
    if (slugBad) ne.slug = slugMsg;
    let expiresAt: number | null = null;
    if (f.expOn && !limLocked) {
      if (!f.expDate) ne.exp = t.expEmpty;
      else {
        expiresAt = tashTs(f.expDate, f.expTime || '23:59');
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() / 1000) ne.exp = t.expPast;
      }
    }
    if (f.pwOn && !limLocked && !f.pw && !(orig && orig.hasPassword)) ne.pw = t.pwEmpty;
    setErrs(ne);
    if (Object.keys(ne).length) {
      document.getElementById(ne.url ? 'url' : ne.slug ? 'slug' : ne.exp ? 'ed' : 'pw')?.focus();
      return;
    }
    setPhase('saving'); setSrvErr(''); setPlanErr('');
    const url = withUtm(normalizeUrl(base), f.utmOn ? f.utm : UTM_EMPTY);
    try {
      let link: LinkT;
      if (!orig) {
        const body: Record<string, unknown> = { url, title: f.title.trim(), tags: f.tags };
        if (f.slug.trim() && !slugLimitHit) body.slug = f.slug.trim();
        if (!limLocked && f.pwOn && f.pw) body.password = f.pw;
        if (!limLocked && f.expOn) body.expiresAt = expiresAt;
        link = await api.post<LinkT>('/links', body);
      } else {
        const body: Record<string, unknown> = {};
        if (!urlLocked && url !== orig.url) body.url = url;
        if (!slugLocked && f.slug.trim() && f.slug.trim() !== orig.slug) body.slug = f.slug.trim();
        if (f.title.trim() !== orig.title) body.title = f.title.trim();
        if (f.tags.join('\n') !== orig.tags.join('\n')) body.tags = f.tags;
        if (!limLocked) {
          if (f.pwOn && f.pw) body.password = f.pw;
          else if (!f.pwOn && orig.hasPassword) body.password = null;
          if (f.expOn && expiresAt !== orig.expiresAt) body.expiresAt = expiresAt;
          else if (!f.expOn && orig.expiresAt) body.expiresAt = null;
        } else if (!f.pwOn && orig.hasPassword) body.password = null;
        link = Object.keys(body).length ? await api.patch<LinkT>('/links/' + orig.id, body) : orig;
      }
      // QR: включили — создаём со стилем шаблона; выключили — убираем
      try {
        if (f.qrOn && !link.qr) link = await api.put<LinkT>(`/links/${link.id}/qr`, { config: { ...loadQrTemplate(), logo: L.qrLogoAndSvg ? loadQrTemplate().logo : false } });
        else if (!f.qrOn && link.qr) { await api.del(`/links/${link.id}/qr`); link = { ...link, qr: null }; }
      } catch (x) {
        console.error('qr after save', x);
        toast(t.qrFail, { kind: 'err', sub: errText(x, lang) });
      }
      refresh().catch((x) => console.error('me refresh', x));
      setDirty(false);
      if (orig) {
        toast(t.saved);
        nav(`/app/links/${link.id}`);
        return;
      }
      setCreated(link);
      setPhase('success');
      window.scrollTo(0, 0);
    } catch (x) {
      console.error('save link', x);
      setPhase('form');
      const code = x instanceof ApiErr ? x.code : '';
      const m = errText(x, lang);
      if (code.startsWith('url_')) { setErrs({ url: m }); document.getElementById('url')?.focus(); }
      else if (code.startsWith('slug_')) { setErrs({ slug: m }); setSlugState(code === 'slug_taken' ? 'taken' : code === 'slug_reserved' ? 'reserved' : ''); document.getElementById('slug')?.focus(); }
      else if (code.startsWith('expires_')) setErrs({ exp: m });
      else if (code === 'limit_tags') setErrs({ tags: m });
      else if (x instanceof ApiErr && x.status === 402) setPlanErr(m);
      else setSrvErr(m);
    }
  };

  const again = () => {
    setCreated(null); setPhase('form'); setF({ ...EMPTY, qrOn: me.usage.qrMonth < me.limits.qrPerMonth }); setSlugState(''); setErrs({}); setDirty(false); setCopied(false);
  };
  const goBack = () => { if (dirty && phase !== 'success') setLeave(true); else nav(orig ? `/app/links/${orig.id}` : '/app/links'); };
  const backTo = orig ? `/app/links/${orig.id}` : '/app/links';
  const saving = phase === 'saving';

  if (isEdit && loadErr) {
    const nf = loadErr instanceof ApiErr && loadErr.status === 404;
    return (
      <main className="content">
        <Link to="/app/links" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }}><I n="arrow-l" />{t.back}</Link>
        <div className="card empty" role="alert"><span className="ico err"><I n="alert" s={20} /></span><p className="t16 fw6">{nf ? t.notFound : t.loadErr}</p><p className="muted">{nf ? t.notFoundText : errText(loadErr, lang)}</p></div>
      </main>
    );
  }
  if (isEdit && !orig) {
    return (
      <main className="content" aria-busy="true" aria-label={t.loading}>
        <div className="sk sk-line l" style={{ width: 200 }} />
        <div className="grid c3 g6 t-c1"><div className="span2 col g4">{[1, 2, 3].map((x) => <div key={x} className="card card-b col g3"><div className="sk sk-line l" style={{ width: '30%' }} /><div className="sk" style={{ height: 40 }} /><div className="sk" style={{ height: 40 }} /></div>)}</div><div className="card card-b dk"><div className="sk" style={{ height: 260 }} /></div></div>
      </main>
    );
  }

  return (
    <main className="content">
      <div className="col g2">
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }} onClick={goBack}><I n="arrow-l" />{orig ? (orig.title || shortLabel(orig)) : t.back}</button>
        <div className="page-h"><h1 className="t24 fw7">{phase === 'success' ? t.okTitle : orig ? t.titleEdit : t.title}</h1>{dirty && phase !== 'success' && <span className="badge b-warn"><span className="dot" />{t.unsaved}</span>}</div>
      </div>

      {srvErr && (
        <div className="alert a-err" role="alert"><I n="alert" /><div className="col g1 grow"><p className="fw6">{t.srvTitle}</p><p className="muted">{srvErr} {t.srvText}</p></div><button type="button" className="btn btn-outline btn-sm" onClick={() => { void save(); }}>{t.retry}</button></div>
      )}
      {planErr && (
        <div className="limit m-col" role="alert"><I n="lock" /><p className="grow">{planErr}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>
      )}

      {phase === 'success' && shown ? (
        <div className="card" style={{ maxWidth: 720 }}>
          <div className="card-b row g6 ai-start m-col">
            <div className="qrthumb shrink0" style={{ background: '#ffffff', border: '1px solid var(--border)', alignSelf: 'center' }}><QrCode text={qrText(shown.shortUrl)} size={144} o={qrOpts(shown.qr ?? { ...QR_DEFAULTS, frame: false })} /></div>
            <div className="col g3 grow minw0">
              <div className="row g2"><I n="ok" className="ok" /><p className="t16 fw6">{t.okTitle}</p></div>
              <div className="copyline" style={{ height: 48 }}><span className="v" style={{ fontSize: 16 }}>{shortLabel(shown)}</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { navigator.clipboard.writeText(shown.shortUrl).then(() => { setCopied(true); toast(ru ? 'Ссылка скопирована' : 'Havoladan nusxa olindi'); setTimeout(() => setCopied(false), 2000); }, (x) => { console.error('clipboard', x); toast(ru ? 'Не удалось скопировать' : 'Nusxa olib bo‘lmadi', { kind: 'err' }); }); }}><I n={copied ? 'check' : 'copy'} />{copied ? t.copied : t.copy}</button>
              </div>
              <p className="t12 muted trunc">{t.leadsTo} {shown.url}</p>
              <div className="row g2 wrap"><Link to={`/app/links/${shown.id}`} className="btn btn-outline btn-sm"><I n="chart" />{t.toStats}</Link><Link to={`/app/qr?edit=${shown.id}`} className="btn btn-outline btn-sm"><I n="qr" />{t.editQr}</Link><button type="button" className="btn btn-ghost btn-sm" onClick={again}><I n="plus" />{t.another}</button></div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid c3 g6 t-c1" style={{ alignItems: 'start' }}>
          <form className="span2 col g4" onSubmit={(e) => { void save(e); }} noValidate>
            {/* куда ведёт */}
            <section className="card">
              <div className="card-h"><p className="t16 fw6">{t.sDest}</p></div>
              <div className="card-b col g4">
                <div className="field">
                  <label className="label" htmlFor="url">{t.url} <span className="err" aria-hidden="true">*</span></label>
                  <input id="url" type="url" inputMode="url" className={'input' + (errs.url ? ' is-error' : '') + (urlLocked ? ' is-disabled' : '')} placeholder="https://" value={f.url} disabled={saving || urlLocked}
                    onChange={(e) => { upd({ url: e.target.value }); setErrs((x) => ({ ...x, url: undefined })); }}
                    onBlur={() => { if (f.url.trim() && !/^[a-z][a-z0-9+.-]*:/i.test(f.url.trim())) setF((x) => ({ ...x, url: normalizeUrl(x.url) })); }}
                    aria-invalid={!!errs.url} aria-describedby="url-h" autoComplete="off" spellCheck={false} />
                  {errs.url && <p className="ferr" id="url-h"><I n="alert" s={12} />{errs.url}</p>}
                </div>
                {urlLocked && <div className="limit"><I n="lock" /><p className="grow t12">{t.urlLock(planName((l) => l.editDestination))}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>}
                <div className="field"><label className="label" htmlFor="ttl">{t.name}</label><input id="ttl" className="input" value={f.title} maxLength={200} placeholder={t.namePh} disabled={saving} onChange={(e) => upd({ title: e.target.value })} /><p className="help">{t.nameHelp}</p></div>
              </div>
            </section>

            {/* короткая ссылка */}
            <section className="card">
              <div className="card-h"><p className="t16 fw6">{t.sShort}</p></div>
              <div className="card-b col g4">
                <div className="grid c3 g3">
                  <div className="field">
                    <label className="label" htmlFor="dom">{t.domain}</label>
                    <select id="dom" className="input select" value={domain} disabled={saving || isEdit} onChange={(e) => setDomain(e.target.value)}>
                      <option value="main">{host}</option>
                      {!isEdit && <option value="own">{t.ownDomain}{L.domains === 0 ? ' · ' + planName((l) => l.domains > 0) : ''}</option>}
                    </select>
                  </div>
                  <div className="field span2">
                    <div className="row between"><label className="label" htmlFor="slug">{t.slug}</label>
                      {!slugLimitHit && !slugLocked && <button type="button" className="btn btn-link t12" disabled={saving} onClick={() => { let s = ''; for (let i = 0; i < 6; i++) s += SLUG_CHARS[Math.floor(Math.random() * SLUG_CHARS.length)]; upd({ slug: s }); checkSlug(s); }}><I n="refresh" s={12} />{t.auto}</button>}
                    </div>
                    <div className={'ig' + (slugBad || errs.slug ? ' is-error' : '') + (slugLimitHit || slugLocked ? ' is-disabled' : '')}>
                      <span className="add mono">{host}/</span>
                      <input id="slug" className="mono" value={f.slug} placeholder={t.slugPh} disabled={saving || slugLimitHit || slugLocked} maxLength={64}
                        onChange={(e) => { const v = e.target.value.trim(); upd({ slug: v }); setErrs((x) => ({ ...x, slug: undefined })); checkSlug(v); }}
                        aria-invalid={slugBad || !!errs.slug} aria-describedby="slug-h" autoComplete="off" spellCheck={false} autoCapitalize="off" />
                      <span className="add r" style={{ background: 'transparent', border: 0 }}>
                        {ss === 'free' ? <I n="check" className="ok" /> : slugBad ? <I n="x-circle" className="err" /> : ss === 'checking' ? <I n="loader" className="spin muted" /> : null}
                      </span>
                    </div>
                    <p className={slugBad || errs.slug ? 'ferr' : ss === 'free' ? 'help ok' : 'help'} id="slug-h">{slugLimitHit ? t.slugLimit(`${fmtNum(U.customSlugsMonth)} / ${fmtNum(L.customSlugsPerMonth ?? 0)}`) : slugLocked ? t.slugLocked : slugMsg}</p>
                  </div>
                </div>
                {domain === 'own' && (L.domains === 0
                  ? <div className="limit"><I n="lock" /><p className="grow">{t.domLock(planName((l) => l.domains > 0))}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>
                  : <div className="limit"><I n="globe" /><p className="grow">{t.domSetup}</p><Link to="/app/domains" className="btn btn-outline btn-sm">{t.domains}</Link></div>)}
                <div className="field"><label className="label" htmlFor="tags">{t.tags}</label>
                  <div className={'input le-tags' + (errs.tags ? ' is-error' : '')} onClick={() => document.getElementById('tags')?.focus()}>
                    {f.tags.map((x) => <span key={x} className="tag">{x}<button type="button" aria-label={t.rmTag + ' ' + x} disabled={saving} onClick={() => upd({ tags: f.tags.filter((y) => y !== x) })}><I n="x" s={12} /></button></span>)}
                    <input id="tags" list="tags-list" placeholder={f.tags.length ? '' : t.tagPh} value={tagInput} maxLength={31} disabled={saving}
                      onChange={(e) => { const v = e.target.value; if (v.endsWith(',')) addTag(v); else { setTagInput(v); setErrs((x) => ({ ...x, tags: undefined })); } }} onKeyDown={onTagKey} onBlur={() => { if (tagInput.trim()) addTag(tagInput); }}
                      aria-describedby={errs.tags ? 'tags-e' : undefined} />
                    <datalist id="tags-list">{allTags.filter((x) => !f.tags.includes(x)).map((x) => <option key={x} value={x} />)}</datalist>
                  </div>
                  {errs.tags && <p className="ferr" id="tags-e"><I n="alert" s={12} />{errs.tags}</p>}
                </div>
              </div>
            </section>

            {/* UTM */}
            <section className="card">
              <div className="card-h"><div className="col g0"><p className="t16 fw6">{t.sUtm}</p><p className="t12 muted">{t.utmSub}</p></div><button type="button" className={'switch' + (urlLocked ? ' le-sw-off' : '')} role="switch" aria-checked={f.utmOn} aria-label={t.sUtm} disabled={saving || urlLocked} onClick={() => upd({ utmOn: !f.utmOn })} /></div>
              {f.utmOn && (
                <div className="card-b col g4">
                  <div className="row g2 wrap"><span className="t12 muted">{t.presets}</span>
                    {PR.map(([label, u], i) => <button type="button" key={label} className={'btn btn-sm ' + (f.preset === i ? 'btn-secondary' : 'btn-outline')} disabled={saving || urlLocked} onClick={() => upd({ utm: { ...u, campaign: f.utm.campaign }, preset: i })}>{label}</button>)}
                  </div>
                  <div className="grid c3 g3">
                    {UTM_KEYS.map((k) => (
                      <div key={k} className="field"><label className="label mono" htmlFor={'utm-' + k} style={{ fontSize: 13 }}>utm_{k}</label>
                        <input id={'utm-' + k} className="input mono" style={{ fontSize: 13 }} value={f.utm[k]} maxLength={200} disabled={saving || urlLocked} placeholder={k === 'source' ? 'instagram' : k === 'medium' ? 'bio' : k === 'campaign' ? 'dekabr-2026' : t.optional}
                          onChange={(e) => upd({ utm: { ...f.utm, [k]: e.target.value }, preset: -1 })} autoComplete="off" spellCheck={false} /></div>
                    ))}
                  </div>
                  <div className="col g1"><span className="t12 muted">{t.finalUrl}</span><div className="codeblock selectable" style={{ whiteSpace: 'normal', wordBreak: 'break-all' }}><span>{base ? normalizeUrl(base) : 'https://…'}</span><span className="acc">{uq}</span></div></div>
                </div>
              )}
            </section>

            {/* ограничения */}
            <section className="card">
              <div className="card-h"><p className="t16 fw6">{t.sLimits}</p></div>
              <div className="card-b col g5">
                {limLocked && <div className="limit"><I n="lock" /><p className="grow">{t.limLock(planName((l) => l.expiryAndPassword))}</p><Link to="/app/billing" className="btn btn-outline btn-sm">{t.plans}</Link></div>}
                <div className="col g3">
                  <div className="row between g4"><div className="col g0"><p className="fw5">{t.expire}</p><p className="t12 muted">{t.expireSub}</p></div><button type="button" className={'switch' + (limLocked ? ' le-sw-off' : '')} role="switch" aria-checked={f.expOn && !limLocked} aria-label={t.expire} disabled={saving || limLocked} onClick={() => { const on = !f.expOn; upd({ expOn: on, expDate: on && !f.expDate ? lastDayOfMonth() : f.expDate }); setErrs((x) => ({ ...x, exp: undefined })); }} /></div>
                  {f.expOn && !limLocked && (
                    <div className="grid c3 g3">
                      <div className="field"><label className="label" htmlFor="ed">{t.date}</label><input id="ed" type="date" className={'input tnum' + (errs.exp ? ' is-error' : '')} min={tashToday()} value={f.expDate} disabled={saving} onChange={(e) => { upd({ expDate: e.target.value }); setErrs((x) => ({ ...x, exp: undefined })); }} aria-invalid={!!errs.exp} aria-describedby={errs.exp ? 'ed-e' : undefined} /></div>
                      <div className="field"><label className="label" htmlFor="et">{t.time}</label><input id="et" type="time" className="input tnum" value={f.expTime} disabled={saving} onChange={(e) => upd({ expTime: e.target.value })} /></div>
                      <div className="field"><span className="label">{t.tz}</span><div className="input is-disabled mono" style={{ fontSize: 13 }}>Asia/Tashkent · UTC+5</div></div>
                      {errs.exp && <p className="ferr spanall" id="ed-e"><I n="alert" s={12} />{errs.exp}</p>}
                    </div>
                  )}
                </div>
                <div className="hr" />
                <div className="col g3">
                  <div className="row between g4"><div className="col g0"><p className="fw5">{t.pw}</p><p className="t12 muted">{t.pwSub}</p></div><button type="button" className={'switch' + (limLocked && !f.pwOn ? ' le-sw-off' : '')} role="switch" aria-checked={f.pwOn} aria-label={t.pw} disabled={saving || (limLocked && !f.pwOn)} onClick={() => { upd({ pwOn: !f.pwOn, pw: '' }); setErrs((x) => ({ ...x, pw: undefined })); }} /></div>
                  {f.pwOn && !limLocked && (
                    <div className="field" style={{ maxWidth: 320 }}><label className="label" htmlFor="pw">{t.pwLabel}</label>
                      <input id="pw" type="password" className={'input' + (errs.pw ? ' is-error' : '')} value={f.pw} maxLength={128} autoComplete="new-password" disabled={saving} placeholder={orig?.hasPassword ? '••••••••' : ''} onChange={(e) => { upd({ pw: e.target.value }); setErrs((x) => ({ ...x, pw: undefined })); }} aria-invalid={!!errs.pw} aria-describedby="pw-h" />
                      {errs.pw ? <p className="ferr" id="pw-h"><I n="alert" s={12} />{errs.pw}</p> : orig?.hasPassword ? <p className="help" id="pw-h">{t.pwKeep}</p> : null}
                    </div>
                  )}
                </div>
                <div className="hr" />
                <div className="col g3">
                  <div className="row between g4"><div className="col g0"><p className="fw5">{orig ? t.qrEdit : t.qr}</p><p className="t12 muted">{qrLimitHit ? t.qrLimit(`${fmtNum(U.qrMonth)} / ${fmtNum(L.qrPerMonth)}`) : t.qrSub}</p></div><button type="button" className={'switch' + (qrLimitHit ? ' le-sw-off' : '')} role="switch" aria-checked={f.qrOn && !qrLimitHit} aria-label={t.qr} disabled={saving || qrLimitHit} onClick={() => upd({ qrOn: !f.qrOn })} /></div>
                  {orig?.qr && !f.qrOn && <p className="help row g1 warn"><I n="warn" s={12} />{t.qrOffWarn}</p>}
                </div>
              </div>
            </section>

            <div className="row g2 between wrap card p4 le-bar">
              <p className="t12 muted dk">{t.saveHint}</p>
              <div className="row g2 m-full">
                <button type="button" className="btn btn-outline grow" onClick={goBack} disabled={saving}>{t.cancel}</button>
                <button type="submit" className="btn btn-primary grow" disabled={saving}>{saving && <I n="loader" className="spin" />}{saving ? t.saving : orig ? t.saveEdit : t.save}</button>
              </div>
            </div>
          </form>

          <aside className="col g4 dk le-aside">
            <div className="card">
              <div className="card-h"><p className="fw6">{t.preview}</p></div>
              <div className="card-b col g4" style={{ alignItems: 'center' }}>
                {f.qrOn && !qrLimitHit && <div className="qrthumb" style={{ background: qrO.bg, border: '1px solid var(--border)' }}><QrCode text={qrText('https://' + shortUrl)} size={176} o={{ ...qrO, frame: false }} /></div>}
                <div className="copyline w100" style={{ paddingRight: 12 }}><span className="v">{shortUrl}</span></div>
                <div className="col g1 w100"><span className="t12 muted">{t.leadsTo}</span><p className="t12 mono" style={{ wordBreak: 'break-all' }}>{finalUrl}</p></div>
                {(f.expOn || f.pwOn) && !limLocked && (
                  <div className="row g2 wrap w100">
                    {f.expOn && f.expDate && <span className="badge b-warn"><I n="clock" s={12} />{t.until} {f.expDate.slice(8, 10)}.{f.expDate.slice(5, 7)}</span>}
                    {f.pwOn && <span className="badge b-info"><I n="lock" s={12} />{t.pwShort}</span>}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      <Modal open={leave} onClose={() => setLeave(false)} label={t.leaveTitle}>
        <div className="dialog-h"><h2 className="t20 fw6">{t.leaveTitle}</h2><p className="muted">{t.leaveText}</p></div>
        <div className="dialog-f"><button type="button" className="btn btn-outline" onClick={() => { setLeave(false); setDirty(false); nav(backTo); }}>{t.leave}</button><button type="button" className="btn btn-primary" onClick={() => setLeave(false)}>{t.stay}</button></div>
      </Modal>
    </main>
  );
}

function lastDayOfMonth(): string {
  const d = tashToday();
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

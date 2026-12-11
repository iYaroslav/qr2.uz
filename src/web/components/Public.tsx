// Публичная шапка и подвал (Main/Pricing/Legal), FAQ-аккордеон и диалог жалобы на ссылку.
// Разметка и классы — из prototype/Main.dc.html и Pricing.dc.html.
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { I, Logo, Modal } from './ui';
import { usePrefs, useT, type Lang, type ThemePref } from '../lib/prefs';
import { useAuth } from '../lib/auth';
import { api, ApiErr, type AppConfig, type PlanId } from '../lib/api';
import { fmtNum } from '../lib/format';
import { errText } from '../lib/errors';
import { toast, Toasts } from '../lib/toast';

const TH = {
  ru: { navLabel: 'Основная навигация', navPricing: 'Тарифы', navFaq: 'Вопросы', login: 'Войти', start: 'Начать бесплатно', cabinet: 'В кабинет', langCode: 'RU', langAria: 'Язык интерфейса', themeAria: 'Тема', light: 'Светлая', dark: 'Тёмная', system: 'Авто', startShort: 'Начать' },
  uz: { navLabel: 'Asosiy navigatsiya', navPricing: 'Tariflar', navFaq: 'Savollar', login: 'Kirish', start: 'Bepul boshlash', cabinet: 'Kabinetga', langCode: 'UZ', langAria: 'Interfeys tili', themeAria: 'Mavzu', light: 'Yorug‘', dark: 'Qorong‘i', system: 'Avto', startShort: 'Boshlash' },
};

/** Прокрутка: к якорю (#api, #faq) или наверх при смене страницы. */
function useScrollOnNav() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el) { el.scrollIntoView(); return; }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
}

/** Выбор темы: светлая / тёмная / авто (как в системе). */
/** labels — с подписями (в настройках), без них — компактные иконки (шапка). */
export function ThemeSeg({ labels = false }: { labels?: boolean } = {}) {
  const { theme, setTheme } = usePrefs();
  const t = useT(TH);
  const items: [ThemePref, string, string][] = [['light', 'sun', t.light], ['dark', 'moon', t.dark], ['system', 'monitor', t.system]];
  return (
    <div className={labels ? 'seg' : 'seg seg-theme'} role="group" aria-label={t.themeAria}>
      {items.map(([k, icon, l]) => <button key={k} type="button" className={theme === k ? 'is-on' : ''} aria-pressed={theme === k} aria-label={labels ? undefined : l} title={labels ? undefined : l} onClick={() => setTheme(k)}><I n={icon} />{labels ? l : null}</button>)}
    </div>
  );
}

/** Переключатели языка и темы — кнопки из шапки прототипа. */
export function LangThemeButtons() {
  const { toggleLang } = usePrefs();
  const t = useT(TH);
  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm tap" onClick={toggleLang} aria-label={t.langAria}><I n="langs" /><span className="mono">{t.langCode}</span></button>
      <ThemeSeg />
    </>
  );
}

export function PublicHeader({ active }: { active?: 'pricing' }) {
  const t = useT(TH);
  const { me } = useAuth();
  const { pathname } = useLocation();
  useScrollOnNav();
  const onMain = pathname === '/';
  return (
    <header className="pub-h">
      <div className="container row g4">
        <Logo />
        <nav className="row g1 dk" aria-label={t.navLabel}>
          <Link to="/pricing" className={'btn btn-ghost btn-sm' + (active === 'pricing' ? ' is-active' : '')} aria-current={active === 'pricing' ? 'page' : undefined}>{t.navPricing}</Link>
          <Link to="/#api" className="btn btn-ghost btn-sm">API</Link>
          {(onMain || active !== 'pricing') && <Link to="/#faq" className="btn btn-ghost btn-sm">{t.navFaq}</Link>}
        </nav>
        <div className="row g1 mla">
          <LangThemeButtons />
          {me ? (
            <Link to="/app" className="btn btn-primary btn-sm">{t.cabinet}<I n="arrow-r" /></Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm dk">{t.login}</Link>
              <Link to="/signup" className="btn btn-primary btn-sm"><span className="dk">{t.start}</span><span className="mb">{t.startShort}</span></Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

const TF = {
  ru: { navPricing: 'Тарифы', footAbout: 'Короткие ссылки и QR-коды для бизнеса в Узбекистане.', product: 'Продукт', features: 'Возможности', docs: 'Документы', contacts: 'Контакты', offer: 'Публичная оферта', privacy: 'Политика конфиденциальности', abuse: 'Пожаловаться на ссылку', rights: 'Все права защищены', langAria: 'Язык интерфейса' },
  uz: { navPricing: 'Tariflar', footAbout: 'O‘zbekistondagi biznes uchun qisqa havolalar va QR-kodlar.', product: 'Mahsulot', features: 'Imkoniyatlar', docs: 'Hujjatlar', contacts: 'Aloqa', offer: 'Ommaviy oferta', privacy: 'Maxfiylik siyosati', abuse: 'Havola ustidan shikoyat', rights: 'Barcha huquqlar himoyalangan', langAria: 'Interfeys tili' },
};

export function PublicFooter() {
  const t = useT(TF);
  const { lang, setLang } = usePrefs();
  const [report, setReport] = useState(false);
  return (
    <footer style={{ padding: '48px 0 32px', background: 'var(--background)' }}>
      <div className="container col g8">
        <div className="grid c4 g8">
          <div className="col g3">
            <Logo to={null} />
            <p className="muted t12">{t.footAbout}</p>
            <span className="chip-tasix" style={{ alignSelf: 'flex-start' }}><I n="network" />TAS-IX</span>
          </div>
          <div className="col g2"><p className="label">{t.product}</p><Link to="/pricing" className="muted">{t.navPricing}</Link><Link to="/#api" className="muted">{t.features}</Link><Link to="/#faq" className="muted">FAQ</Link></div>
          <div className="col g2">
            <p className="label">{t.docs}</p>
            <Link to="/terms" className="muted">{t.offer}</Link>
            <Link to="/privacy" className="muted">{t.privacy}</Link>
            <a href="#report" className="muted" role="button" onClick={(e) => { e.preventDefault(); setReport(true); }}>{t.abuse}</a>
          </div>
          <div className="col g2"><p className="label">{t.contacts}</p><a href="mailto:support@qr2.uz" className="muted">support@qr2.uz</a></div>
        </div>
        <div className="hr" />
        <div className="row between wrap g4">
          <p className="t12 muted">© 2026 QR2.uz · {t.rights}</p>
          <div className="seg" role="group" aria-label={t.langAria}>
            <button type="button" className={lang === 'ru' ? 'is-on' : ''} onClick={() => setLang('ru')}>Русский</button>
            <button type="button" className={lang === 'uz' ? 'is-on' : ''} onClick={() => setLang('uz')}>O‘zbekcha</button>
          </div>
        </div>
      </div>
      <ReportDialog open={report} onClose={() => setReport(false)} />
      <Toasts />
    </footer>
  );
}

/** FAQ-аккордеон (.faq-q), первый вопрос раскрыт — как в прототипе. */
export function Faq({ items }: { items: [string, string][] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="span2 col g0">
      {items.map(([q, a], i) => (
        <div key={i}>
          <button type="button" className="faq-q" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            <span>{q}</span><I n={open === i ? 'chev-u' : 'chev-d'} className="muted" />
          </button>
          {open === i && <p className="muted" style={{ padding: '12px 0 20px', maxWidth: 640 }}>{a}</p>}
        </div>
      ))}
    </div>
  );
}

const REASONS = ['phishing', 'malware', 'spam', 'illegal', 'other'] as const;
type Reason = (typeof REASONS)[number];

const TR = {
  ru: {
    title: 'Пожаловаться на ссылку', sub: 'Мы проверим ссылку и заблокируем её, если она нарушает правила сервиса.',
    link: 'Короткая ссылка', linkErr: 'Вставьте короткую ссылку QR2.uz', reason: 'Причина', text: 'Подробности', optional: 'необязательно',
    textPh: 'Что не так с этой ссылкой', cancel: 'Отмена', send: 'Отправить жалобу', sent: 'Жалоба отправлена', sentSub: 'Спасибо — мы проверим ссылку.',
    reasons: { phishing: 'Фишинг, кража данных', malware: 'Вредоносное ПО', spam: 'Спам', illegal: 'Незаконный контент', other: 'Другое' } as Record<Reason, string>,
  },
  uz: {
    title: 'Havola ustidan shikoyat', sub: 'Havolani tekshiramiz va u servis qoidalarini buzsa, bloklaymiz.',
    link: 'Qisqa havola', linkErr: 'QR2.uz qisqa havolasini kiriting', reason: 'Sabab', text: 'Tafsilotlar', optional: 'ixtiyoriy',
    textPh: 'Bu havolada nima noto‘g‘ri', cancel: 'Bekor qilish', send: 'Shikoyat yuborish', sent: 'Shikoyat yuborildi', sentSub: 'Rahmat — havolani tekshiramiz.',
    reasons: { phishing: 'Fishing, ma’lumot o‘g‘irlash', malware: 'Zararli dastur', spam: 'Spam', illegal: 'Noqonuniy kontent', other: 'Boshqa' } as Record<Reason, string>,
  },
};

/** «qr2.uz/abc», «https://qr2.uz/abc?qr» или просто «abc» → «abc». */
function slugFrom(input: string): string {
  const s = input.trim().replace(/^https?:\/\//i, '').replace(/^(www\.)?qr2\.uz\//i, '');
  return s.split(/[?#]/)[0].replace(/\/+$/, '');
}

/** Жалоба → POST /api/report. slug задан — поле ссылки не показываем. */
export function ReportDialog({ open, onClose, slug }: { open: boolean; onClose(): void; slug?: string }) {
  const t = useT(TR);
  const { lang } = usePrefs();
  const [link, setLink] = useState('');
  const [reason, setReason] = useState<Reason>('phishing');
  const [text, setText] = useState('');
  const [linkErr, setLinkErr] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setLink(''); setReason('phishing'); setText(''); setLinkErr(false); }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const s = slug ?? slugFrom(link);
    if (!s || s.length > 80 || (s.includes('/') && !s.startsWith('b/'))) { setLinkErr(true); return; }
    setBusy(true);
    try {
      await api.post('/report', { slug: s, reason, text: text.trim() });
      toast(t.sent, { sub: t.sentSub });
      onClose();
    } catch (err) {
      console.error('report failed', err);
      if (err instanceof ApiErr && err.code === 'report_invalid') setLinkErr(true);
      else toast(errText(err, lang), { kind: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t.title} sub={t.sub}>
      <form onSubmit={submit} noValidate>
        <div className="dialog-b col g4">
          {slug === undefined && (
            <div className="field">
              <label className="label" htmlFor="rp-link">{t.link}</label>
              <div className={'ig' + (linkErr ? ' is-error' : '')}>
                <span className="add mono">qr2.uz/</span>
                <input id="rp-link" className="mono" value={link} onChange={(e) => { setLink(e.target.value); setLinkErr(false); }} placeholder="abc12" autoComplete="off" aria-invalid={linkErr} aria-describedby={linkErr ? 'rp-link-e' : undefined} />
              </div>
              {linkErr && <p className="ferr" id="rp-link-e"><I n="alert" s={12} />{t.linkErr}</p>}
            </div>
          )}
          <div className="field">
            <label className="label" htmlFor="rp-reason">{t.reason}</label>
            <select id="rp-reason" className="input select" value={reason} onChange={(e) => setReason(e.target.value as Reason)}>
              {REASONS.map((r) => <option key={r} value={r}>{t.reasons[r]}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="rp-text">{t.text} <span className="muted fw4">· {t.optional}</span></label>
            <textarea id="rp-text" className="input textarea" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={t.textPh} />
          </div>
        </div>
        <div className="dialog-f">
          <button type="button" className="btn btn-outline" onClick={onClose}>{t.cancel}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <I n="loader" className="spin" />}{t.send}</button>
        </div>
      </form>
    </Modal>
  );
}

// ── тарифы: тексты карточек и таблицы сравнения строятся из лимитов /api/config ──────────
export type PlanInfo = AppConfig['plans'][number];

export const PLAN_TITLE: Record<PlanId, [string, string]> = { free: ['Бесплатный', 'Bepul'], start: ['Старт', 'Start'], business: ['Бизнес', 'Biznes'], pro: ['Про', 'Pro'] };
export const REC_PLAN: PlanId = 'business';

function plural(n: number, f: [string, string, string]): string {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return f[2];
  if (b > 1 && b < 5) return f[1];
  if (b === 1) return f[0];
  return f[2];
}

/** 7 → «7 дней», 365 → «1 год», 730 → «2 года» (uz: «7 kun», «1 yil»). */
export function periodText(days: number, lang: Lang): string {
  if (days >= 365) {
    const y = Math.round(days / 365);
    return lang === 'ru' ? `${y} ${plural(y, ['год', 'года', 'лет'])}` : `${y} yil`;
  }
  return lang === 'ru' ? `${days} ${plural(days, ['день', 'дня', 'дней'])}` : `${days} kun`;
}

const linksText = (n: number, lang: Lang) => (lang === 'ru' ? `${fmtNum(n)} ${plural(n, ['ссылка', 'ссылки', 'ссылок'])} в месяц` : `oyiga ${fmtNum(n)} ta havola`);
const histText = (d: number, lang: Lang) => (lang === 'ru' ? `Статистика за ${periodText(d, lang)}` : `${periodText(d, lang)}lik statistika`);

/** Пункты карточки тарифа: short — 3 пункта (лендинг), иначе 4 (страница тарифов). */
export function planItems(p: PlanInfo, lang: Lang, short: boolean): string[] {
  const l = p.limits, ru = lang === 'ru';
  const links = linksText(l.linksPerMonth, lang), hist = histText(l.historyDays, lang);
  switch (p.id) {
    case 'free':
      return short ? [links, hist, ru ? 'QR-коды в PNG' : 'PNG QR-kodlar']
        : [links, hist, ru ? `${l.qrPerMonth} QR-кодов в месяц, PNG` : `oyiga ${l.qrPerMonth} ta QR-kod, PNG`, ru ? `${l.bioPages} страница link-in-bio` : `${l.bioPages} ta link-in-bio sahifa`];
    case 'start':
      return short ? [links, hist, ru ? 'Пароль, срок жизни, свои слаги' : 'Parol, muddat, o‘z slaglari']
        : [links, hist, ru ? 'Пароль, срок жизни, UTM-метки' : 'Parol, muddat, UTM-teglar', ru ? 'QR в SVG с логотипом' : 'Logotipli SVG QR'];
    case 'business':
      return short ? [links, ru ? `Свой домен, команда до ${l.team}` : `O‘z domeni, ${l.team} kishilik jamoa`, hist]
        : [links, hist + (ru ? ', экспорт CSV' : ', CSV eksport'), ru ? 'Свой домен' : 'O‘z domeningiz', ru ? `Команда до ${l.team} человек` : `${l.team} kishilik jamoa`];
    case 'pro':
      return short ? [links, ru ? `API, ${l.domains} доменов` : `API, ${l.domains} ta domen`, hist]
        : [links, hist, ru ? `API, ${l.domains} доменов` : `API, ${l.domains} ta domen`, ru ? `Команда до ${l.team}, оплата по счёту` : `${l.team} kishilik jamoa, hisobvaraq bo‘yicha to‘lov`];
  }
}

/** Ячейка сравнения: true — галочка, false — прочерк, строка — текст. */
export type Cell = boolean | string;

export function compareRows(plans: PlanInfo[], lang: Lang): { f: string; cells: Cell[] }[] {
  const ru = lang === 'ru';
  const unl = ru ? 'Без ограничений' : 'Cheklovsiz';
  const num = (v: number | null) => (v === null ? unl : fmtNum(v));
  const row = (f: string, get: (p: PlanInfo) => Cell) => ({ f, cells: plans.map(get) });
  return [
    row(ru ? 'Новых ссылок в месяц' : 'Oyiga yangi havolalar', (p) => num(p.limits.linksPerMonth)),
    row(ru ? 'Свои слаги' : 'O‘z slaglari', (p) => (p.limits.customSlugsPerMonth === null ? unl : (ru ? `${p.limits.customSlugsPerMonth} в месяц` : `oyiga ${p.limits.customSlugsPerMonth} ta`))),
    row(ru ? 'QR-кодов в месяц' : 'Oyiga QR-kodlar', (p) => num(p.limits.qrPerMonth)),
    row(ru ? 'История статистики' : 'Statistika tarixi', (p) => periodText(p.limits.historyDays, lang)),
    row(ru ? 'Все регионы Узбекистана' : 'O‘zbekistonning barcha hududlari', (p) => (p.limits.regionsTop === null ? true : (ru ? `Топ-${p.limits.regionsTop}` : `Top-${p.limits.regionsTop}`))),
    row(ru ? 'UTM-билдер' : 'UTM-quruvchi', () => true),
    row(ru ? 'Смена адреса после печати QR' : 'QR chop etilgandan keyin manzilni o‘zgartirish', (p) => p.limits.editDestination),
    row(ru ? 'Пароль и срок жизни ссылки' : 'Parol va havola muddati', (p) => p.limits.expiryAndPassword),
    row(ru ? 'QR в SVG, логотип, рамки' : 'SVG QR, logotip, ramkalar', (p) => p.limits.qrLogoAndSvg),
    row(ru ? 'Теги' : 'Teglar', (p) => num(p.limits.tags)),
    row(ru ? 'Страницы link-in-bio' : 'Link-in-bio sahifalar', (p) => fmtNum(p.limits.bioPages)),
    row(ru ? 'Свой домен' : 'O‘z domeni', (p) => (p.limits.domains ? fmtNum(p.limits.domains) : false)),
    row(ru ? 'Команда' : 'Jamoa', (p) => (p.limits.team > 1 ? (ru ? `До ${p.limits.team}` : `${p.limits.team} tagacha`) : '1')),
    row(ru ? 'Экспорт CSV' : 'CSV eksport', (p) => p.limits.csvExport),
    row(ru ? 'Импорт из CSV' : 'CSV’dan import', (p) => (p.limits.csvImport ? (ru ? `${fmtNum(p.limits.csvImport)} строк` : `${fmtNum(p.limits.csvImport)} qator`) : false)),
    row(ru ? 'API, запросов в месяц' : 'API, oyiga so‘rovlar', (p) => (p.limits.api ? fmtNum(p.limits.api) : false)),
    row(ru ? 'Оплата по счёту для юрлиц' : 'Yuridik shaxslar uchun hisobvaraq bo‘yicha to‘lov', (p) => p.id === 'business' || p.id === 'pro'),
  ];
}

/** Заголовок вкладки браузера. */
export function useTitle(title: string) {
  useEffect(() => { document.title = title; }, [title]);
}

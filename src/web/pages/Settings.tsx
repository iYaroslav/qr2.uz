// Настройки — порт prototype/Settings.dc.html. Данные: GET/PATCH /api/me, POST /api/me/password, GET /api/me/sessions,
// POST /api/me/sessions/revoke-others, DELETE /api/me; способы входа — GET /api/me/identities,
// POST /api/me/identities/email, DELETE /api/me/identities/:id, привязка Google/Telegram — /api/auth/<p>/start?link=1. Команда, API-ключи, уведомления и реквизиты в API ещё нет —
// там честные состояния «доступно на тарифе» / «скоро».
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { usePrefs, useT, type Lang, type ThemePref } from '../lib/prefs';
import { startExternal, useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type AuthProvider, type Identity, type Me } from '../lib/api';
import { useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtDate, fmtDateTime, fmtNum, fmtPhone, userLabel } from '../lib/format';
import { I, Modal } from '../components/ui';
import { Avatar } from '../components/Avatar';
import { TwoFactor } from './TwoFactor';
import { Soon, SoonBadge, firstPlanWhere, initials, planName, plural } from './account-common';

const T = {
  ru: {
    title: 'Настройки', profile: 'Профиль', security: 'Безопасность', team: 'Команда', api: 'API-ключи', notify: 'Уведомления', legal: 'Реквизиты',
    since: (d: string) => `В QR2.uz с ${d}`, name: 'Имя и фамилия', phone: 'Телефон', phoneHelp: 'Номер — логин для входа. Сменить его можно через поддержку.', email: 'Email', emailHelp: 'Для чеков и важных уведомлений', company: 'Компания', companyPh: 'Название бизнеса',
    methods: 'Способы входа', methodsSub: 'Как вы входите в QR2.uz. Последний способ отвязать нельзя.', link: 'Привязать', unlink: 'Отвязать', notLinked: 'Не привязан',
    pPhone: 'Телефон и пароль', pGoogle: 'Google', pTelegram: 'Telegram', pEmail: 'Ссылка на почту', lastMethod: 'Это единственный способ входа',
    unlinkQ: (p: string) => `Отвязать «${p}»?`, unlinkText: 'Войти этим способом больше не получится, пока вы не привяжете его снова.', unlinkPhone: 'Вход по номеру и паролю перестанет работать, пароль будет удалён.', unlinked: 'Способ входа отвязан',
    linkEmailT: 'Привязать почту', linkEmailSub: 'Отправим ссылку — откройте её, и почта станет способом входа.', sendLink: 'Отправить ссылку', emailSent: (e: string) => `Письмо отправлено на ${e}`, emailSentSub: 'Откройте ссылку из письма в течение 15 минут',
    linkedOk: (p: string) => `${p}: способ входа привязан`, methodsErr: 'Не удалось загрузить способы входа', noPhone: 'Телефон не привязан', lang: 'Язык интерфейса', themeL: 'Тема', light: 'Светлая', dark: 'Тёмная', system: 'Как в системе',
    save: 'Сохранить', saved: 'Изменения сохранены',
    pwTitle: 'Пароль', pwSub: 'Для входа по номеру телефона', pwNone: 'Пароль не задан: вы входите через Google, Telegram или ссылку на почту. Способы входа — во вкладке «Профиль».', pwCur: 'Текущий пароль', pwNew: 'Новый пароль', pwRep: 'Повторите новый пароль', pwHelp: 'Не короче 8 символов', pwMismatch: 'Пароли не совпадают', pwBtn: 'Сменить пароль', pwDone: 'Пароль изменён', pwDoneSub: 'На других устройствах нужно войти заново',
    show: 'Показать пароль', hide: 'Скрыть пароль',
    sessions: 'Активные сеансы', sessionsSub: 'Устройства, где выполнен вход', logoutAll: 'Выйти со всех устройств', thisDevice: 'Это устройство', signedIn: (d: string) => `Вход ${d}`,
    sessErr: 'Не удалось загрузить сеансы', retry: 'Повторить',
    delAcc: 'Удалить аккаунт', delAccText: 'Ссылки, QR-коды и статистика удаляются сразу и безвозвратно. Счета и сведения о платежах хранятся 5 лет — этого требует законодательство о бухгалтерском учёте.',
    logoutAllQ: 'Выйти со всех устройств?', logoutAllText: 'Сеансы на других устройствах завершатся. На этом устройстве вы останетесь в кабинете.', loggedOut: 'Остальные сеансы завершены', cancel: 'Отмена',
    delAccQ: 'Удалить аккаунт и все данные?', delAccLong: (n: number) => `Будут удалены ${fmtNum(n)} ${plural(n, 'ссылка', 'ссылки', 'ссылок')}, их QR-коды и вся статистика. Короткие ссылки перестанут работать. Восстановить данные будет нельзя.`,
    typeDelete: 'Для подтверждения введите', delWord: 'удалить', delPw: 'Пароль от аккаунта', deleted: 'Аккаунт удалён',
    teamLock: (p: string) => `Команда доступна на тарифе «${p}»`, teamLockText: (n: number) => `Сейчас в пространстве только вы. На тарифе — до ${n} участников с ролями.`, toPlan: (p: string) => `Перейти на «${p}»`,
    members: 'Участники', invite: 'Пригласить участника', member: 'Участник', role: 'Роль', status: 'Статус', rOwner: 'Владелец', rAdmin: 'Админ', rEditor: 'Редактор', rViewer: 'Читатель', active: 'Активен',
    dAdmin: 'всё, кроме оплаты и удаления пространства', dEditor: 'создаёт и меняет ссылки, QR и страницы', dViewer: 'только просмотр статистики',
    teamCount: (n: number, max: number, p: string) => max > 1 ? `${n} из ${max} на тарифе «${p}»` : `${n} участник`, teamSoon: 'Приглашение участников появится в ближайшем обновлении — лимит тарифа уже учтён.',
    apiLock: (p: string) => `API доступен на тарифе «${p}»`, apiLockText: 'Создавайте ссылки и выгружайте статистику из 1С, CRM или своего сайта.',
    keys: 'Ключи', newKeyBtn: 'Создать ключ', noKeys: 'Ключей пока нет', apiSoon: 'Выпуск API-ключей появится в ближайшем обновлении. Лимит вашего тарифа — ', apiPerDay: ' запросов в сутки.',
    notifyT: 'Уведомления в Telegram и на почту', notifyX: 'Лимиты тарифа, окончание оплаченного периода, платежи и еженедельный отчёт. Настройка появится, когда подключим отправку.',
    legalT: 'Реквизиты юрлица', legalX: 'Название, ИНН, банк и адрес для счетов и актов. Появятся вместе с оплатой по счёту для юрлиц и ИП.',
    os: { windows: 'Windows', macos: 'macOS', ios: 'iOS', android: 'Android', linux: 'Linux', chromeos: 'ChromeOS', other: 'Другая ОС' } as Record<string, string>,
    browser: { other: 'Браузер' } as Record<string, string>,
  },
  uz: {
    title: 'Sozlamalar', profile: 'Profil', security: 'Xavfsizlik', team: 'Jamoa', api: 'API kalitlar', notify: 'Bildirishnomalar', legal: 'Rekvizitlar',
    since: (d: string) => `${d} dan beri QR2.uz’da`, name: 'Ism va familiya', phone: 'Telefon', phoneHelp: 'Raqam — kirish uchun login. Uni yordam xizmati orqali o‘zgartirish mumkin.', email: 'Email', emailHelp: 'Cheklar va muhim bildirishnomalar uchun', company: 'Kompaniya', companyPh: 'Biznes nomi',
    methods: 'Kirish usullari', methodsSub: 'QR2.uz’ga qanday kirasiz. Oxirgi usulni uzib bo‘lmaydi.', link: 'Ulash', unlink: 'Uzish', notLinked: 'Ulanmagan',
    pPhone: 'Telefon va parol', pGoogle: 'Google', pTelegram: 'Telegram', pEmail: 'Pochtaga havola', lastMethod: 'Bu yagona kirish usuli',
    unlinkQ: (p: string) => `«${p}» uzilsinmi?`, unlinkText: 'Qayta ulamaguningizcha bu usul bilan kira olmaysiz.', unlinkPhone: 'Raqam va parol orqali kirish ishlamay qoladi, parol o‘chiriladi.', unlinked: 'Kirish usuli uzildi',
    linkEmailT: 'Pochtani ulash', linkEmailSub: 'Havola yuboramiz — uni oching, pochta kirish usuliga aylanadi.', sendLink: 'Havolani yuborish', emailSent: (e: string) => `Xat ${e} manziliga yuborildi`, emailSentSub: 'Xatdagi havolani 15 daqiqa ichida oching',
    linkedOk: (p: string) => `${p}: kirish usuli ulandi`, methodsErr: 'Kirish usullarini yuklab bo‘lmadi', noPhone: 'Telefon ulanmagan', lang: 'Interfeys tili', themeL: 'Mavzu', light: 'Yorug‘', dark: 'Qorong‘i', system: 'Tizimdagidek',
    save: 'Saqlash', saved: 'O‘zgarishlar saqlandi',
    pwTitle: 'Parol', pwSub: 'Telefon raqami orqali kirish uchun', pwNone: 'Parol o‘rnatilmagan: siz Google, Telegram yoki pochtaga havola orqali kirasiz. Kirish usullari — «Profil» bo‘limida.', pwCur: 'Joriy parol', pwNew: 'Yangi parol', pwRep: 'Yangi parolni takrorlang', pwHelp: 'Kamida 8 ta belgi', pwMismatch: 'Parollar mos kelmadi', pwBtn: 'Parolni o‘zgartirish', pwDone: 'Parol o‘zgartirildi', pwDoneSub: 'Boshqa qurilmalarda qayta kirish kerak',
    show: 'Parolni ko‘rsatish', hide: 'Parolni yashirish',
    sessions: 'Faol seanslar', sessionsSub: 'Kirish amalga oshirilgan qurilmalar', logoutAll: 'Barcha qurilmalardan chiqish', thisDevice: 'Shu qurilma', signedIn: (d: string) => `Kirish: ${d}`,
    sessErr: 'Seanslarni yuklab bo‘lmadi', retry: 'Qayta urinish',
    delAcc: 'Akkauntni o‘chirish', delAccText: 'Havolalar, QR-kodlar va statistika darhol va qaytarib bo‘lmas qilib o‘chiriladi. Hisobvaraqlar va to‘lovlar to‘g‘risidagi ma’lumotlar 5 yil saqlanadi — buni buxgalteriya hisobi to‘g‘risidagi qonunchilik talab qiladi.',
    logoutAllQ: 'Barcha qurilmalardan chiqasizmi?', logoutAllText: 'Boshqa qurilmalardagi seanslar tugatiladi. Bu qurilmada kabinetda qolasiz.', loggedOut: 'Boshqa seanslar tugatildi', cancel: 'Bekor qilish',
    delAccQ: 'Akkaunt va barcha ma’lumotlarni o‘chirasizmi?', delAccLong: (n: number) => `${fmtNum(n)} ta havola, ularning QR-kodlari va butun statistika o‘chiriladi. Qisqa havolalar ishlamay qoladi. Ma’lumotlarni tiklab bo‘lmaydi.`,
    typeDelete: 'Tasdiqlash uchun kiriting:', delWord: 'o‘chirish', delPw: 'Akkaunt paroli', deleted: 'Akkaunt o‘chirildi',
    teamLock: (p: string) => `Jamoa «${p}» tarifida mavjud`, teamLockText: (n: number) => `Hozir maydonda faqat siz. Tarifda — rollar bilan ${n} tagacha a’zo.`, toPlan: (p: string) => `«${p}»ga o‘tish`,
    members: 'A’zolar', invite: 'A’zoni taklif qilish', member: 'A’zo', role: 'Rol', status: 'Holat', rOwner: 'Egasi', rAdmin: 'Admin', rEditor: 'Muharrir', rViewer: 'Kuzatuvchi', active: 'Faol',
    dAdmin: 'to‘lov va maydonni o‘chirishdan tashqari hammasi', dEditor: 'havola, QR va sahifalarni yaratadi va o‘zgartiradi', dViewer: 'faqat statistikani ko‘rish',
    teamCount: (n: number, max: number, p: string) => max > 1 ? `«${p}» tarifida ${max} tadan ${n}` : `${n} a’zo`, teamSoon: 'A’zolarni taklif qilish yaqin yangilanishda paydo bo‘ladi — tarif limiti allaqachon hisobga olingan.',
    apiLock: (p: string) => `API «${p}» tarifida mavjud`, apiLockText: '1C, CRM yoki saytingizdan havolalar yarating va statistikani yuklab oling.',
    keys: 'Kalitlar', newKeyBtn: 'Kalit yaratish', noKeys: 'Hozircha kalitlar yo‘q', apiSoon: 'API kalitlarini chiqarish yaqin yangilanishda paydo bo‘ladi. Tarifingiz limiti — sutkasiga ', apiPerDay: ' so‘rov.',
    notifyT: 'Telegram va pochtaga bildirishnomalar', notifyX: 'Tarif limitlari, to‘langan davr tugashi, to‘lovlar va haftalik hisobot. Yuborishni ulaganimizdan so‘ng sozlash mumkin bo‘ladi.',
    legalT: 'Yuridik shaxs rekvizitlari', legalX: 'Hisobvaraqlar va dalolatnomalar uchun nom, STIR, bank va manzil. Yuridik shaxslar va YaTT uchun hisobvaraq bo‘yicha to‘lov bilan birga paydo bo‘ladi.',
    os: { windows: 'Windows', macos: 'macOS', ios: 'iOS', android: 'Android', linux: 'Linux', chromeos: 'ChromeOS', other: 'Boshqa OT' } as Record<string, string>,
    browser: { other: 'Brauzer' } as Record<string, string>,
  },
};
type TT = typeof T.ru;

const BROWSERS: Record<string, string> = { chrome: 'Chrome', safari: 'Safari', firefox: 'Firefox', edge: 'Edge', opera: 'Opera', yandex: 'Яндекс Браузер', samsung: 'Samsung Internet', telegram: 'Telegram', instagram: 'Instagram', facebook: 'Facebook' };
const TABS = ['profile', 'security', 'team', 'api', 'notify', 'legal'] as const;
type Tab = (typeof TABS)[number];
const TAB_ICON: Record<Tab, string> = { profile: 'user', security: 'lock', team: 'users', api: 'key', notify: 'bell', legal: 'building' };

function PwInput({ id, value, onChange, label, t, invalid, auto }: { id: string; value: string; onChange(v: string): void; label: string; t: TT; invalid?: boolean; auto: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className={'ig' + (invalid ? ' is-error' : '')}>
        <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={auto} aria-invalid={invalid || undefined} />
        <button type="button" className="btn btn-ghost btn-icon btn-sm tap acc-eye" onClick={() => setShow(!show)} aria-label={show ? t.hide : t.show} aria-pressed={show}><I n={show ? 'eye-off' : 'eye'} /></button>
      </div>
    </div>
  );
}

function Profile({ t }: { t: TT }) {
  const me = useMe();
  const { setMe } = useAuth();
  const { lang, setLang, theme, setTheme } = usePrefs();
  const [name, setName] = useState(me.user.name);
  const [email, setEmail] = useState(me.user.email ?? '');
  const [company, setCompany] = useState(me.user.company);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field: 'email' | 'form'; text: string } | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      setMe(await api.patch<Me>('/me', { name, email, company }));
      toast(t.saved);
    } catch (x) {
      console.error('save profile', x);
      const code = x instanceof ApiErr ? x.code : '';
      setErr({ field: code.startsWith('email') ? 'email' : 'form', text: errText(x, lang) });
    } finally {
      setBusy(false);
    }
  };
  const pickLang = (l: Lang) => {
    if (l === lang) return;
    setLang(l);
    api.patch<Me>('/me', { lang: l }).then(setMe, (x) => { console.error('save lang', x); toast(errText(x, l), { kind: 'err' }); });
  };
  const TH: [ThemePref, string, string][] = [['light', 'sun', t.light], ['dark', 'moon', t.dark], ['system', 'monitor', t.system]];
  return (
    <div className="col g4" style={{ maxWidth: 760 }}>
    <form className="card" onSubmit={save} noValidate>
      <div className="card-b col g5">
        <div className="row g4">
          <Avatar className="lg" style={{ width: 64, height: 64, fontSize: 22 }} src={me.user.avatar}>{initials(name || me.user.name, me.user.phone ? me.user.phone.slice(-2) : (me.user.email || '?').slice(0, 1).toUpperCase())}</Avatar>
          <div className="col g1 minw0"><p className="t16 fw6 trunc">{name || userLabel(me.user)}</p><p className="t12 muted">{t.since(fmtDate(me.user.createdAt))}</p></div>
        </div>
        <div className="grid c2 g4">
          <div className="field"><label className="label" htmlFor="st-name">{t.name}</label><input id="st-name" className="input" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label className="label" htmlFor="st-phone">{t.phone}</label><input id="st-phone" className="input mono acc-ro" value={fmtPhone(me.user.phone)} placeholder={t.noPhone} readOnly aria-describedby={me.user.phone ? 'st-phone-h' : undefined} />{me.user.phone && <p className="help" id="st-phone-h">{t.phoneHelp}</p>}</div>
          <div className="field">
            <label className="label" htmlFor="st-email">{t.email}</label>
            <input id="st-email" type="email" className={'input' + (err?.field === 'email' ? ' is-error' : '')} value={email} maxLength={200} autoComplete="email" placeholder="name@company.uz"
              onChange={(e) => { setEmail(e.target.value); if (err?.field === 'email') setErr(null); }} aria-invalid={err?.field === 'email' || undefined} aria-describedby="st-email-h" />
            {err?.field === 'email' ? <p className="ferr" id="st-email-h"><I n="alert" s={12} />{err.text}</p> : <p className="help" id="st-email-h">{t.emailHelp}</p>}
          </div>
          <div className="field"><label className="label" htmlFor="st-co">{t.company}</label><input id="st-co" className="input" value={company} maxLength={120} autoComplete="organization" placeholder={t.companyPh} onChange={(e) => setCompany(e.target.value)} /></div>
        </div>
        <div className="hr" />
        <div className="col g4">
          <div className="field"><span className="label">{t.lang}</span>
            <div className="seg" role="group" aria-label={t.lang} style={{ alignSelf: 'flex-start' }}>
              <button type="button" className={lang === 'ru' ? 'is-on' : ''} aria-pressed={lang === 'ru'} onClick={() => pickLang('ru')}>Русский</button>
              <button type="button" className={lang === 'uz' ? 'is-on' : ''} aria-pressed={lang === 'uz'} onClick={() => pickLang('uz')}>O‘zbekcha</button>
            </div>
          </div>
          <div className="field"><span className="label">{t.themeL}</span>
            <div className="seg" role="group" aria-label={t.themeL} style={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }}>
              {TH.map(([k, icon, l]) => <button key={k} type="button" className={theme === k ? 'is-on' : ''} aria-pressed={theme === k} onClick={() => setTheme(k)}><I n={icon} />{l}</button>)}
            </div>
          </div>
        </div>
        {err?.field === 'form' && <p className="ferr" role="alert"><I n="alert" s={12} />{err.text}</p>}
      </div>
      <div className="card-f"><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <I n="loader" className="spin" />}{t.save}</button></div>
    </form>
    <LoginMethods t={t} />
    </div>
  );
}

const PROVIDER_ICON: Record<AuthProvider, string> = { phone: 'phone', google: 'G', telegram: 'send', email: 'mail' };
const LINKABLE: Exclude<AuthProvider, 'phone'>[] = ['google', 'telegram', 'email'];

function ProviderIcon({ p }: { p: AuthProvider }) {
  return p === 'google' ? <span className="mono fw7 muted" style={{ width: 20, textAlign: 'center' }} aria-hidden="true">G</span> : <I n={PROVIDER_ICON[p]} s={20} className="muted" />;
}

/** Способы входа: привязанные (с отвязкой, кроме последнего) и доступные для привязки. */
function LoginMethods({ t }: { t: TT }) {
  const { lang } = usePrefs();
  const { config, refresh } = useAuth();
  const [sp, setSp] = useSearchParams();
  const list = useApi<{ items: Identity[] }>('/me/identities');
  const [items, setItems] = useState<Identity[] | null>(null);
  const [del, setDel] = useState<Identity | null>(null);
  const [mailOpen, setMailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [mailErr, setMailErr] = useState('');
  const [busy, setBusy] = useState(false);
  const names: Record<AuthProvider, string> = { phone: t.pPhone, google: t.pGoogle, telegram: t.pTelegram, email: t.pEmail };
  const enabled: Record<Exclude<AuthProvider, 'phone'>, boolean> = { google: !!config?.auth.google, telegram: !!config?.auth.telegram, email: !!config?.auth.email };
  const rows = items ?? list.data?.items ?? null;

  // возврат после привязки Google/Telegram или ссылки из письма: ?linked=google | ?link_error=identity_taken
  useEffect(() => {
    const linked = sp.get('linked'), linkErr = sp.get('link_error');
    if (!linked && !linkErr) return;
    if (linked) toast(t.linkedOk(names[linked as AuthProvider] ?? linked));
    if (linkErr) toast(errText(new ApiErr(409, linkErr), lang), { kind: 'err' });
    const rest = new URLSearchParams(sp);
    rest.delete('linked');
    rest.delete('link_error');
    setSp(rest, { replace: true });
  }, []);

  const unlink = async () => {
    if (!del) return;
    setBusy(true);
    try {
      const r = await api.del<{ items: Identity[] }>(`/me/identities/${encodeURIComponent(del.id)}`);
      setItems(r.items);
      setDel(null);
      toast(t.unlinked);
      if (del.provider === 'phone') await refresh();
    } catch (x) {
      console.error('unlink identity', x);
      toast(errText(x, lang), { kind: 'err' });
    } finally {
      setBusy(false);
    }
  };

  const link = (p: Exclude<AuthProvider, 'phone'>) => {
    if (p === 'email') { setEmail(''); setMailErr(''); setMailOpen(true); return; }
    startExternal(p, { next: '/app/settings', consent: false, lang, link: true });
  };

  const sendLink = async () => {
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setMailErr(errText(new ApiErr(422, 'email_invalid'), lang)); return; }
    setBusy(true);
    setMailErr('');
    try {
      await api.post('/me/identities/email', { email: v, lang });
      setMailOpen(false);
      toast(t.emailSent(v), { sub: t.emailSentSub, ms: 5000 });
    } catch (x) {
      const code = x instanceof ApiErr ? x.code : '';
      if (code !== 'already_linked' && code !== 'rate_limited') console.error('link email', x);
      setMailErr(errText(x, lang));
    } finally {
      setBusy(false);
    }
  };

  const linkedSet = new Set((rows ?? []).map((r) => r.provider));
  const only = (rows?.length ?? 0) <= 1;
  return (
    <div className="card">
      <div className="card-h"><div className="col g0"><p className="t16 fw6">{t.methods}</p><p className="t12 muted">{t.methodsSub}</p></div></div>
      <div className="col g0">
        {!!list.error && !rows && <div className="row g3 acc-sess" role="alert"><I n="alert" className="err" /><p className="grow">{t.methodsErr}</p><button type="button" className="btn btn-outline btn-sm" onClick={() => void list.reload()}><I n="refresh" />{t.retry}</button></div>}
        {list.loading && !rows && [1, 2].map((x) => <div key={x} className="row g3 acc-sess"><div className="sk" style={{ width: 20, height: 20 }} /><div className="col g2 grow"><div className="sk sk-line" style={{ width: '40%' }} /><div className="sk sk-line" style={{ width: '25%' }} /></div></div>)}
        {rows?.map((r) => (
          <div key={r.id} className="row g3 acc-sess">
            <ProviderIcon p={r.provider} />
            <div className="col g0 grow minw0"><p className="fw5">{names[r.provider] ?? r.provider}</p><p className="t12 muted trunc">{r.provider === 'phone' ? fmtPhone(r.label) : r.label}</p></div>
            <button type="button" className="btn btn-outline btn-sm" disabled={only} title={only ? t.lastMethod : undefined} onClick={() => setDel(r)}><I n="unlink" />{t.unlink}</button>
          </div>
        ))}
        {rows && LINKABLE.filter((p) => !linkedSet.has(p)).map((p) => (
          <div key={p} className="row g3 acc-sess">
            <ProviderIcon p={p} />
            <div className="col g0 grow minw0"><p className="fw5">{names[p]}</p><p className="t12 muted">{t.notLinked}</p></div>
            {!enabled[p] && <SoonBadge lang={lang} />}
            <button type="button" className="btn btn-outline btn-sm" disabled={!enabled[p]} onClick={() => link(p)}><I n="link" />{t.link}</button>
          </div>
        ))}
      </div>

      <Modal open={!!del} onClose={() => setDel(null)} title={del ? t.unlinkQ(names[del.provider]) : ''} sub={del?.provider === 'phone' ? t.unlinkPhone : t.unlinkText}
        footer={<><button type="button" className="btn btn-outline" onClick={() => setDel(null)}>{t.cancel}</button><button type="button" className="btn btn-destructive" disabled={busy} onClick={() => void unlink()}>{busy && <I n="loader" className="spin" />}{t.unlink}</button></>} />
      <Modal open={mailOpen} onClose={() => setMailOpen(false)} title={t.linkEmailT} sub={t.linkEmailSub}
        footer={<><button type="button" className="btn btn-outline" onClick={() => setMailOpen(false)}>{t.cancel}</button><button type="button" className="btn btn-primary" disabled={busy || !email.trim()} onClick={() => void sendLink()}>{busy && <I n="loader" className="spin" />}{t.sendLink}</button></>}>
        <div className="dialog-b col g2">
          <div className="field">
            <label className="label" htmlFor="ln-em">{t.email}</label>
            <input id="ln-em" type="email" inputMode="email" autoComplete="email" className={'input' + (mailErr ? ' is-error' : '')} value={email} maxLength={200} placeholder="name@company.uz"
              onChange={(e) => { setEmail(e.target.value); setMailErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void sendLink(); } }} aria-invalid={!!mailErr || undefined} aria-describedby={mailErr ? 'ln-em-e' : undefined} autoFocus />
            {mailErr && <p className="ferr" id="ln-em-e"><I n="alert" s={12} />{mailErr}</p>}
          </div>
        </div>
      </Modal>
    </div>
  );
}

interface Session { id: string; current: boolean; device: string; createdAt: number }

function Security({ t }: { t: TT }) {
  const me = useMe();
  const { lang } = usePrefs();
  const { setMe } = useAuth();
  const nav = useNavigate();
  const sess = useApi<{ items: Session[] }>('/me/sessions');
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [rep, setRep] = useState('');
  const [pwErr, setPwErr] = useState<{ f: 'cur' | 'next' | 'rep'; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [dlg, setDlg] = useState<'' | 'logout' | 'delete'>('');
  const [delText, setDelText] = useState('');
  const [delPw, setDelPw] = useState('');
  const [delErr, setDelErr] = useState('');
  const [busy, setBusy] = useState(false);

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 8) { setPwErr({ f: 'next', text: errText(new ApiErr(422, 'password_short'), lang) }); return; }
    if (next !== rep) { setPwErr({ f: 'rep', text: t.pwMismatch }); return; }
    setPwBusy(true);
    setPwErr(null);
    try {
      await api.post('/me/password', { current: cur, next });
      setCur(''); setNext(''); setRep('');
      toast(t.pwDone, { sub: t.pwDoneSub });
      void sess.reload();
    } catch (x) {
      console.error('change password', x);
      const code = x instanceof ApiErr ? x.code : '';
      setPwErr({ f: code === 'bad_password' ? 'cur' : code === 'password_short' ? 'next' : 'rep', text: errText(x, lang) });
    } finally {
      setPwBusy(false);
    }
  };
  const logoutOthers = async () => {
    setBusy(true);
    try {
      await api.post('/me/sessions/revoke-others');
      setDlg('');
      toast(t.loggedOut);
      void sess.reload();
    } catch (x) {
      console.error('revoke sessions', x);
      toast(errText(x, lang), { kind: 'err' });
    } finally {
      setBusy(false);
    }
  };
  const hasPw = me.user.hasPassword;
  const delOk = delText.trim().toLowerCase() === t.delWord && (!hasPw || delPw.length > 0);
  const deleteAcc = async () => {
    if (!delOk) return;
    setBusy(true);
    setDelErr('');
    try {
      await api.del('/me', hasPw ? { password: delPw } : {});
      toast(t.deleted);
      setMe(null);
      nav('/', { replace: true });
    } catch (x) {
      console.error('delete account', x);
      setDelErr(errText(x, lang));
      setBusy(false);
    }
  };
  const devName = (d: string) => {
    const [os, br] = d.split('/');
    return `${BROWSERS[br] ?? t.browser.other} · ${t.os[os] ?? t.os.other}`;
  };
  const devIcon = (d: string) => (/^(ios|android)\//.test(d) ? 'phone-d' : 'monitor');

  return (
    <div className="col g4" style={{ maxWidth: 880 }}>
      {!hasPw && (
        <div className="card">
          <div className="card-h"><div className="col g0"><p className="t16 fw6">{t.pwTitle}</p><p className="t12 muted">{t.pwSub}</p></div></div>
          <div className="card-b"><p className="muted">{t.pwNone}</p></div>
        </div>
      )}
      {hasPw && <form className="card" onSubmit={changePw} noValidate>
        <div className="card-h"><div className="col g0"><p className="t16 fw6">{t.pwTitle}</p><p className="t12 muted">{t.pwSub}</p></div></div>
        <div className="card-b grid c2 g4">
          <div className="span2 acc-half"><PwInput id="pw-cur" label={t.pwCur} value={cur} onChange={(v) => { setCur(v); setPwErr(null); }} t={t} invalid={pwErr?.f === 'cur'} auto="current-password" /></div>
          <PwInput id="pw-new" label={t.pwNew} value={next} onChange={(v) => { setNext(v); setPwErr(null); }} t={t} invalid={pwErr?.f === 'next'} auto="new-password" />
          <PwInput id="pw-rep" label={t.pwRep} value={rep} onChange={(v) => { setRep(v); setPwErr(null); }} t={t} invalid={pwErr?.f === 'rep'} auto="new-password" />
          {pwErr ? <p className="ferr span2" role="alert"><I n="alert" s={12} />{pwErr.text}</p> : <p className="help span2">{t.pwHelp}</p>}
        </div>
        <div className="card-f"><button type="submit" className="btn btn-primary" disabled={pwBusy || !cur || !next || !rep}>{pwBusy && <I n="loader" className="spin" />}{t.pwBtn}</button></div>
      </form>}

      <TwoFactor />

      <div className="card">
        <div className="card-h acc-wrap-h"><div className="col g0"><p className="t16 fw6">{t.sessions}</p><p className="t12 muted">{t.sessionsSub}</p></div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setDlg('logout')} disabled={!sess.data || sess.data.items.length < 2}><I n="logout" />{t.logoutAll}</button></div>
        <div className="col g0">
          {!!sess.error && !sess.data && <div className="row g3 acc-sess" role="alert"><I n="alert" className="err" /><p className="grow">{t.sessErr}</p><button type="button" className="btn btn-outline btn-sm" onClick={() => void sess.reload()}><I n="refresh" />{t.retry}</button></div>}
          {sess.loading && !sess.data && [1, 2].map((x) => <div key={x} className="row g3 acc-sess"><div className="sk" style={{ width: 20, height: 20 }} /><div className="col g2 grow"><div className="sk sk-line" style={{ width: '40%' }} /><div className="sk sk-line" style={{ width: '25%' }} /></div></div>)}
          {sess.data?.items.slice().sort((a, b) => Number(b.current) - Number(a.current) || b.createdAt - a.createdAt).map((s) => (
            <div key={s.id} className="row g3 acc-sess">
              <I n={devIcon(s.device)} s={20} className="muted" />
              <div className="col g0 grow minw0"><p className="fw5 row g2 wrap">{devName(s.device)}{s.current && <span className="badge b-ok">{t.thisDevice}</span>}</p><p className="t12 muted">{t.signedIn(fmtDateTime(s.createdAt))}</p></div>
            </div>
          ))}
        </div>
      </div>

      <div className="card acc-danger">
        <div className="card-b row between wrap g4"><div className="col g1"><p className="t16 fw6">{t.delAcc}</p><p className="t12 muted" style={{ maxWidth: 520 }}>{t.delAccText}</p></div>
          <button type="button" className="btn btn-destructive" onClick={() => { setDlg('delete'); setDelText(''); setDelPw(''); setDelErr(''); }}><I n="trash" />{t.delAcc}</button></div>
      </div>

      <Modal open={dlg === 'logout'} onClose={() => setDlg('')} title={t.logoutAllQ} sub={t.logoutAllText}
        footer={<><button type="button" className="btn btn-outline" onClick={() => setDlg('')}>{t.cancel}</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void logoutOthers()}>{busy && <I n="loader" className="spin" />}{t.logoutAll}</button></>} />
      <Modal open={dlg === 'delete'} onClose={() => setDlg('')} label={t.delAccQ}
        footer={<><button type="button" className="btn btn-outline" onClick={() => setDlg('')}>{t.cancel}</button><button type="button" className="btn btn-destructive" disabled={!delOk || busy} onClick={() => void deleteAcc()}>{busy && <I n="loader" className="spin" />}{t.delAcc}</button></>}>
        <div className="dialog-h"><span className="stub-ico err" style={{ width: 40, height: 40, marginBottom: 8 }}><I n="trash" s={20} /></span><h2 className="t20 fw6">{t.delAccQ}</h2><p className="muted">{t.delAccLong(me.usage.linksTotal)}</p></div>
        <div className="dialog-b col g4">
          <div className="field"><label className="label" htmlFor="del-w">{t.typeDelete} <span className="mono">{t.delWord}</span></label><input id="del-w" className="input mono" value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" /></div>
          {hasPw && <PwInput id="del-pw" label={t.delPw} value={delPw} onChange={(v) => { setDelPw(v); setDelErr(''); }} t={t} invalid={!!delErr} auto="current-password" />}
          {delErr && <p className="ferr" role="alert"><I n="alert" s={12} />{delErr}</p>}
        </div>
      </Modal>
    </div>
  );
}

function LockBar({ icon, title, text, plan, t }: { icon: string; title: string; text: string; plan: string; t: TT }) {
  return (
    <div className="limit m-col"><I n={icon} /><div className="col g1 grow"><p className="fw6">{title}</p><p className="t12">{text}</p></div><Link to="/app/billing" className="btn btn-primary btn-sm">{t.toPlan(plan)}</Link></div>
  );
}

function Team({ t }: { t: TT }) {
  const me = useMe();
  const { lang } = usePrefs();
  const { config } = useAuth();
  const max = me.limits.team;
  const locked = max <= 1;
  const need = firstPlanWhere(config, (l) => l.team > 1) ?? 'business';
  const needMax = config?.plans.find((p) => p.id === need)?.limits.team ?? 5;
  const nm = userLabel(me.user);
  return (
    <>
      {locked && <LockBar icon="users" title={t.teamLock(planName(need, lang))} text={t.teamLockText(needMax)} plan={planName(need, lang)} t={t} />}
      {!locked && <div className="alert a-info" role="status"><I n="info" /><p className="grow">{t.teamSoon}</p><span className="dk"><SoonBadge lang={lang} /></span></div>}
      <div className="card">
        <div className="card-h"><div className="col g0"><p className="t16 fw6">{t.members}</p><p className="t12 muted">{t.teamCount(1, max, planName(me.user.plan, lang))}</p></div>
          <button type="button" className="btn btn-primary btn-sm" disabled><I n="plus" />{t.invite}</button></div>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>{t.member}</th><th>{t.role}</th><th className="dk">{t.status}</th></tr></thead>
          <tbody><tr>
            <td><div className="row g3"><Avatar src={me.user.avatar}>{initials(me.user.name, (me.user.phone || '??').slice(-2))}</Avatar><div className="col g0 minw0"><p className="fw5 trunc">{nm}</p><p className="t12 muted mono trunc">{fmtPhone(me.user.phone) || me.user.email}</p></div></div></td>
            <td><span className="badge b-acc">{t.rOwner}</span></td>
            <td className="dk"><span className="badge b-ok">{t.active}</span></td>
          </tr></tbody>
        </table></div>
      </div>
      <div className="panel"><p className="t12 muted"><span className="fw6 fg">{t.rAdmin}</span> — {t.dAdmin} · <span className="fw6 fg">{t.rEditor}</span> — {t.dEditor} · <span className="fw6 fg">{t.rViewer}</span> — {t.dViewer}</p></div>
    </>
  );
}

function ApiKeys({ t }: { t: TT }) {
  const me = useMe();
  const { lang } = usePrefs();
  const { config } = useAuth();
  const locked = !me.limits.api;
  const need = firstPlanWhere(config, (l) => !!l.api) ?? 'start';
  return (
    <>
      {locked && <LockBar icon="code" title={t.apiLock(planName(need, lang))} text={t.apiLockText} plan={planName(need, lang)} t={t} />}
      {!locked && <div className="alert a-info" role="status"><I n="info" /><p className="grow">{t.apiSoon}<span className="tnum nowrap">{fmtNum(me.limits.api)}</span>{t.apiPerDay}</p><span className="dk"><SoonBadge lang={lang} /></span></div>}
      <div className="card">
        <div className="card-h"><p className="t16 fw6">{t.keys}</p><button type="button" className="btn btn-primary btn-sm" disabled><I n="plus" />{t.newKeyBtn}</button></div>
        <div className="empty" style={{ padding: '32px 24px' }}><span className="ico"><I n="key" s={20} /></span><p className="muted">{t.noKeys}</p></div>
      </div>
    </>
  );
}

export default function Settings(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('tab');
  const tab: Tab = (TABS as readonly string[]).includes(q ?? '') ? (q as Tab) : 'profile';
  const label: Record<Tab, string> = { profile: t.profile, security: t.security, team: t.team, api: t.api, notify: t.notify, legal: t.legal };
  return (
    <main className="content">
      <div className="page-h"><h1 className="t24 fw7">{t.title}</h1></div>
      <div className="tabs" role="tablist">
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" className={'tab' + (tab === k ? ' is-on' : '')} aria-selected={tab === k} onClick={() => setSp(k === 'profile' ? {} : { tab: k }, { replace: true })}>
            <I n={TAB_ICON[k]} />{label[k]}
          </button>
        ))}
      </div>
      {tab === 'profile' && <Profile t={t} />}
      {tab === 'security' && <Security t={t} />}
      {tab === 'team' && <Team t={t} />}
      {tab === 'api' && <ApiKeys t={t} />}
      {tab === 'notify' && <div style={{ maxWidth: 760 }}><Soon icon="bell" title={t.notifyT} text={t.notifyX} lang={lang} /></div>}
      {tab === 'legal' && <div style={{ maxWidth: 760 }}><Soon icon="building" title={t.legalT} text={t.legalX} lang={lang} /></div>}
    </main>
  );
}

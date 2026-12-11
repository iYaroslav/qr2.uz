// Вход и регистрация — порт prototype/Auth.dc.html. Способы: Google и Telegram (редирект через /api/auth/<p>/start),
// одноразовая ссылка на почту (POST /api/auth/email → экран «Письмо отправлено»), телефон и пароль
// (POST /api/auth/login, /api/auth/register). Кнопка провайдера активна, только если он включён (GET /api/config).
// Возврат от провайдеров и ссылки из письма — AuthCallback (/auth/google|telegram|email). Новый аккаунт —
// только с согласием на оферту и политику; после регистрации — знакомство: имя и язык → PATCH /api/me.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { usePrefs, useT, type Lang } from '../lib/prefs';
import { startExternal, useAuth } from '../lib/auth';
import { api, ApiErr, type AuthOutcome, type Me } from '../lib/api';
import { errText } from '../lib/errors';
import { maskPhone } from '../lib/format';
import { I, Logo } from '../components/ui';
import { LangThemeButtons, useTitle } from '../components/Public';
import '../styles/pages-public.css';

const T = {
  ru: {
    docLogin: 'Вход — QR2.uz', docSignup: 'Регистрация — QR2.uz',
    title: 'Вход в QR2.uz', subtitle: 'Выберите удобный способ входа.', subtitlePhone: 'Введите номер телефона и пароль от кабинета.',
    sTitle: 'Регистрация в QR2.uz', sSubtitle: 'Выберите удобный способ регистрации.', sSubtitlePhone: 'Номер телефона будет логином. Пароль — не короче 8 символов.',
    phone: 'Номер телефона', phoneHelp: 'Только номера операторов Узбекистана', phoneErr: 'Введите 9 цифр номера после +998',
    password: 'Пароль', newPassword: 'Придумайте пароль', pwHelp: 'Не короче 8 символов', pwEmpty: 'Введите пароль', show: 'Показать пароль', hide: 'Скрыть пароль',
    login: 'Войти', signup: 'Создать аккаунт', noAccount: 'Нет аккаунта?', toSignup: 'Зарегистрироваться', hasAccount: 'Уже есть аккаунт?', toLogin: 'Войти',
    or: 'или', orPhone: 'или по номеру телефона', soon: 'Вход через Telegram и Google появится позже', unavailable: 'скоро',
    email: 'Почта', emailPh: 'name@company.uz', emailErr: 'Проверьте адрес почты', getLink: 'Получить ссылку для входа',
    sentTitle: 'Письмо отправлено', sentText: 'Мы отправили ссылку для входа на', sentTtl: 'Ссылка действует 15 минут и сработает один раз. Не пришло — проверьте папку «Спам».',
    resend: 'Отправить ещё раз', resendIn: 'Отправить ещё раз через', changeEmail: 'Другой способ входа', resent: 'Письмо отправлено ещё раз',
    consentA: 'Я принимаю условия', offer: 'публичной оферты', consentB: 'и', privacy: 'политики конфиденциальности', consentErr: 'Без согласия зарегистрироваться нельзя',
    offerA: 'Продолжая, вы принимаете условия', offerB: 'и', privacyL: 'политики конфиденциальности',
    lockTitle: 'Слишком много попыток', lockText: 'Вход временно заблокирован на 15 минут. Попробуйте позже.',
    okTitle: 'Аккаунт создан', okText: 'Остался один шаг — расскажите немного о себе.', continue: 'Продолжить',
    onbStep: 'Шаг 1 из 1', onbTitle: 'Давайте познакомимся', onbSub: 'Имя будет видно в кабинете. Всё можно изменить в настройках.',
    name: 'Как к вам обращаться', namePh: 'Например, Дилноза', lang: 'Язык интерфейса', skip: 'Пропустить', finish: 'Перейти в кабинет',
    checking: 'Проверяем вход…', failTitle: 'Не удалось войти', toLoginBtn: 'Ко входу',
    pendTitle: 'Создать аккаунт?', pendText: (who: string) => `Аккаунта для ${who} в QR2.uz ещё нет. Создадим новый — примите условия, чтобы продолжить.`,
    pendCreate: 'Создать аккаунт', pendHave: 'Уже есть аккаунт с телефоном? Войдите по номеру и привяжите этот способ в настройках.',
    via: { google: 'Google', telegram: 'Telegram', email: 'почты' } as Record<string, string>,
    mfaTitle: 'Введите код из приложения', mfaText: 'Откройте приложение-аутентификатор и введите 6-значный код для QR2.uz.', mfaCode: 'Код', mfaBtn: 'Подтвердить', mfaBackup: 'Использовать резервный код', mfaApp: 'Использовать код из приложения', mfaBackupLabel: 'Резервный код', mfaBackupHelp: 'Каждый резервный код действует один раз.',
  },
  uz: {
    docLogin: 'Kirish — QR2.uz', docSignup: 'Ro‘yxatdan o‘tish — QR2.uz',
    title: 'QR2.uz’ga kirish', subtitle: 'Qulay kirish usulini tanlang.', subtitlePhone: 'Telefon raqamingiz va kabinet parolini kiriting.',
    sTitle: 'QR2.uz’da ro‘yxatdan o‘tish', sSubtitle: 'Ro‘yxatdan o‘tishning qulay usulini tanlang.', sSubtitlePhone: 'Telefon raqami login bo‘ladi. Parol kamida 8 ta belgidan iborat bo‘lsin.',
    phone: 'Telefon raqami', phoneHelp: 'Faqat O‘zbekiston operatorlari raqamlari', phoneErr: '+998 dan keyin raqamning 9 ta raqamini kiriting',
    password: 'Parol', newPassword: 'Parol o‘ylab toping', pwHelp: 'Kamida 8 ta belgi', pwEmpty: 'Parolni kiriting', show: 'Parolni ko‘rsatish', hide: 'Parolni yashirish',
    login: 'Kirish', signup: 'Akkaunt yaratish', noAccount: 'Akkauntingiz yo‘qmi?', toSignup: 'Ro‘yxatdan o‘tish', hasAccount: 'Akkauntingiz bormi?', toLogin: 'Kirish',
    or: 'yoki', orPhone: 'yoki telefon raqami orqali', soon: 'Telegram va Google orqali kirish keyinroq qo‘shiladi', unavailable: 'tez orada',
    email: 'Pochta', emailPh: 'name@company.uz', emailErr: 'Pochta manzilini tekshiring', getLink: 'Kirish havolasini olish',
    sentTitle: 'Xat yuborildi', sentText: 'Kirish havolasini quyidagi manzilga yubordik:', sentTtl: 'Havola 15 daqiqa amal qiladi va bir marta ishlaydi. Kelmadimi — «Spam» papkasini tekshiring.',
    resend: 'Qayta yuborish', resendIn: 'Qayta yuborish', changeEmail: 'Boshqa kirish usuli', resent: 'Xat qayta yuborildi',
    consentA: 'Men', offer: 'ommaviy oferta', consentB: 'va', privacy: 'maxfiylik siyosati shartlarini qabul qilaman', consentErr: 'Roziliksiz ro‘yxatdan o‘tib bo‘lmaydi',
    offerA: 'Davom etish orqali siz', offerB: 'va', privacyL: 'maxfiylik siyosati shartlarini qabul qilasiz',
    lockTitle: 'Urinishlar juda ko‘p', lockText: 'Kirish 15 daqiqaga vaqtincha bloklandi. Keyinroq urinib ko‘ring.',
    okTitle: 'Akkaunt yaratildi', okText: 'Bitta qadam qoldi — o‘zingiz haqingizda biroz aytib bering.', continue: 'Davom etish',
    onbStep: '1-qadam, jami 1', onbTitle: 'Keling, tanishamiz', onbSub: 'Ism kabinetda ko‘rinadi. Hammasini sozlamalarda o‘zgartirish mumkin.',
    name: 'Sizga qanday murojaat qilaylik', namePh: 'Masalan, Dilnoza', lang: 'Interfeys tili', skip: 'O‘tkazib yuborish', finish: 'Kabinetga o‘tish',
    checking: 'Kirish tekshirilmoqda…', failTitle: 'Kirib bo‘lmadi', toLoginBtn: 'Kirishga qaytish',
    pendTitle: 'Akkaunt yaratilsinmi?', pendText: (who: string) => `QR2.uz’da ${who} uchun akkaunt hali yo‘q. Yangisini yaratamiz — davom etish uchun shartlarni qabul qiling.`,
    pendCreate: 'Akkaunt yaratish', pendHave: 'Telefon raqamli akkauntingiz bormi? Raqam orqali kiring va bu usulni sozlamalarda ulang.',
    via: { google: 'Google', telegram: 'Telegram', email: 'pochta' } as Record<string, string>,
    mfaTitle: 'Ilovadagi kodni kiriting', mfaText: 'Autentifikator ilovasini oching va QR2.uz uchun 6 xonali kodni kiriting.', mfaCode: 'Kod', mfaBtn: 'Tasdiqlash', mfaBackup: 'Zaxira koddan foydalanish', mfaApp: 'Ilovadagi koddan foydalanish', mfaBackupLabel: 'Zaxira kod', mfaBackupHelp: 'Har bir zaxira kod faqat bir marta ishlaydi.',
  },
};
type TT = typeof T.ru;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SEC = 60;

/** ?next= — только свои пути: «/…», не «//…», без «\» и пробельных символов. */
function safeNext(v: string | null): string {
  return v && /^\/(?![/\\])[^\s\\]*$/.test(v) ? v : '/app';
}

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="stage" style={{ display: 'flex', flexDirection: 'column', background: 'var(--surface)' }}>
      <header className="pub-h" style={{ background: 'transparent', borderBottom: 0 }}>
        <div className="container row g2">
          <Logo />
          <div className="row g1 mla"><LangThemeButtons /></div>
        </div>
      </header>
      <main style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 16px 64px' }}>
        <div className="card auth-card">{children}</div>
      </main>
    </div>
  );
}

function Consent({ t, checked, onChange, err, id = 'cs' }: { t: TT; checked: boolean; onChange(v: boolean): void; err: boolean; id?: string }) {
  return (
    <div className="field">
      <label className="auth-check">
        <input type="checkbox" className="check" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={err} aria-describedby={err ? id + '-e' : undefined} />
        <span>{t.consentA} <Link to="/terms" target="_blank">{t.offer}</Link> {t.consentB} <Link to="/privacy" target="_blank">{t.privacy}</Link></span>
      </label>
      {err && <p className="ferr" id={id + '-e'}><I n="alert" s={12} />{t.consentErr}</p>}
    </div>
  );
}

function Created({ t, onContinue }: { t: TT; onContinue(): void }) {
  return (
    <div className="card-b col g4" style={{ padding: '48px 32px', alignItems: 'center', textAlign: 'center' }} role="status">
      <span className="stub-ico" style={{ color: 'var(--success)' }}><I n="ok" s={24} /></span>
      <p className="t20 fw6">{t.okTitle}</p>
      <p className="muted">{t.okText}</p>
      <button type="button" className="btn btn-primary w100" onClick={onContinue} autoFocus>{t.continue}</button>
    </div>
  );
}

function Onboarding({ next, me }: { next: string; me: Me }) {
  const t = useT(T);
  const { lang, setLang } = usePrefs();
  const { setMe } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState(me.user.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pickLang = (l: Lang) => setLang(l);
  const finish = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      setMe(await api.patch<Me>('/me', { name: name.trim(), lang }));
      nav(next, { replace: true });
    } catch (x) {
      console.error('onboarding save', x);
      setErr(errText(x, lang));
      setBusy(false);
    }
  };
  return (
    <form className="card-b col g6" onSubmit={finish} noValidate>
      <div className="col g2">
        <span className="t12 muted">{t.onbStep}</span>
        <h1 className="t24 fw7">{t.onbTitle}</h1>
        <p className="muted">{t.onbSub}</p>
      </div>
      <div className="field"><label className="label" htmlFor="nm">{t.name}</label><input id="nm" className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} autoComplete="name" /></div>
      <div className="field"><span className="label">{t.lang}</span>
        <div className="seg" role="group" aria-label={t.lang} style={{ alignSelf: 'flex-start' }}>
          <button type="button" className={lang === 'ru' ? 'is-on' : ''} aria-pressed={lang === 'ru'} onClick={() => pickLang('ru')}>Русский</button>
          <button type="button" className={lang === 'uz' ? 'is-on' : ''} aria-pressed={lang === 'uz'} onClick={() => pickLang('uz')}>O‘zbekcha</button>
        </div>
      </div>
      {err && <div className="alert a-err" role="alert"><I n="alert" /><p>{err}</p></div>}
      <div className="row g2 m-col">
        <Link to={next} replace className="btn btn-ghost grow">{t.skip}</Link>
        <button type="submit" className="btn btn-primary grow" disabled={busy}>{busy && <I n="loader" className="spin" />}{t.finish}</button>
      </div>
    </form>
  );
}

/** Экран «Письмо отправлено» с повторной отправкой не чаще раза в минуту. */
function EmailSent({ t, email, onResend, onBack }: { t: TT; email: string; onResend(): Promise<void>; onBack(): void }) {
  const [left, setLeft] = useState(RESEND_SEC);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  const resend = async () => {
    setBusy(true);
    try { await onResend(); setLeft(RESEND_SEC); } finally { setBusy(false); }
  };
  return (
    <div className="card-b col g4" style={{ padding: '48px 32px', alignItems: 'center', textAlign: 'center' }} role="status">
      <span className="stub-ico acc"><I n="mail" s={24} /></span>
      <h1 className="t20 fw6">{t.sentTitle}</h1>
      <p className="muted">{t.sentText} <span className="fw6" style={{ wordBreak: 'break-all', color: 'var(--foreground)' }}>{email}</span></p>
      <p className="t12 muted">{t.sentTtl}</p>
      <button type="button" className="btn btn-outline w100" onClick={() => void resend()} disabled={left > 0 || busy}>
        {busy && <I n="loader" className="spin" />}{left > 0 ? <span className="tnum">{t.resendIn} {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span> : t.resend}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}><I n="arrow-l" />{t.changeEmail}</button>
    </div>
  );
}

type Step = 'form' | 'sent' | 'mfa' | 'ok' | 'onb';

/** Второй шаг входа при включённой 2FA: код из приложения или резервный код → POST /api/auth/2fa (выдаёт сессию). */
function MfaStep({ t, onDone, onExpired }: { t: TT; onDone(o: { result: 'ok' | 'new'; next: string }): void | Promise<void>; onExpired(x: unknown): void }) {
  const { lang } = usePrefs();
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setErr('');
    try {
      await onDone(await api.post<{ result: 'ok' | 'new'; next: string }>('/auth/2fa', { code: code.trim() }));
    } catch (x) {
      const c = x instanceof ApiErr ? x.code : '';
      if (c === 'mfa_expired') { onExpired(x); return; }
      if (c !== 'code_invalid' && c !== 'rate_limited') console.error('2fa step', x);
      setErr(errText(x, lang));
      setBusy(false);
    }
  };
  return (
    <form className="card-b col g6" onSubmit={submit} noValidate>
      <div className="col g2"><h1 className="t24 fw7">{t.mfaTitle}</h1><p className="muted">{t.mfaText}</p></div>
      <div className="field">
        <label className="label" htmlFor="mfa-code">{backup ? t.mfaBackupLabel : t.mfaCode}</label>
        <input id="mfa-code" className={(backup ? 'input' : 'input mono') + (err ? ' is-error' : '')} value={code} autoFocus autoComplete="one-time-code" maxLength={backup ? 16 : 6}
          inputMode={backup ? 'text' : 'numeric'} placeholder={backup ? 'xxxx-xxxx' : '000000'} style={{ fontSize: 16, height: 46 }}
          onChange={(e) => { setCode(backup ? e.target.value : e.target.value.replace(/\D/g, '')); setErr(''); }} aria-invalid={!!err} aria-describedby="mfa-h" />
        {err ? <p className="ferr" id="mfa-h" role="alert"><I n="alert" s={12} />{err}</p> : <p className="help" id="mfa-h">{backup ? t.mfaBackupHelp : ''}</p>}
      </div>
      <button type="submit" className="btn btn-primary btn-lg w100" disabled={busy || !code.trim()}>{busy && <I n="loader" className="spin" />}{t.mfaBtn}</button>
      <button type="button" className="btn btn-ghost" onClick={() => { setBackup(!backup); setCode(''); setErr(''); }}>{backup ? t.mfaApp : t.mfaBackup}</button>
    </form>
  );
}

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const { me, loading, config, setMe, refresh } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const next = safeNext(params.get('next'));
  const signup = mode === 'signup';
  useTitle(signup ? t.docSignup : t.docLogin);

  const [step, setStep] = useState<Step>('form');
  const [phone, setPhone] = useState(''); // «90 123-45-67»
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [consent, setConsent] = useState(false);
  const [phoneErr, setPhoneErr] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [consentErr, setConsentErr] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [locked, setLocked] = useState(false);
  const [phoneTaken, setPhoneTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const consentRef = useRef<HTMLDivElement>(null);

  // уже вошли — сразу в кабинет (но не посреди знакомства после регистрации)
  if (!loading && me && step === 'form') return <Navigate to={next} replace />;

  const google = !!config?.auth.google, telegram = !!config?.auth.telegram, mailOn = !!config?.auth.email;
  const extOn = google || telegram || mailOn;
  const keepNext = params.get('next') ? '?next=' + encodeURIComponent(next) : '';

  const resetErrs = () => { setPhoneErr(''); setPhoneTaken(false); setPwErr(''); setConsentErr(false); setFormErr(''); setEmailErr(''); };

  /** На регистрации любой способ — только с галочкой согласия. */
  const needConsent = (): boolean => {
    if (!signup || consent) return false;
    setConsentErr(true);
    consentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return true;
  };

  const external = (p: 'google' | 'telegram') => {
    resetErrs();
    if (needConsent()) return;
    startExternal(p, { next, consent: signup && consent, lang });
  };

  const sendLink = async () => {
    await api.post('/auth/email', { email: email.trim(), lang, next, ...(signup ? { consent: true } : {}) });
  };

  const submitEmail = async (e: FormEvent) => {
    e.preventDefault();
    resetErrs();
    const bad = !EMAIL_RE.test(email.trim());
    if (bad) setEmailErr(t.emailErr);
    if (needConsent() || bad) return;
    setEmailBusy(true);
    try {
      await sendLink();
      setStep('sent');
    } catch (x) {
      const code = x instanceof ApiErr ? x.code : '';
      if (code !== 'rate_limited' && code !== 'email_invalid') console.error('magic link', x);
      setEmailErr(errText(x, lang));
    } finally {
      setEmailBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    resetErrs();
    const digits = phone.replace(/\D/g, '');
    let bad = false;
    if (digits.length !== 9) { setPhoneErr(t.phoneErr); bad = true; }
    if (!password) { setPwErr(t.pwEmpty); bad = true; }
    else if (signup && password.length < 8) { setPwErr(errText(new ApiErr(422, 'password_short'), lang)); bad = true; }
    if (needConsent()) bad = true;
    if (bad) return;
    setBusy(true);
    try {
      const body = { phone: '998' + digits, password, ...(signup ? { consent: true, lang } : {}) };
      const m = await api.post<Me | { mfa: true }>(signup ? '/auth/register' : '/auth/login', body);
      if ('mfa' in m) setStep('mfa');
      else if (signup) { setStep('ok'); setMe(m); }
      else { setMe(m); nav(next, { replace: true }); }
    } catch (x) {
      const code = x instanceof ApiErr ? x.code : '';
      if (code === 'rate_limited') setLocked(true);
      else if (code === 'phone_invalid' || code === 'phone_taken') { setPhoneErr(errText(x, lang)); setPhoneTaken(code === 'phone_taken'); }
      else if (code === 'password_short') setPwErr(errText(x, lang));
      else if (code === 'consent_required') setConsentErr(true);
      else { console.error(signup ? 'register' : 'login', x); setFormErr(errText(x, lang)); }
    } finally {
      setBusy(false);
    }
  };

  const extButtons = (
    <div className="col g2">
      <div className="grid c2 g2">
        <button type="button" className="btn btn-outline btn-lg" disabled={!telegram} title={telegram ? undefined : t.soon} onClick={() => external('telegram')}><I n="send" />Telegram</button>
        <button type="button" className="btn btn-outline btn-lg" disabled={!google} title={google ? undefined : t.soon} onClick={() => external('google')}><span className="mono fw7" aria-hidden="true">G</span>Google</button>
      </div>
      {!google && !telegram && <p className="t12 muted center">{t.soon}</p>}
    </div>
  );

  const emailForm = mailOn && (
    <form className="col g3" onSubmit={submitEmail} noValidate>
      <div className="field">
        <label className="label" htmlFor="em">{t.email}</label>
        <input id="em" type="email" inputMode="email" autoComplete="email" className={'input' + (emailErr ? ' is-error' : '')} placeholder={t.emailPh} value={email} maxLength={200}
          onChange={(e) => { setEmail(e.target.value); setEmailErr(''); }} aria-invalid={!!emailErr} aria-describedby={emailErr ? 'em-e' : undefined} style={{ fontSize: 16, height: 46 }} />
        {emailErr && <p className="ferr" id="em-e"><I n="alert" s={12} />{emailErr}</p>}
      </div>
      <button type="submit" className="btn btn-outline btn-lg w100" disabled={emailBusy}>{emailBusy ? <I n="loader" className="spin" /> : <I n="mail" />}{t.getLink}</button>
    </form>
  );

  const phoneForm = (
    <form className="col g6" onSubmit={submit} noValidate>
      <div className="col g4">
        <div className="field">
          <label className="label" htmlFor="ph">{t.phone}</label>
          <div className={'ig' + (phoneErr ? ' is-error' : '')}>
            <span className="add mono">+998</span>
            <input id="ph" type="tel" inputMode="numeric" autoComplete="tel-national" className="mono" placeholder="90 123-45-67" value={phone}
              onChange={(e) => { setPhone(maskPhone(e.target.value).slice(5)); setPhoneErr(''); setPhoneTaken(false); setLocked(false); }}
              aria-invalid={!!phoneErr} aria-describedby="ph-h" style={{ fontSize: 16, height: 46 }} />
          </div>
          {phoneErr ? (
            <p className="ferr" id="ph-h"><I n="alert" s={12} />{phoneErr}{phoneTaken && <> <Link to={'/login' + keepNext}>{t.toLogin}</Link></>}</p>
          ) : <p className="help" id="ph-h">{t.phoneHelp}</p>}
        </div>

        <div className="field">
          <label className="label" htmlFor="pw">{signup ? t.newPassword : t.password}</label>
          <div className={'ig' + (pwErr ? ' is-error' : '')}>
            <input id="pw" type={showPw ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} value={password} maxLength={128}
              onChange={(e) => { setPassword(e.target.value); setPwErr(''); }} aria-invalid={!!pwErr} aria-describedby="pw-h" style={{ fontSize: 16, height: 46 }} />
            <button type="button" className="btn btn-ghost btn-icon ig-btn" onClick={() => setShowPw(!showPw)} aria-label={showPw ? t.hide : t.show} aria-pressed={showPw}><I n={showPw ? 'eye-off' : 'eye'} /></button>
          </div>
          {pwErr ? <p className="ferr" id="pw-h"><I n="alert" s={12} />{pwErr}</p> : signup ? <p className="help" id="pw-h">{t.pwHelp}</p> : <span id="pw-h" hidden />}
        </div>

        {signup && !extOn && <div ref={consentRef}><Consent t={t} checked={consent} onChange={(v) => { setConsent(v); setConsentErr(false); }} err={consentErr} /></div>}
      </div>

      {locked && <div className="alert a-err" role="alert"><I n="lock" /><div className="col g1"><p className="fw6">{t.lockTitle}</p><p className="muted">{t.lockText}</p></div></div>}
      {formErr && <div className="alert a-err" role="alert"><I n="alert" /><p>{formErr}</p></div>}

      <button type="submit" className="btn btn-primary btn-lg w100" disabled={busy || locked}>{busy && <I n="loader" className="spin" />}{signup ? t.signup : t.login}</button>
    </form>
  );

  const divider = (text: string) => <div className="row g3"><span className="hr grow" /><span className="t12 muted">{text}</span><span className="hr grow" /></div>;

  return (
    <AuthShell>
      {step === 'form' && (
        <div className="card-b col g6">
          <div className="col g2">
            <h1 className="t24 fw7">{signup ? t.sTitle : t.title}</h1>
            <p className="muted">{extOn ? (signup ? t.sSubtitle : t.subtitle) : (signup ? t.sSubtitlePhone : t.subtitlePhone)}</p>
          </div>

          {extOn ? (
            <>
              {/* есть хотя бы один способ «в один тап»: они сверху, телефон и пароль — ниже */}
              {signup && <div ref={consentRef}><Consent t={t} checked={consent} onChange={(v) => { setConsent(v); setConsentErr(false); }} err={consentErr} /></div>}
              {(google || telegram) && extButtons}
              {(google || telegram) && mailOn && divider(t.or)}
              {emailForm}
              {divider(t.orPhone)}
              {phoneForm}
            </>
          ) : (
            <>
              {phoneForm}
              {divider(t.or)}
              {extButtons}
            </>
          )}

          <p className="center">
            <span className="muted">{signup ? t.hasAccount : t.noAccount}</span>{' '}
            <Link to={(signup ? '/login' : '/signup') + keepNext}>{signup ? t.toLogin : t.toSignup}</Link>
          </p>
          {!signup && <p className="t12 muted center">{t.offerA} <Link to="/terms">{t.offer}</Link> {t.offerB} <Link to="/privacy">{t.privacyL}</Link>.</p>}
        </div>
      )}

      {step === 'sent' && <EmailSent t={t} email={email.trim()} onBack={() => setStep('form')}
        onResend={async () => { try { await sendLink(); } catch (x) { console.error('magic link resend', x); setEmailErr(errText(x, lang)); setStep('form'); } }} />}

      {step === 'mfa' && <MfaStep t={t} onExpired={() => { setPassword(''); setFormErr(errText(new ApiErr(404, 'mfa_expired'), lang)); setStep('form'); }}
        onDone={async (o) => { await refresh(); nav(safeNext(o.next) !== '/app' ? safeNext(o.next) : next, { replace: true }); }} />}

      {step === 'ok' && <Created t={t} onContinue={() => setStep('onb')} />}
      {step === 'onb' && me && <Onboarding next={next} me={me} />}
    </AuthShell>
  );
}

type CbStep = 'busy' | 'error' | 'pending' | 'mfa' | 'ok' | 'onb';

/**
 * /auth/google|telegram?result=new|pending или error=…  — после редиректа сервера;
 * /auth/email?token=…                      — ссылка из письма → POST /api/auth/email/confirm (одноразовая).
 */
export function AuthCallback() {
  const t = useT(T);
  const { lang } = usePrefs();
  const { me, refresh } = useAuth();
  const { provider = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [step, setStep] = useState<CbStep>('busy');
  const [err, setErr] = useState('');
  const [next, setNext] = useState(safeNext(params.get('next')));
  const [pending, setPending] = useState<{ provider: string; label: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [consentErr, setConsentErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  useTitle(t.docLogin);

  const fail = (x: unknown) => {
    setErr(errText(x, lang));
    setStep('error');
  };

  const handle = async (o: AuthOutcome) => {
    const to = safeNext(o.next);
    setNext(to);
    if (o.result === 'linked') { nav('/app/settings?linked=' + provider, { replace: true }); return; }
    if (o.result === 'mfa') { setStep('mfa'); return; }
    if (o.result === 'pending') {
      setPending(await api.get<{ provider: string; label: string }>('/auth/pending'));
      setStep('pending');
      return;
    }
    await refresh();
    if (o.result === 'new') setStep('ok');
    else nav(to, { replace: true });
  };

  useEffect(() => {
    // StrictMode вызывает эффект дважды, а ссылка из письма одноразовая
    if (started.current) return;
    started.current = true;
    const run = async () => {
      if (provider === 'email') {
        const token = params.get('token') || '';
        window.history.replaceState(null, '', '/auth/email'); // токен не оставляем в адресе и истории
        await handle(await api.post<AuthOutcome>('/auth/email/confirm', { token }));
      } else if (provider === 'google' || provider === 'telegram') {
        const e = params.get('error');
        if (e) throw new ApiErr(400, e);
        const r = params.get('result');
        if (r !== 'new' && r !== 'pending' && r !== 'mfa') throw new ApiErr(400, 'state_invalid');
        await handle({ result: r, next: params.get('next') || '/app' });
      } else {
        throw new ApiErr(404, 'not_found');
      }
    };
    run().catch((x) => {
      if (!(x instanceof ApiErr)) console.error('auth callback', x);
      fail(x);
    });
  }, []);

  const complete = async (e: FormEvent) => {
    e.preventDefault();
    if (!consent) { setConsentErr(true); return; }
    setBusy(true);
    try {
      await handle(await api.post<AuthOutcome>('/auth/complete', { consent: true, lang }));
    } catch (x) {
      if (!(x instanceof ApiErr)) console.error('auth complete', x);
      fail(x);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      {step === 'busy' && (
        <div className="card-b col g4" style={{ padding: '48px 32px', alignItems: 'center', textAlign: 'center' }} aria-busy="true">
          <I n="loader" s={32} className="spin acc" />
          <p className="t16 fw6">{t.checking}</p>
        </div>
      )}
      {step === 'error' && (
        <div className="card-b col g4" style={{ padding: '48px 32px', alignItems: 'center', textAlign: 'center' }} role="alert">
          <span className="stub-ico err"><I n="alert" s={24} /></span>
          <h1 className="t20 fw6">{t.failTitle}</h1>
          <p className="muted">{err}</p>
          <Link to={'/login' + (next !== '/app' ? '?next=' + encodeURIComponent(next) : '')} replace className="btn btn-primary w100">{t.toLoginBtn}</Link>
        </div>
      )}
      {step === 'pending' && pending && (
        <form className="card-b col g6" onSubmit={complete} noValidate>
          <div className="col g2">
            <h1 className="t24 fw7">{t.pendTitle}</h1>
            <p className="muted">{t.pendText(pending.provider === 'email' ? pending.label : `${t.via[pending.provider] ?? pending.provider} (${pending.label})`)}</p>
          </div>
          <Consent t={t} checked={consent} onChange={(v) => { setConsent(v); setConsentErr(false); }} err={consentErr} id="pcs" />
          <button type="submit" className="btn btn-primary btn-lg w100" disabled={busy}>{busy && <I n="loader" className="spin" />}{t.pendCreate}</button>
          <p className="t12 muted">{t.pendHave}</p>
          <Link to="/login" replace className="btn btn-ghost">{t.toLoginBtn}</Link>
        </form>
      )}
      {step === 'mfa' && <MfaStep t={t} onExpired={fail} onDone={async (o) => { setNext(safeNext(o.next)); await handle(o); }} />}
      {step === 'ok' && <Created t={t} onContinue={() => setStep('onb')} />}
      {step === 'onb' && me && <Onboarding next={next} me={me} />}
    </AuthShell>
  );
}

// Вход и регистрация — порт prototype/Auth.dc.html. Сейчас API умеет вход по телефону и паролю
// (POST /api/auth/login, /api/auth/register); SMS-код, Telegram и Google включатся, когда появятся ключи
// (флаги в GET /api/config). После регистрации — знакомство: имя и язык → PATCH /api/me.
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { usePrefs, useT, type Lang } from '../lib/prefs';
import { useAuth } from '../lib/auth';
import { api, ApiErr, type Me } from '../lib/api';
import { errText } from '../lib/errors';
import { maskPhone } from '../lib/format';
import { I, Logo } from '../components/ui';
import { LangThemeButtons, useTitle } from '../components/Public';
import '../styles/pages-public.css';

const T = {
  ru: {
    docLogin: 'Вход — qr2.uz', docSignup: 'Регистрация — qr2.uz',
    title: 'Вход в qr2.uz', subtitle: 'Введите номер телефона и пароль от кабинета.',
    sTitle: 'Регистрация в qr2.uz', sSubtitle: 'Номер телефона будет логином. Пароль — не короче 8 символов.',
    phone: 'Номер телефона', phoneHelp: 'Только номера операторов Узбекистана', phoneErr: 'Введите 9 цифр номера после +998',
    password: 'Пароль', newPassword: 'Придумайте пароль', pwHelp: 'Не короче 8 символов', pwEmpty: 'Введите пароль', show: 'Показать пароль', hide: 'Скрыть пароль',
    login: 'Войти', signup: 'Создать аккаунт', noAccount: 'Нет аккаунта?', toSignup: 'Зарегистрироваться', hasAccount: 'Уже есть аккаунт?', toLogin: 'Войти',
    or: 'или', soon: 'Вход через Telegram и Google появится позже', unavailable: 'скоро',
    consentA: 'Я принимаю условия', offer: 'публичной оферты', consentB: 'и', privacy: 'политики конфиденциальности', consentErr: 'Без согласия зарегистрироваться нельзя',
    offerA: 'Продолжая, вы принимаете условия', offerB: 'и', privacyL: 'политики конфиденциальности',
    lockTitle: 'Слишком много попыток', lockText: 'Вход временно заблокирован на 15 минут. Попробуйте позже.',
    okTitle: 'Аккаунт создан', okText: 'Остался один шаг — расскажите немного о себе.', continue: 'Продолжить',
    onbStep: 'Шаг 1 из 1', onbTitle: 'Давайте познакомимся', onbSub: 'Имя будет видно в кабинете. Всё можно изменить в настройках.',
    name: 'Как к вам обращаться', namePh: 'Например, Дилноза', lang: 'Язык интерфейса', skip: 'Пропустить', finish: 'Перейти в кабинет',
  },
  uz: {
    docLogin: 'Kirish — qr2.uz', docSignup: 'Ro‘yxatdan o‘tish — qr2.uz',
    title: 'qr2.uz’ga kirish', subtitle: 'Telefon raqamingiz va kabinet parolini kiriting.',
    sTitle: 'qr2.uz’da ro‘yxatdan o‘tish', sSubtitle: 'Telefon raqami login bo‘ladi. Parol kamida 8 ta belgidan iborat bo‘lsin.',
    phone: 'Telefon raqami', phoneHelp: 'Faqat O‘zbekiston operatorlari raqamlari', phoneErr: '+998 dan keyin raqamning 9 ta raqamini kiriting',
    password: 'Parol', newPassword: 'Parol o‘ylab toping', pwHelp: 'Kamida 8 ta belgi', pwEmpty: 'Parolni kiriting', show: 'Parolni ko‘rsatish', hide: 'Parolni yashirish',
    login: 'Kirish', signup: 'Akkaunt yaratish', noAccount: 'Akkauntingiz yo‘qmi?', toSignup: 'Ro‘yxatdan o‘tish', hasAccount: 'Akkauntingiz bormi?', toLogin: 'Kirish',
    or: 'yoki', soon: 'Telegram va Google orqali kirish keyinroq qo‘shiladi', unavailable: 'tez orada',
    consentA: 'Men', offer: 'ommaviy oferta', consentB: 'va', privacy: 'maxfiylik siyosati shartlarini qabul qilaman', consentErr: 'Roziliksiz ro‘yxatdan o‘tib bo‘lmaydi',
    offerA: 'Davom etish orqali siz', offerB: 'va', privacyL: 'maxfiylik siyosati shartlarini qabul qilasiz',
    lockTitle: 'Urinishlar juda ko‘p', lockText: 'Kirish 15 daqiqaga vaqtincha bloklandi. Keyinroq urinib ko‘ring.',
    okTitle: 'Akkaunt yaratildi', okText: 'Bitta qadam qoldi — o‘zingiz haqingizda biroz aytib bering.', continue: 'Davom etish',
    onbStep: '1-qadam, jami 1', onbTitle: 'Keling, tanishamiz', onbSub: 'Ism kabinetda ko‘rinadi. Hammasini sozlamalarda o‘zgartirish mumkin.',
    name: 'Sizga qanday murojaat qilaylik', namePh: 'Masalan, Dilnoza', lang: 'Interfeys tili', skip: 'O‘tkazib yuborish', finish: 'Kabinetga o‘tish',
  },
};

/** ?next= — только свои пути (не «//evil», не «https://…»). */
function safeNext(v: string | null): string {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : '/app';
}

type Step = 'form' | 'ok' | 'onb';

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

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const { me, loading, config, setMe } = useAuth();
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

  // уже вошли — сразу в кабинет (но не посреди знакомства после регистрации)
  if (!loading && me && step === 'form') return <Navigate to={next} replace />;

  const resetErrs = () => { setPhoneErr(''); setPhoneTaken(false); setPwErr(''); setConsentErr(false); setFormErr(''); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    resetErrs();
    const digits = phone.replace(/\D/g, '');
    let bad = false;
    if (digits.length !== 9) { setPhoneErr(t.phoneErr); bad = true; }
    if (!password) { setPwErr(t.pwEmpty); bad = true; }
    else if (signup && password.length < 8) { setPwErr(errText(new ApiErr(422, 'password_short'), lang)); bad = true; }
    if (signup && !consent) { setConsentErr(true); bad = true; }
    if (bad) return;
    setBusy(true);
    try {
      const body = { phone: '998' + digits, password, ...(signup ? { consent: true, lang } : {}) };
      const m = await api.post<Me>(signup ? '/auth/register' : '/auth/login', body);
      if (signup) { setStep('ok'); setMe(m); }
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

  const extOn = !!config && (config.auth.telegram || config.auth.google);

  return (
    <div className="stage" style={{ display: 'flex', flexDirection: 'column', background: 'var(--surface)' }}>
      <header className="pub-h" style={{ background: 'transparent', borderBottom: 0 }}>
        <div className="container row g2">
          <Logo />
          <div className="row g1 mla"><LangThemeButtons /></div>
        </div>
      </header>

      <main style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 16px 64px' }}>
        <div className="card auth-card">
          {step === 'form' && (
            <form className="card-b col g6" onSubmit={submit} noValidate>
              <div className="col g2">
                <h1 className="t24 fw7">{signup ? t.sTitle : t.title}</h1>
                <p className="muted">{signup ? t.sSubtitle : t.subtitle}</p>
              </div>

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
                    <p className="ferr" id="ph-h"><I n="alert" s={12} />{phoneErr}{phoneTaken && <> <Link to={'/login' + (params.get('next') ? '?next=' + encodeURIComponent(next) : '')}>{t.toLogin}</Link></>}</p>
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

                {signup && (
                  <div className="field">
                    <label className="auth-check">
                      <input type="checkbox" className="check" checked={consent} onChange={(e) => { setConsent(e.target.checked); setConsentErr(false); }} aria-invalid={consentErr} aria-describedby={consentErr ? 'cs-e' : undefined} />
                      <span>{t.consentA} <Link to="/terms" target="_blank">{t.offer}</Link> {t.consentB} <Link to="/privacy" target="_blank">{t.privacy}</Link></span>
                    </label>
                    {consentErr && <p className="ferr" id="cs-e"><I n="alert" s={12} />{t.consentErr}</p>}
                  </div>
                )}
              </div>

              {locked && <div className="alert a-err" role="alert"><I n="lock" /><div className="col g1"><p className="fw6">{t.lockTitle}</p><p className="muted">{t.lockText}</p></div></div>}
              {formErr && <div className="alert a-err" role="alert"><I n="alert" /><p>{formErr}</p></div>}

              <button type="submit" className="btn btn-primary btn-lg w100" disabled={busy || locked}>{busy && <I n="loader" className="spin" />}{signup ? t.signup : t.login}</button>

              <div className="row g3"><span className="hr grow" /><span className="t12 muted">{t.or}</span><span className="hr grow" /></div>
              <div className="col g2">
                <div className="grid c2 g2">
                  <button type="button" className="btn btn-outline btn-lg" disabled={!config?.auth.telegram} title={config?.auth.telegram ? undefined : t.soon}><I n="send" />Telegram</button>
                  <button type="button" className="btn btn-outline btn-lg" disabled={!config?.auth.google} title={config?.auth.google ? undefined : t.soon}><span className="mono fw7" aria-hidden="true">G</span>Google</button>
                </div>
                {!extOn && <p className="t12 muted center">{t.soon}</p>}
              </div>

              <p className="center">
                <span className="muted">{signup ? t.hasAccount : t.noAccount}</span>{' '}
                <Link to={(signup ? '/login' : '/signup') + (params.get('next') ? '?next=' + encodeURIComponent(next) : '')}>{signup ? t.toLogin : t.toSignup}</Link>
              </p>
              {!signup && <p className="t12 muted center">{t.offerA} <Link to="/terms">{t.offer}</Link> {t.offerB} <Link to="/privacy">{t.privacyL}</Link>.</p>}
            </form>
          )}

          {step === 'ok' && (
            <div className="card-b col g4" style={{ padding: '48px 32px', alignItems: 'center', textAlign: 'center' }} role="status">
              <span className="stub-ico" style={{ color: 'var(--success)' }}><I n="ok" s={24} /></span>
              <p className="t20 fw6">{t.okTitle}</p>
              <p className="muted">{t.okText}</p>
              <button type="button" className="btn btn-primary w100" onClick={() => setStep('onb')} autoFocus>{t.continue}</button>
            </div>
          )}

          {step === 'onb' && me && <Onboarding next={next} me={me} />}
        </div>
      </main>
    </div>
  );
}

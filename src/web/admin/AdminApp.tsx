// Админка root.qr2.uz: вход (телефон + пароль) → 2FA (настройка или код) → оболочка с разделами.
// Оболочка — те же классы, что у кабинета (sidebar/topbar/bottom bar), с пометкой «Админ».
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router';
import { PrefsProvider, usePrefs } from '../lib/prefs';
import { api, ApiErr } from '../lib/api';
import { maskPhone, fmtDateTime } from '../lib/format';
import { Toasts, toast } from '../lib/toast';
import { Avatar } from '../components/Avatar';
import { BrandMark, I, Menu, MenuItem, MenuSep, Modal } from '../components/ui';
import { ThemeSeg } from '../components/Public';
import { QrCode } from '../components/QrCode';
import { QR_DEFAULTS } from '../lib/qr';
import { adm, admErr, AUTH_EVENT, userName, type Session } from './api';

const Summary = lazy(() => import('./Summary'));
const Users = lazy(() => import('./Users'));
const UserCardPage = lazy(() => import('./UserCard'));
const Events = lazy(() => import('./Events'));
const Reports = lazy(() => import('./Reports'));
const Audit = lazy(() => import('./Audit'));

function Blank() {
  return <div className="stage" aria-busy="true" />;
}

export function AdminApp() {
  return (
    <PrefsProvider>
      <BrowserRouter>
        <Gate />
        <Toasts />
      </BrowserRouter>
    </PrefsProvider>
  );
}

/** Шлюз: нет сессии — вход; 2FA не настроена — только настройка; не подтверждена — ввод кода. */
function Gate() {
  const [s, setS] = useState<Session | null | 'none'>(null);
  const [err, setErr] = useState<unknown>(null);
  const check = useCallback(async () => {
    try {
      // напрямую, не через adm: 401 здесь — нормальное состояние «не вошли», а не повод перепроверять
      setS(await api.get<Session>('/admin/session'));
      setErr(null);
    } catch (e) {
      if (e instanceof ApiErr && (e.status === 401 || e.status === 403)) setS('none');
      else { console.error('admin session', e); setErr(e); }
    }
  }, []);
  useEffect(() => {
    void check();
    const on = () => { void check(); };
    window.addEventListener(AUTH_EVENT, on);
    return () => window.removeEventListener(AUTH_EVENT, on);
  }, [check]);
  if (err) return <Center><div className="card-b col g3 center"><p className="t16 fw6">Не удалось связаться с сервером</p><p className="muted">{admErr(err)}</p><button type="button" className="btn btn-outline" onClick={() => void check()}><I n="refresh" />Повторить</button></div></Center>;
  if (s === null) return <Blank />;
  if (s === 'none') return <Login onDone={check} />;
  if (s.state === 'setup') return <Setup s={s} onDone={check} />;
  if (s.state === 'verify') return <Verify s={s} onDone={check} />;
  return <Shell s={s} />;
}

async function logout() {
  try { await api.post('/admin/auth/logout'); } catch (e) { console.error('logout', e); }
  window.location.assign('/');
}

function AdminMark() {
  return (
    <span className="row g2 adm-mark">
      <span className="logo" aria-label="QR2.uz"><span className="lqr">QR</span><BrandMark className="lq" /><span className="ltld">.uz</span></span>
      <span className="badge b-err adm-badge"><I n="shield" s={12} />Админ</span>
    </span>
  );
}

function Center({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="stage adm-center">
      <header className="row g2 adm-center-h"><AdminMark /><div className="mla"><ThemeSeg /></div></header>
      <main className="adm-center-m"><div className={'card adm-auth' + (wide ? ' is-wide' : '')}>{children}</div></main>
    </div>
  );
}

// ── вход ──────────────────────────────────────────────────────
const TG_TEXT = {
  ru: {
    button: 'Войти через Telegram', or: 'или',
    errors: {
      bad_credentials: 'Не удалось войти через Telegram.', state_invalid: 'Сессия входа устарела. Попробуйте ещё раз.', cancelled: 'Вход через Telegram отменён.',
      rate_limited: 'Слишком много попыток. Подождите и повторите.', provider_disabled: 'Вход через Telegram недоступен.', telegram_invalid: 'Не удалось войти через Telegram.',
    } as Record<string, string>,
  },
  uz: {
    button: 'Telegram orqali kirish', or: 'yoki',
    errors: {
      bad_credentials: 'Telegram orqali kirib bo‘lmadi.', state_invalid: 'Kirish seansi eskirdi. Qayta urinib ko‘ring.', cancelled: 'Telegram orqali kirish bekor qilindi.',
      rate_limited: 'Urinishlar juda ko‘p. Biroz kutib, qayta urinib ko‘ring.', provider_disabled: 'Telegram orqali kirish mavjud emas.', telegram_invalid: 'Telegram orqali kirib bo‘lmadi.',
    } as Record<string, string>,
  },
};

function Login({ onDone }: { onDone(): Promise<void> }) {
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [tg, setTg] = useState(false);
  const { lang } = usePrefs();
  const tx = TG_TEXT[lang];
  useEffect(() => {
    api.get<{ telegram: boolean }>('/admin/auth/config').then((r) => setTg(r.telegram), (x) => console.error('admin auth config', x));
    // возврат с /api/admin/auth/telegram/callback с ошибкой: ?tg_error=…
    const q = new URLSearchParams(window.location.search);
    const code = q.get('tg_error');
    if (code) {
      toast(tx.errors[code] ?? tx.errors.telegram_invalid, { kind: 'err', ms: 5000 });
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api.post('/admin/auth/login', { phone, password });
      await onDone();
    } catch (x) {
      console.error('admin login', x);
      setErr(admErr(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Center>
      <form className="card-b col g4" onSubmit={submit} noValidate>
        <div className="col g1"><h1 className="t20 fw7">Вход в админку</h1><p className="muted">Только для владельца сервиса. После пароля — код из приложения-аутентификатора.</p></div>
        <div className="field"><label className="label" htmlFor="ap">Телефон</label><input id="ap" className="input mono" inputMode="tel" autoComplete="username" value={phone} onChange={(e) => { setPhone(maskPhone(e.target.value)); setErr(''); }} /></div>
        <div className="field"><label className="label" htmlFor="apw">Пароль</label><input id="apw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setErr(''); }} /></div>
        {err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}
        <button type="submit" className="btn btn-primary w100" disabled={busy}>{busy && <I n="loader" className="spin" />}Войти</button>
        {tg && (
          <>
            <div className="row g3"><span className="hr grow" /><span className="t12 muted">{tx.or}</span><span className="hr grow" /></div>
            <button type="button" className="btn btn-outline w100" onClick={() => window.location.assign('/api/admin/auth/telegram/start')}><I n="send" />{tx.button}</button>
          </>
        )}
      </form>
    </Center>
  );
}

function CodeInput({ value, onChange, invalid, backup }: { value: string; onChange(v: string): void; invalid: boolean; backup?: boolean }) {
  return (
    <input id="code" className={'input input-lg mono adm-code' + (invalid ? ' is-error' : '')} inputMode={backup ? 'text' : 'numeric'} autoComplete="one-time-code" autoFocus
      placeholder={backup ? 'xxxx-xxxx' : '000000'} maxLength={backup ? 12 : 6} value={value} aria-invalid={invalid}
      onChange={(e) => onChange(backup ? e.target.value.toLowerCase() : e.target.value.replace(/\D/g, ''))} />
  );
}

// ── настройка 2FA ─────────────────────────────────────────────
function Setup({ s, onDone }: { s: Session; onDone(): Promise<void> }) {
  const [data, setData] = useState<{ secret: string; otpauth: string } | null>(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const start = useCallback(async () => {
    try { setData(await adm.post('/2fa/setup')); } catch (e) { console.error('2fa setup', e); setErr(admErr(e)); }
  }, []);
  useEffect(() => { void start(); }, [start]);
  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) { setErr('Введите 6 цифр из приложения.'); return; }
    setBusy(true);
    setErr('');
    try {
      const r = await adm.post<{ backupCodes: string[] }>('/2fa/confirm', { code });
      setCodes(r.backupCodes);
    } catch (x) {
      console.error('2fa confirm', x);
      setErr(admErr(x));
      setCode('');
    } finally {
      setBusy(false);
    }
  };
  if (codes) return <Center wide><BackupCodes codes={codes} saved={saved} setSaved={setSaved} onContinue={() => void onDone()} /></Center>;
  return (
    <Center wide>
      <div className="card-b col g4">
        <div className="col g1"><h1 className="t20 fw7">Настройка двухфакторной защиты</h1><p className="muted">Без 2FA админка не откроется. Вход: {userName(s.user)}.</p></div>
        <ol className="col g4 adm-steps">
          <li className="col g2"><p className="fw6">1. Отсканируйте QR-код в приложении-аутентификаторе</p><p className="t12 muted">Google Authenticator, Яндекс Ключ, 1Password, Microsoft Authenticator и др.</p>
            <div className="adm-qr">{data ? <QrCode text={data.otpauth} size={200} o={QR_DEFAULTS} aria="QR-код для приложения-аутентификатора" /> : <div className="sk" style={{ width: 200, height: 200 }} />}</div>
          </li>
          <li className="col g2"><p className="fw6">2. Или введите ключ вручную</p>
            <div className="row g2 adm-secret"><code className="mono selectable grow">{data ? data.secret.replace(/(.{4})/g, '$1 ').trim() : '…'}</code>
              {data && <button type="button" className="btn btn-outline btn-sm" onClick={() => { navigator.clipboard.writeText(data.secret).then(() => toast('Ключ скопирован'), (x) => console.error('copy', x)); }}><I n="copy" />Копировать</button>}
            </div>
            <p className="t12 muted">Тип — по времени (TOTP), 6 цифр, 30 секунд.</p>
          </li>
          <li>
            <form className="col g2" onSubmit={confirm} noValidate>
              <label className="fw6" htmlFor="code">3. Введите код из приложения</label>
              <div className="row g2 wrap"><CodeInput value={code} onChange={(v) => { setCode(v); setErr(''); }} invalid={!!err} />
                <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !data}>{busy && <I n="loader" className="spin" />}Подтвердить</button></div>
              {err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}
            </form>
          </li>
        </ol>
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => void logout()}><I n="logout" />Выйти</button>
      </div>
    </Center>
  );
}

export function BackupCodes({ codes, saved, setSaved, onContinue, cta = 'Открыть админку' }: { codes: string[]; saved: boolean; setSaved(v: boolean): void; onContinue(): void; cta?: string }) {
  const text = 'QR2.uz — резервные коды 2FA админки (каждый — один раз)\n\n' + codes.join('\n') + '\n';
  return (
    <div className="card-b col g4">
      <div className="col g1"><span className="stub-ico" style={{ color: 'var(--success)' }}><I n="ok" s={24} /></span><h1 className="t20 fw7">2FA включена. Сохраните резервные коды</h1>
        <p className="muted">Если потеряете телефон, войти можно одним из этих кодов. Каждый код работает один раз. Больше мы их не покажем.</p></div>
      <div className="adm-codes selectable" aria-label="Резервные коды">{codes.map((c) => <code key={c} className="mono">{c}</code>)}</div>
      <div className="row g2 wrap">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => { navigator.clipboard.writeText(text).then(() => toast('Коды скопированы'), (x) => console.error('copy', x)); }}><I n="copy" />Копировать</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
          a.download = 'qr2-admin-backup-codes.txt';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}><I n="download" />Скачать .txt</button>
      </div>
      <label className="row g3 adm-check"><input type="checkbox" className="check" checked={saved} onChange={(e) => setSaved(e.target.checked)} /><span>Я сохранил коды в надёжном месте</span></label>
      <button type="button" className="btn btn-primary w100" disabled={!saved} onClick={onContinue}>{cta}</button>
    </div>
  );
}

// ── ввод кода ─────────────────────────────────────────────────
function Verify({ s, onDone }: { s: Session; onDone(): Promise<void> }) {
  const [code, setCode] = useState('');
  const [backup, setBackup] = useState(false);
  const [err, setErr] = useState(s.lockedUntil ? `Ввод кода заблокирован до ${fmtDateTime(s.lockedUntil).slice(11)}.` : '');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!backup && code.length !== 6) { setErr('Введите 6 цифр из приложения.'); return; }
    setBusy(true);
    setErr('');
    try {
      const r = await adm.post<{ method: string }>('/2fa/verify', { code });
      if (r.method === 'backup') toast('Вход по резервному коду — этот код больше не действует', { kind: 'info', ms: 5000 });
      await onDone();
    } catch (x) {
      console.error('2fa verify', x);
      setErr(admErr(x));
      setCode('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Center>
      <form className="card-b col g4" onSubmit={submit} noValidate>
        <div className="col g1"><span className="stub-ico"><I n="shield" s={24} /></span><h1 className="t20 fw7">Код подтверждения</h1>
          <p className="muted">{backup ? 'Введите один из резервных кодов — он сработает один раз.' : 'Откройте приложение-аутентификатор и введите 6 цифр для QR2.uz.'}</p></div>
        <div className="field"><label className="label" htmlFor="code">{backup ? 'Резервный код' : 'Код из приложения'}</label><CodeInput value={code} onChange={(v) => { setCode(v); setErr(''); }} invalid={!!err} backup={backup} /></div>
        {err && <p className="ferr" role="alert"><I n="alert" s={12} />{err}</p>}
        <button type="submit" className="btn btn-primary w100" disabled={busy}>{busy && <I n="loader" className="spin" />}Подтвердить</button>
        <div className="row between wrap g2">
          <button type="button" className="btn btn-link btn-sm" onClick={() => { setBackup(!backup); setCode(''); setErr(''); }}>{backup ? 'Код из приложения' : 'Нет доступа к телефону?'}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void logout()}><I n="logout" />Выйти</button>
        </div>
        <p className="t12 muted">Вход: {userName(s.user)}. После 5 неверных кодов ввод блокируется на 15 минут.</p>
      </form>
    </Center>
  );
}

// ── оболочка ──────────────────────────────────────────────────
/** [ключ, путь, иконка, подпись, короткая подпись для нижнего меню телефона] */
const NAV: [string, string, string, string, string?][] = [
  ['summary', '/', 'dashboard', 'Сводка'],
  ['users', '/users', 'users', 'Пользователи', 'Клиенты'],
  ['events', '/events', 'history', 'Что делают'],
  ['reports', '/reports', 'ban', 'Жалобы'],
  ['audit', '/audit', 'list-check', 'Журнал'],
  ['settings', '/settings', 'settings', 'Настройки'],
];

function activeKey(path: string): string {
  const hit = [...NAV].reverse().find(([, href]) => href !== '/' && path.startsWith(href));
  return hit ? hit[0] : 'summary';
}

function Shell({ s }: { s: Session }) {
  const loc = useLocation();
  const active = activeKey(loc.pathname);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="stage adm">
      <div className="shell">
        <aside className="sidebar">
          <div style={{ height: 40, padding: '0 12px', marginBottom: 12, display: 'flex', alignItems: 'center' }}><Link to="/" className="adm-home"><AdminMark /></Link></div>
          <nav className="col g1" aria-label="Разделы админки">
            {NAV.map(([k, href, icon, label]) => (
              <Link key={k} to={href} className={'nav-item' + (k === active ? ' is-on' : '')} aria-current={k === active ? 'page' : undefined} title={label}><I n={icon} s={20} /><span className="nl">{label}</span></Link>
            ))}
          </nav>
        </aside>
        <div className="main">
          <header className="topbar">
            <Link to="/" className="mb adm-home"><AdminMark /></Link>
            <span className="dk muted t12">Панель владельца QR2.uz</span>
            <div className="row g2 mla">
              <Menu width={260} trigger={<button type="button" className="btn btn-ghost btn-sm tap" aria-label="Профиль"><Avatar src={s.user.avatar}><I n="shield" /></Avatar><I n="chev-d" s={12} className="dk muted" /></button>}>
                <div className="col g1 p3"><p className="fw6">{userName(s.user)}</p><p className="t12 muted">Выход после суток без активности</p></div>
                <MenuSep />
                <MenuItem className="menu-item" onSelect={() => regenCodes()}><I n="key" />Новые резервные коды</MenuItem>
                <MenuItem className="menu-item danger" onSelect={() => { void logout(); }}><I n="logout" />Выйти</MenuItem>
              </Menu>
            </div>
          </header>
          <Suspense fallback={<main className="content" aria-busy="true" />}>
            <Routes>
              <Route path="/" element={<Summary />} />
              <Route path="/users" element={<Users />} />
              <Route path="/users/:id" element={<UserCardPage />} />
              <Route path="/events" element={<Events />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/audit" element={<Audit />} />
              <Route path="/settings" element={<AdminSettings s={s} />} />
              <Route path="*" element={<main className="content"><div className="card empty"><p className="t16 fw6">Раздел не найден</p><Link to="/" className="btn btn-outline">К сводке</Link></div></main>} />
            </Routes>
          </Suspense>
        </div>
        <div className="mb">
          <nav className="row g0 adm-bottom" aria-label="Навигация">
            {NAV.map(([k, href, icon, label, short]) => (
              <Link key={k} to={href} aria-current={k === active ? 'page' : undefined} className={k === active ? 'is-on' : ''} title={label}><I n={icon} s={20} /><span>{short ?? label}</span></Link>
            ))}
          </nav>
        </div>
      </div>
      <RegenDialogHost />
    </div>
  );
}

function AdminSettings({ s }: { s: Session }) {
  return (
    <main className="content col g4">
      <h1 className="t20 fw7">Настройки</h1>
      <section className="card"><div className="card-b col g3">
        <div className="col g1"><h2 className="t16 fw6">Тема</h2><p className="t12 muted">Хранится на этом устройстве.</p></div>
        <div><ThemeSeg labels /></div>
      </div></section>
      <section className="card"><div className="card-b col g2">
        <h2 className="t16 fw6">Безопасность</h2>
        <div className="col g1 t12"><span className="muted">2FA подтверждена до</span><span className="fw5 tnum">{s.mfaUntil ? fmtDateTime(s.mfaUntil) : '—'}</span></div>
        {s.backupLeft !== null && <p className={'t12 ' + (s.backupLeft <= 3 ? 'err' : 'muted')}>Резервных кодов: {s.backupLeft}</p>}
        <p className="t12 muted">Выход после суток без активности.</p>
        <div><button type="button" className="btn btn-outline btn-sm" onClick={() => regenCodes()}><I n="key" />Новые резервные коды</button></div>
      </div></section>
    </main>
  );
}

// новые резервные коды — из меню профиля: подтверждение диалогом, затем показ кодов
let openRegen: (() => void) | null = null;
function regenCodes() { openRegen?.(); }

function RegenDialogHost() {
  const [step, setStep] = useState<'' | 'ask' | 'codes'>('');
  const [codes, setCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { openRegen = () => { setSaved(false); setStep('ask'); }; return () => { openRegen = null; }; }, []);
  const go = async () => {
    setBusy(true);
    try {
      const r = await adm.post<{ backupCodes: string[] }>('/2fa/backup-codes');
      setCodes(r.backupCodes);
      setStep('codes');
    } catch (e) {
      console.error('backup codes', e);
      toast(admErr(e), { kind: 'err' });
      setStep('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Modal open={step === 'ask'} onClose={() => setStep('')} title="Новые резервные коды?" sub="Все старые резервные коды перестанут действовать."
        footer={<><button type="button" className="btn btn-outline" onClick={() => setStep('')}>Отмена</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void go()}>{busy && <I n="loader" className="spin" />}Выпустить</button></>} />
      <Modal open={step === 'codes'} onClose={() => { if (saved) setStep(''); }} label="Резервные коды">
        <BackupCodes codes={codes} saved={saved} setSaved={setSaved} cta="Готово" onContinue={() => { setStep(''); window.dispatchEvent(new Event(AUTH_EVENT)); }} />
      </Modal>
    </>
  );
}

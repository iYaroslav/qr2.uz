// Заглушки редиректора — порт prototype/Redirect.dc.html. Вид задаёт сервер (window.__QR2_STUB__, см. App.tsx)
// или маршрут «*» (notfound). Пароль: POST /api/r/:slug/unlock → { url }. Жалоба: POST /api/report.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { api, ApiErr } from '../lib/api';
import { errText } from '../lib/errors';
import { Toasts } from '../lib/toast';
import { I, Logo } from '../components/ui';
import { ReportDialog, useTitle } from '../components/Public';
import '../styles/pages-public.css';

type Kind = 'notfound' | 'expired' | 'password' | 'blocked' | 'disabled';

const T = {
  ru: {
    langCode: 'RU', langAria: 'Язык интерфейса', pw: 'Пароль', pwWrong: 'Неверный пароль. Проверьте раскладку и регистр.', pwEmpty: 'Введите пароль',
    lockTitle: 'Слишком много попыток', lockText: 'Ввод пароля заблокирован на 15 минут.', open: 'Открыть ссылку', show: 'Показать пароль', hide: 'Скрыть пароль',
    foot: 'QR2.uz — короткие ссылки и QR-коды', abuse: 'Пожаловаться на ссылку', home: 'На главную QR2.uz', create: 'Создать свою ссылку', reportErr: 'Сообщить об ошибке',
    goTitle: 'Пароль верный, открываем ссылку…', goText: 'Если ничего не произошло через пару секунд, нажмите кнопку ниже.', go: 'Перейти',
    c: {
      notfound: ['404', 'Ссылка не найдена', 'Возможно, в адресе опечатка или владелец удалил ссылку.'],
      expired: ['410', 'Срок действия ссылки истёк', 'Владелец ограничил время работы ссылки — она больше не открывается. Если ссылка нужна, попросите отправителя прислать новую.'],
      password: ['401', 'Ссылка защищена паролем', 'Введите пароль, который вам сообщил владелец ссылки.'],
      blocked: ['451', 'Ссылка заблокирована', 'Ссылка нарушает правила сервиса: например, ведёт на фишинговую страницу или вредоносный файл. Не вводите на таких сайтах пароли и данные карт.'],
      disabled: ['404', 'Ссылка отключена', 'Владелец временно отключил эту ссылку. Попробуйте позже или свяжитесь с тем, кто её прислал.'],
    } as Record<Kind, [string, string, string]>,
  },
  uz: {
    langCode: 'UZ', langAria: 'Interfeys tili', pw: 'Parol', pwWrong: 'Parol noto‘g‘ri. Klaviatura tili va harflar registrini tekshiring.', pwEmpty: 'Parolni kiriting',
    lockTitle: 'Urinishlar juda ko‘p', lockText: 'Parol kiritish 15 daqiqaga bloklandi.', open: 'Havolani ochish', show: 'Parolni ko‘rsatish', hide: 'Parolni yashirish',
    foot: 'QR2.uz — qisqa havolalar va QR-kodlar', abuse: 'Havola ustidan shikoyat', home: 'QR2.uz bosh sahifasi', create: 'O‘z havolangizni yarating', reportErr: 'Xato haqida xabar berish',
    goTitle: 'Parol to‘g‘ri, havola ochilmoqda…', goText: 'Bir necha soniyada hech narsa bo‘lmasa, quyidagi tugmani bosing.', go: 'O‘tish',
    c: {
      notfound: ['404', 'Havola topilmadi', 'Ehtimol, manzilda xato bor yoki egasi havolani o‘chirgan.'],
      expired: ['410', 'Havola muddati tugagan', 'Egasi havola muddatini cheklagan — u endi ochilmaydi. Havola kerak bo‘lsa, yuboruvchidan yangisini so‘rang.'],
      password: ['401', 'Havola parol bilan himoyalangan', 'Havola egasi bergan parolni kiriting.'],
      blocked: ['451', 'Havola bloklangan', 'Havola servis qoidalarini buzadi: masalan, fishing sahifasi yoki zararli faylga olib boradi. Bunday saytlarda parol va karta ma’lumotlarini kiritmang.'],
      disabled: ['404', 'Havola o‘chirilgan', 'Egasi bu havolani vaqtincha o‘chirib qo‘ygan. Keyinroq urinib ko‘ring yoki uni yuborgan kishiga murojaat qiling.'],
    } as Record<Kind, [string, string, string]>,
  },
};

const ICON: Record<Kind, string> = { notfound: 'unlink', expired: 'clock', password: 'lock', blocked: 'shield', disabled: 'power' };

function PasswordForm({ slug, onOpen }: { slug: string; onOpen(url: string): void }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pw) { setErr(t.pwEmpty); return; }
    setBusy(true);
    setErr('');
    try {
      const r = await api.post<{ url: string }>('/r/' + encodeURIComponent(slug) + '/unlock', { password: pw, qr: new URLSearchParams(window.location.search).has('qr') });
      onOpen(r.url);
    } catch (x) {
      const code = x instanceof ApiErr ? x.code : '';
      if (code === 'rate_limited') setLocked(true);
      else if (code === 'bad_password') setErr(t.pwWrong);
      else if (code === 'not_found') window.location.reload(); // ссылку успели отключить/удалить — сервер покажет нужную заглушку
      else { console.error('unlock', x); setErr(errText(x, lang)); }
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="col g3" onSubmit={submit} noValidate>
      <div className="field">
        <label className="label" htmlFor="pw">{t.pw}</label>
        <div className={'ig' + (err ? ' is-error' : '')}>
          <input id="pw" type={show ? 'text' : 'password'} autoComplete="off" value={pw} autoFocus disabled={locked}
            onChange={(e) => { setPw(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'pw-h' : undefined} />
          <button type="button" className="btn btn-ghost btn-icon ig-btn" onClick={() => setShow(!show)} aria-label={show ? t.hide : t.show} aria-pressed={show}><I n={show ? 'eye-off' : 'eye'} /></button>
        </div>
        {err && <p className="ferr" id="pw-h"><I n="alert" s={12} />{err}</p>}
      </div>
      {locked && <div className="alert a-err" role="alert"><I n="lock" /><div className="col g1"><p className="fw6">{t.lockTitle}</p><p className="muted">{t.lockText}</p></div></div>}
      <button type="submit" className="btn btn-primary w100" disabled={locked || busy}>{busy && <I n="loader" className="spin" />}{t.open}</button>
    </form>
  );
}

export default function Redirect({ kind, slug }: { kind: Kind; slug: string }) {
  const t = useT(T);
  const { toggleLang } = usePrefs();
  const [goUrl, setGoUrl] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [code, title, text] = goUrl ? ['302', t.goTitle, t.goText] : t.c[kind];
  useTitle(title + ' — QR2.uz');

  const open = (url: string) => {
    setGoUrl(url);
    window.location.replace(url);
  };

  const home = <Link to="/" className="btn btn-outline">{t.home}</Link>;
  const icoCls = 'stub-ico' + (kind === 'blocked' && !goUrl ? ' err' : ' muted');

  return (
    <div className="stage">
      <div className="stub" style={{ minHeight: '100dvh' }}>
        <header className="row between" style={{ height: 56, padding: '0 20px', borderBottom: '1px solid var(--border)' }}>
          <Logo size={16} style={{ lineHeight: '24px' }} />
          <button type="button" className="btn btn-ghost btn-sm tap" onClick={toggleLang} aria-label={t.langAria}><span className="mono">{t.langCode}</span></button>
        </header>
        <main className="stub-c">
          <div className="stub-card">
            <span className={icoCls}><I n={goUrl ? 'loader' : ICON[kind]} s={24} className={goUrl ? 'spin' : ''} /></span>
            <div className="col g2">
              <span className="t12 muted mono">{code}</span>
              <h1 className="t24 fw7">{title}</h1>
              <p className="muted t16">{text}</p>
            </div>

            {!goUrl && slug && (
              <div className="copyline" style={{ paddingRight: 12 }}><I n="link" className="muted" /><span className="v">qr2.uz/{slug}</span></div>
            )}

            {kind === 'password' && !goUrl && <PasswordForm slug={slug} onOpen={open} />}

            <div className="row g2 wrap m-col">
              {goUrl && <a href={goUrl} className="btn btn-primary" rel="noreferrer">{t.go}</a>}
              {!goUrl && kind === 'notfound' && <><Link to="/signup" className="btn btn-primary">{t.create}</Link>{home}</>}
              {!goUrl && (kind === 'expired' || kind === 'disabled') && home}
              {!goUrl && kind === 'blocked' && (
                <><a href={`mailto:abuse@qr2.uz?subject=${encodeURIComponent('qr2.uz/' + slug)}`} className="btn btn-outline">{t.reportErr}</a>{home}</>
              )}
            </div>
          </div>
        </main>
        <footer className="row between wrap g2" style={{ padding: '16px 20px', borderTop: '1px solid var(--border)' }}>
          <p className="t12 muted">{t.foot}</p>
          {kind !== 'notfound' && <a href="#report" className="t12" role="button" onClick={(e) => { e.preventDefault(); setReport(true); }}>{t.abuse}</a>}
        </footer>
      </div>
      <ReportDialog open={report} onClose={() => setReport(false)} slug={slug} />
      <Toasts />
    </div>
  );
}

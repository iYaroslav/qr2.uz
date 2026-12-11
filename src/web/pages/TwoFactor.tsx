// Двухфакторная защита в «Настройки → Безопасность»: GET /api/me/2fa, POST /api/me/2fa/setup|confirm|disable|backup-codes.
// Включение: ключ + QR (otpauth) → код из приложения → 10 резервных кодов (показываются один раз).
import { useState, type FormEvent } from 'react';
import { usePrefs, useT } from '../lib/prefs';
import { api } from '../lib/api';
import { copyText, useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { I, Modal } from '../components/ui';
import { QrCode } from '../components/QrCode';
import { QR_DEFAULTS } from '../lib/qr';

const T = {
  ru: {
    title: 'Двухфакторная защита', sub: 'Код из приложения-аутентификатора при каждом входе', on: 'Включена', off: 'Выключена',
    offText: 'Даже если кто-то узнает пароль или получит доступ к Telegram, Google или почте, без кода из приложения в аккаунт не войти. Подойдёт Google Authenticator, Microsoft Authenticator, 2FAS и подобные.',
    onText: (n: number) => `Вход любым способом требует код из приложения. Резервных кодов осталось: ${n}.`,
    enable: 'Включить', disable: 'Отключить', regen: 'Новые резервные коды', loadErr: 'Не удалось загрузить состояние 2FA', retry: 'Повторить', unavailable: 'Двухфакторная защита сейчас недоступна.',
    setupT: 'Включение 2FA', setupSub: 'Отсканируйте QR-код приложением-аутентификатором или введите ключ вручную.', qrAria: 'QR-код для приложения-аутентификатора', key: 'Ключ для ручного ввода',
    copy: 'Копировать ключ', copied: 'Ключ скопирован', code: 'Код из приложения', codePh: '000000', confirm: 'Подтвердить', cancel: 'Отмена', close: 'Закрыть',
    codesT: '2FA включена. Сохраните резервные коды', codesSub: 'Если потеряете телефон, войти можно одним из этих кодов. Каждый работает один раз. Больше мы их не покажем.',
    codesAria: 'Резервные коды', copyCodes: 'Копировать', codesCopied: 'Коды скопированы', download: 'Скачать .txt', saved: 'Я сохранил(а) коды в надёжном месте', done: 'Готово',
    codesFile: 'QR2.uz — резервные коды 2FA (каждый — один раз)', enabledToast: 'Двухфакторная защита включена',
    disT: 'Отключить 2FA?', disSub: 'Введите код из приложения или резервный код. После отключения для входа будет достаточно обычного способа.', disBtn: 'Отключить 2FA', disToast: 'Двухфакторная защита отключена',
    regT: 'Новые резервные коды', regSub: 'Введите код из приложения или резервный код. Старые резервные коды перестанут работать.', regBtn: 'Выпустить коды', anyCode: 'Код из приложения или резервный код', anyPh: '000000 или xxxx-xxxx',
  },
  uz: {
    title: 'Ikki bosqichli himoya', sub: 'Har safar kirishda autentifikator ilovasidagi kod', on: 'Yoqilgan', off: 'O‘chirilgan',
    offText: 'Kimdir parolni bilib olsa yoki Telegram, Google yoki pochtangizga kirsa ham, ilovadagi kodsiz akkauntga kira olmaydi. Google Authenticator, Microsoft Authenticator, 2FAS va shunga o‘xshash ilovalar mos keladi.',
    onText: (n: number) => `Istalgan usulda kirish ilovadagi kodni talab qiladi. Zaxira kodlar qoldi: ${n}.`,
    enable: 'Yoqish', disable: 'O‘chirish', regen: 'Yangi zaxira kodlar', loadErr: '2FA holatini yuklab bo‘lmadi', retry: 'Qayta urinish', unavailable: 'Ikki bosqichli himoya hozir mavjud emas.',
    setupT: '2FA ni yoqish', setupSub: 'QR-kodni autentifikator ilovasi bilan skanerlang yoki kalitni qo‘lda kiriting.', qrAria: 'Autentifikator ilovasi uchun QR-kod', key: 'Qo‘lda kiritish uchun kalit',
    copy: 'Kalitni nusxalash', copied: 'Kalit nusxalandi', code: 'Ilovadagi kod', codePh: '000000', confirm: 'Tasdiqlash', cancel: 'Bekor qilish', close: 'Yopish',
    codesT: '2FA yoqildi. Zaxira kodlarni saqlang', codesSub: 'Telefonni yo‘qotsangiz, shu kodlardan biri bilan kirish mumkin. Har biri bir marta ishlaydi. Ularni boshqa ko‘rsatmaymiz.',
    codesAria: 'Zaxira kodlar', copyCodes: 'Nusxalash', codesCopied: 'Kodlar nusxalandi', download: '.txt yuklab olish', saved: 'Kodlarni ishonchli joyga saqladim', done: 'Tayyor',
    codesFile: 'QR2.uz — 2FA zaxira kodlari (har biri bir marta)', enabledToast: 'Ikki bosqichli himoya yoqildi',
    disT: '2FA o‘chirilsinmi?', disSub: 'Ilovadagi kodni yoki zaxira kodni kiriting. O‘chirilgach, kirish uchun oddiy usulning o‘zi yetadi.', disBtn: '2FA ni o‘chirish', disToast: 'Ikki bosqichli himoya o‘chirildi',
    regT: 'Yangi zaxira kodlar', regSub: 'Ilovadagi kodni yoki zaxira kodni kiriting. Eski zaxira kodlar ishlamay qoladi.', regBtn: 'Kodlarni chiqarish', anyCode: 'Ilovadagi kod yoki zaxira kod', anyPh: '000000 yoki xxxx-xxxx',
  },
};

/** Простой квадратный QR: приложения-аутентификаторы читают его надёжнее. */
const QR_AUTH = { ...QR_DEFAULTS, style: 'square' as const, eyes: 'square' as const };

type Mode = '' | 'setup' | 'codes' | 'disable' | 'regen';
interface State { enabled: boolean; backupLeft: number; available: boolean }

export function TwoFactor() {
  const t = useT(T);
  const { lang } = usePrefs();
  const st = useApi<State>('/me/2fa');
  const [mode, setMode] = useState<Mode>('');
  const [setup, setSetup] = useState<{ secret: string; otpauth: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = (x: unknown, what: string) => {
    console.error(what, x);
    setErr(errText(x, lang));
  };
  const open = (m: Mode) => { setMode(m); setCode(''); setErr(''); setSaved(false); };

  const begin = async () => {
    setBusy(true);
    try {
      setSetup(await api.post<{ secret: string; otpauth: string }>('/me/2fa/setup'));
      open('setup');
    } catch (x) {
      console.error('2fa setup', x);
      toast(errText(x, lang), { kind: 'err' });
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setErr('');
    try {
      if (mode === 'setup') {
        const r = await api.post<{ backupCodes: string[] }>('/me/2fa/confirm', { code: code.trim() });
        setCodes(r.backupCodes); setSetup(null); setCode(''); setMode('codes');
        await st.reload();
      } else if (mode === 'regen') {
        const r = await api.post<{ backupCodes: string[] }>('/me/2fa/backup-codes', { code: code.trim() });
        setCodes(r.backupCodes); setCode(''); setMode('codes');
        await st.reload();
      } else if (mode === 'disable') {
        await api.post('/me/2fa/disable', { code: code.trim() });
        setMode('');
        toast(t.disToast);
        await st.reload();
      }
    } catch (x) {
      const c = (x as { code?: string }).code;
      if (c !== 'code_invalid' && c !== 'rate_limited') fail(x, '2fa ' + mode); else setErr(errText(x, lang));
    } finally {
      setBusy(false);
    }
  };

  const text = t.codesFile + '\n\n' + codes.join('\n') + '\n';
  const data = st.data;
  const close = () => { if (mode === 'codes' && !saved) return; setMode(''); setCodes([]); };
  const isSetup = mode === 'setup';
  const isCodes = mode === 'codes';

  return (
    <div className="card">
      <div className="card-h acc-wrap-h">
        <div className="col g0"><p className="t16 fw6">{t.title}</p><p className="t12 muted">{t.sub}</p></div>
        {data && <span className={'badge ' + (data.enabled ? 'b-ok' : 'b-out')}>{data.enabled ? t.on : t.off}</span>}
      </div>
      {!!st.error && !data && <div className="row g3 acc-sess" role="alert"><I n="alert" className="err" /><p className="grow">{t.loadErr}</p><button type="button" className="btn btn-outline btn-sm" onClick={() => void st.reload()}><I n="refresh" />{t.retry}</button></div>}
      {st.loading && !data && <div className="row g3 acc-sess"><div className="col g2 grow"><div className="sk sk-line" style={{ width: '60%' }} /><div className="sk sk-line" style={{ width: '40%' }} /></div></div>}
      {data && (
        <div className="card-b col g4">
          <p className="muted">{data.enabled ? t.onText(data.backupLeft) : data.available ? t.offText : t.unavailable}</p>
          <div className="row g2 wrap">
            {!data.enabled && <button type="button" className="btn btn-primary" disabled={busy || !data.available} onClick={() => void begin()}>{busy && <I n="loader" className="spin" />}<I n="lock" />{t.enable}</button>}
            {data.enabled && <>
              <button type="button" className="btn btn-outline" onClick={() => open('regen')}><I n="refresh" />{t.regen}</button>
              <button type="button" className="btn btn-outline" onClick={() => open('disable')}><I n="unlink" />{t.disable}</button>
            </>}
          </div>
        </div>
      )}

      <Modal open={mode !== ''} onClose={close}
        title={isSetup ? t.setupT : isCodes ? t.codesT : mode === 'disable' ? t.disT : t.regT}
        sub={isSetup ? t.setupSub : isCodes ? t.codesSub : mode === 'disable' ? t.disSub : t.regSub}
        footer={isCodes
          ? <button type="button" className="btn btn-primary" disabled={!saved} onClick={close}>{t.done}</button>
          : <><button type="button" className="btn btn-outline" onClick={close}>{t.cancel}</button>
            <button type="submit" form="tf-form" className={'btn ' + (mode === 'disable' ? 'btn-destructive' : 'btn-primary')} disabled={busy || !code.trim()}>{busy && <I n="loader" className="spin" />}{isSetup ? t.confirm : mode === 'disable' ? t.disBtn : t.regBtn}</button></>}>
        {isCodes ? (
          <div className="dialog-b col g4">
            <div className="acc-codes selectable" aria-label={t.codesAria}>{codes.map((c) => <code key={c} className="mono">{c}</code>)}</div>
            <div className="row g2 wrap">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { copyText(text).then(() => toast(t.codesCopied), (x) => console.error('copy', x)); }}><I n="copy" />{t.copyCodes}</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
                a.download = 'qr2-backup-codes.txt';
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}><I n="download" />{t.download}</button>
            </div>
            <label className="row g3"><input type="checkbox" className="check" checked={saved} onChange={(e) => setSaved(e.target.checked)} /><span>{t.saved}</span></label>
          </div>
        ) : (
          <form id="tf-form" className="dialog-b col g4" onSubmit={submit} noValidate>
            {isSetup && setup && (
              <div className="col g3">
                <div className="acc-qr"><QrCode text={setup.otpauth} size={176} o={QR_AUTH} aria={t.qrAria} /></div>
                <div className="field">
                  <span className="label">{t.key}</span>
                  <div className="row g2 acc-secret"><code className="mono grow selectable">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={t.copy} onClick={() => { copyText(setup.secret).then(() => toast(t.copied), (x) => console.error('copy', x)); }}><I n="copy" /></button></div>
                </div>
              </div>
            )}
            <div className="field">
              <label className="label" htmlFor="tf-code">{isSetup ? t.code : t.anyCode}</label>
              <input id="tf-code" className={'input mono' + (err ? ' is-error' : '')} value={code} autoFocus autoComplete="one-time-code" maxLength={isSetup ? 6 : 16}
                inputMode={isSetup ? 'numeric' : 'text'} placeholder={isSetup ? t.codePh : t.anyPh}
                onChange={(e) => { setCode(isSetup ? e.target.value.replace(/\D/g, '') : e.target.value); setErr(''); }} aria-invalid={!!err || undefined} aria-describedby={err ? 'tf-err' : undefined} />
              {err && <p className="ferr" id="tf-err" role="alert"><I n="alert" s={12} />{err}</p>}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

// Язык (ru/uz), тема (system/light/dark) и ширина (mobile/tablet/desktop) — классы на <html>, как в прототипе.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'ru' | 'uz';
export type ThemePref = 'system' | 'light' | 'dark';
export type Device = 'mobile' | 'tablet' | 'desktop';

interface Prefs {
  lang: Lang;
  setLang(l: Lang): void;
  toggleLang(): void;
  theme: ThemePref;
  dark: boolean;
  setTheme(t: ThemePref): void;
  toggleTheme(): void;
  device: Device;
}

const Ctx = createContext<Prefs | null>(null);
const root = document.documentElement;

const deviceOf = (w: number): Device => (w < 768 ? 'mobile' : w < 1280 ? 'tablet' : 'desktop');
const read = (k: string): string | null => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const forget = (k: string) => {
  try { localStorage.removeItem(k); } catch { /* приватный режим */ }
};
/** Язык из настроек браузера: первый из предпочитаемых, который мы знаем; иначе русский. */
const browserLang = (): Lang => {
  const ls = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
  for (const x of ls) { const m = /^(uz|ru)/i.exec(x || ''); if (m) return m[1].toLowerCase() as Lang; }
  return 'ru';
};
const write = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* приватный режим — живём без памяти */ }
};

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangS] = useState<Lang>(() => (root.lang === 'uz' ? 'uz' : 'ru'));
  const [theme, setThemeS] = useState<ThemePref>(() => {
    const t = read('qr2.theme');
    return t === 'light' || t === 'dark' ? t : 'system';
  });
  const [sysDark, setSysDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [device, setDevice] = useState<Device>(() => deviceOf(window.innerWidth));

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => setSysDark(mq.matches);
    mq.addEventListener('change', on);
    const rs = () => setDevice(deviceOf(window.innerWidth));
    window.addEventListener('resize', rs);
    return () => { mq.removeEventListener('change', on); window.removeEventListener('resize', rs); };
  }, []);

  const dark = theme === 'dark' || (theme === 'system' && sysDark);
  useEffect(() => { root.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => {
    root.classList.remove('is-mobile', 'is-tablet', 'is-desktop');
    root.classList.add('is-' + device);
  }, [device]);
  useEffect(() => { root.lang = lang; }, [lang]);

  // Выбор, совпадающий с настройками браузера/системы, не запоминаем — остаётся «авто» и следует за ними дальше.
  const setLang = useCallback((l: Lang) => {
    if (l === browserLang()) forget('qr2.lang'); else write('qr2.lang', l);
    setLangS(l);
  }, []);
  const setTheme = useCallback((t: ThemePref) => {
    if (t === 'system') forget('qr2.theme'); else write('qr2.theme', t);
    setThemeS(t);
  }, []);
  const value = useMemo<Prefs>(() => ({
    lang, setLang, toggleLang: () => setLang(lang === 'ru' ? 'uz' : 'ru'),
    theme, dark, setTheme, toggleTheme: () => setTheme(!dark === sysDark ? 'system' : dark ? 'light' : 'dark'), device,
  }), [lang, setLang, theme, dark, sysDark, setTheme, device]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs(): Prefs {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePrefs outside PrefsProvider');
  return v;
}

/** Словарь экрана: const t = useT({ ru: {...}, uz: {...} }). */
export function useT<T>(dict: { ru: T; uz: T }): T {
  return dict[usePrefs().lang];
}

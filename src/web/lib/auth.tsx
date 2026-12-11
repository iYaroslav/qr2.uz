import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiErr, type AppConfig, type Me } from './api';
import { usePrefs } from './prefs';

interface AuthCtx {
  me: Me | null;
  /** true, пока не известно, вошёл ли пользователь */
  loading: boolean;
  config: AppConfig | null;
  refresh(): Promise<void>;
  setMe(m: Me | null): void;
  logout(): Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const { setLang } = usePrefs();
  // Язык профиля применяется сразу, как пришёл /api/me (и при входе на другом устройстве).
  const profileLang = me?.user.lang;
  useEffect(() => { if (profileLang === 'ru' || profileLang === 'uz') setLang(profileLang); }, [profileLang, setLang]);

  const refresh = useCallback(async () => {
    try {
      setMe(await api.get<Me>('/me'));
    } catch (e) {
      if (e instanceof ApiErr && e.status === 401) setMe(null);
      else throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh().catch((e) => console.error('auth refresh failed', e));
    api.get<AppConfig>('/config').then(setConfig, (e) => console.error('config load failed', e));
  }, [refresh]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setMe(null);
  }, []);

  return <Ctx.Provider value={{ me, loading, config, refresh, setMe, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

/** Начало входа через Google/Telegram — переход на сервер, оттуда к провайдеру. */
export function startExternal(provider: 'google' | 'telegram', o: { next: string; consent: boolean; lang: 'ru' | 'uz'; link?: boolean }) {
  const q = new URLSearchParams({ next: o.next, lang: o.lang });
  if (o.consent) q.set('consent', '1');
  if (o.link) q.set('link', '1');
  window.location.assign(`/api/auth/${provider}/start?${q}`);
}

/** Внутри кабинета пользователь гарантированно есть (см. RequireAuth). */
export function useMe(): Me {
  const { me } = useAuth();
  if (!me) throw new Error('useMe without session');
  return me;
}

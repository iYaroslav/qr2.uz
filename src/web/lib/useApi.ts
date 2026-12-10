import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/** Загрузка GET-ресурса: { data, error, loading, reload }. Ошибка показывается экраном (состояние «Ошибка»). */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(!!path);
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const my = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const d = await api.get<T>(path);
      if (my === seq.current) setData(d);
    } catch (e) {
      console.error('GET', path, e);
      if (my === seq.current) setError(e);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => { void load(); }, [load]);
  return { data, setData, error, loading, reload: load };
}

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

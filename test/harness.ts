import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../src/server/db/schema';
import { createApp } from '../src/server/app';
import type { Deps, Geo } from '../src/server/deps';
import { NO_AUTH_PROVIDERS, type MailMessage } from '../src/server/auth-providers';
import { createD1 } from './d1-shim';

export const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/** Тестовый стенд: in-memory БД, фоновые задачи собираются и дожидаются явно через settle(). */
export function harness() {
  const app = createApp();
  const pending: Promise<unknown>[] = [];
  let geo: Geo = { country: 'UZ', regionCode: 'TK' };
  /** Отправленные письма (вход по ссылке). */
  const mails: MailMessage[] = [];
  /** Мок исходящих запросов: тест подставляет свой обработчик. */
  let fetchMock: (url: string, init?: RequestInit) => Promise<Response> = async (url) => { throw new Error('unexpected fetch ' + url); };
  const deps: Deps = {
    db: drizzle(createD1(), { schema }),
    hashSecret: 'test-secret',
    selfHosts: ['qr2.uz'],
    assets: { fetch: async () => new Response('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { headers: { 'content-type': 'text/html' } }) },
    geo: () => geo,
    clientIp: (req) => req.headers.get('x-test-ip') || '203.0.113.7',
    defer: (p) => { pending.push(p); },
    payments: {},
    authProviders: { ...NO_AUTH_PROVIDERS },
    mail: { send: async (m) => { mails.push(m); } },
    fetch: ((input: RequestInfo | URL, init?: RequestInit) => fetchMock(String(input instanceof Request ? input.url : input), init)) as typeof fetch,
    publicOrigin: 'https://qr2.uz',
    secureCookies: true,
    adminHost: 'root.qr2.uz',
    adminTotpKey: 'dGVzdC1vbmx5LWtleS10ZXN0LW9ubHkta2V5LTMyYnk',
    verifiedBot: () => false,
    devHostHeader: false,
  };
  // браузерная «банка» cookie: qr2_sid, qr2_oauth, qr2_pending (путь не различаем); у админки — своя
  const jar = new Map<string, string>();
  const adminJar = new Map<string, string>();

  async function send(base: string, j: Map<string, string>, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { 'user-agent': UA_IPHONE, ...headers };
    if (j.size && !('cookie' in h)) h.cookie = [...j].map(([k, v]) => `${k}=${v}`).join('; ');
    if (body !== undefined) h['content-type'] = 'application/json';
    const res = await app.fetch(new Request(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), deps);
    for (const set of res.headers.getSetCookie()) {
      const m = /^([^=]+)=([^;]*)/.exec(set);
      if (!m) continue;
      const [, name, value] = m as unknown as [string, string, string];
      if (!value || /max-age=0/i.test(set)) j.delete(name);
      else j.set(name, value);
    }
    return res;
  }
  const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => send('https://qr2.uz', jar, method, path, body, headers);
  /** Запрос на хост админки root.qr2.uz — со своей банкой cookie. */
  const adminReq = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => send('https://root.qr2.uz', adminJar, method, path, body, headers);

  async function asJson<T>(res: Response): Promise<{ status: number; body: T }> {
    const text = await res.text();
    let b: unknown = null;
    if (text) { try { b = JSON.parse(text); } catch { b = text; } }
    return { status: res.status, body: b as T };
  }
  async function json<T = any>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; body: T }> {
    return asJson<T>(await req(method, path, body, headers));
  }
  async function admin<T = any>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; body: T }> {
    return asJson<T>(await adminReq(method, path, body, headers));
  }

  return {
    deps, req, json, mails, jar, adminReq, admin, adminJar,
    setGeo: (g: Geo) => { geo = g; },
    setFetch: (f: typeof fetchMock) => { fetchMock = f; },
    logout: () => { jar.clear(); },
    get cookie() { return jar.has('qr2_sid') ? `qr2_sid=${jar.get('qr2_sid')}` : ''; },
    async settle() { const all = pending.splice(0); await Promise.all(all); },
    async register(phone = '+998 90 123-45-67', password = 'secret-pass-1') {
      const r = await json('POST', '/api/auth/register', { phone, password, name: 'Тест', consent: true });
      if (r.status !== 201) throw new Error(`register failed: ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    },
  };
}

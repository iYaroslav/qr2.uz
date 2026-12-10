import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../src/server/db/schema';
import { createApp } from '../src/server/app';
import type { Deps, Geo } from '../src/server/deps';
import { NO_AUTH_PROVIDERS } from '../src/server/auth-providers';
import { createD1 } from './d1-shim';

export const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/** Тестовый стенд: in-memory БД, фоновые задачи собираются и дожидаются явно через settle(). */
export function harness() {
  const app = createApp();
  const pending: Promise<unknown>[] = [];
  let geo: Geo = { country: 'UZ', regionCode: 'TK' };
  const deps: Deps = {
    db: drizzle(createD1(), { schema }),
    hashSecret: 'test-secret',
    selfHosts: ['qr2.uz'],
    assets: { fetch: async () => new Response('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { headers: { 'content-type': 'text/html' } }) },
    geo: () => geo,
    clientIp: (req) => req.headers.get('x-test-ip') || '203.0.113.7',
    defer: (p) => { pending.push(p); },
    payments: {},
    authProviders: NO_AUTH_PROVIDERS,
    secureCookies: true,
  };
  let cookie = '';

  async function req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { ...headers };
    if (cookie) h.cookie = cookie;
    if (body !== undefined) h['content-type'] = 'application/json';
    const res = await app.fetch(new Request('https://qr2.uz' + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), deps);
    const set = res.headers.get('set-cookie');
    if (set) {
      const m = /qr2_sid=([^;]*)/.exec(set);
      if (m) cookie = m[1] ? `qr2_sid=${m[1]}` : '';
    }
    return res;
  }

  async function json<T = any>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; body: T }> {
    const res = await req(method, path, body, headers);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  return {
    deps, req, json,
    setGeo: (g: Geo) => { geo = g; },
    logout: () => { cookie = ''; },
    get cookie() { return cookie; },
    async settle() { const all = pending.splice(0); await Promise.all(all); },
    async register(phone = '+998 90 123-45-67', password = 'secret-pass-1') {
      const r = await json('POST', '/api/auth/register', { phone, password, name: 'Тест', consent: true });
      if (r.status !== 201) throw new Error(`register failed: ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    },
  };
}

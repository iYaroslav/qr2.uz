import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { harness } from './harness';
import { users } from '../src/server/db/schema';
import { TELEGRAM_JWKS_URL, TELEGRAM_TOKEN_URL } from '../src/server/lib/telegram';
import { b64url } from '../src/server/lib/crypto';
import { safeAvatarUrl, fetchAvatar } from '../src/server/lib/avatar';

const TG_ID = '9025793269';
const now = () => Math.floor(Date.now() / 1000);
const keyPair = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
const pubJwk = { ...(await crypto.subtle.exportKey('jwk', keyPair.publicKey)), kid: 'k', alg: 'RS256', use: 'sig' };
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
async function idToken(claims: Record<string, unknown>) {
  const h = enc({ alg: 'RS256', kid: 'k', typ: 'JWT' }), b = enc(claims);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(`${h}.${b}`)));
  return `${h}.${b}.${b64url(sig)}`;
}

const PIC = 'https://cdn4.cdn-telegram.org/file/abc.jpg';
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function setup() {
  const h = harness();
  h.deps.authProviders.telegram = { clientId: TG_ID, clientSecret: 's' };
  let claims: Record<string, unknown> = {};
  const fetched: string[] = [];
  let image: () => Response = () => new Response(PNG, { headers: { 'content-type': 'image/png' } });
  h.setFetch(async (url) => {
    if (url === TELEGRAM_JWKS_URL) return Response.json({ keys: [pubJwk] });
    if (url === TELEGRAM_TOKEN_URL) return Response.json({ id_token: await idToken(claims) });
    fetched.push(url);
    return image();
  });
  async function login(extra: Record<string, unknown>) {
    const start = await h.req('GET', '/api/auth/telegram/start?consent=1');
    const loc = new URL(start.headers.get('location')!);
    claims = { iss: 'https://oauth.telegram.org', aud: TG_ID, id: 777, name: 'Азиз', preferred_username: 'aziz', nonce: loc.searchParams.get('nonce'), exp: now() + 600, ...extra };
    await h.req('GET', `/api/auth/telegram/callback?code=abc&state=${loc.searchParams.get('state')}`);
  }
  const dbAvatar = async () => (await h.deps.db.select().from(users).get())?.avatarUrl ?? null;
  return { h, login, fetched, dbAvatar, setImage: (f: () => Response) => { image = f; } };
}

describe('фото профиля', () => {
  it('safeAvatarUrl пропускает только https и свои хосты', () => {
    expect(safeAvatarUrl(PIC)).toBe(PIC);
    expect(safeAvatarUrl('https://lh3.googleusercontent.com/a/x=s96-c')).toBeTruthy();
    for (const bad of ['http://t.me/a.jpg', 'https://evil.example/a.jpg', 'https://t.me.evil.example/a.jpg', 'https://nott.me/a.jpg', 'https://user@t.me/a.jpg', 'javascript:alert(1)', '', null, 5]) expect(safeAvatarUrl(bad), String(bad)).toBeNull();
  });

  it('вход через Telegram сохраняет фото, следующий вход обновляет, отсутствие и чужой хост не затирают', async () => {
    const { h, login, dbAvatar } = setup();
    await login({ picture: PIC });
    expect(await dbAvatar()).toBe(PIC);
    const me1 = (await h.json('GET', '/api/me')).body.user.avatar as string;
    expect(me1).toMatch(/^\/api\/avatar\/[\w-]+\?v=\w+$/);
    h.logout();
    await login({});
    expect(await dbAvatar()).toBe(PIC);
    h.logout();
    await login({ picture: 'https://evil.example/x.jpg' });
    expect(await dbAvatar()).toBe(PIC);
    h.logout();
    const pic2 = 'https://cdn4.cdn-telegram.org/file/new.jpg';
    await login({ picture: pic2 });
    expect(await dbAvatar()).toBe(pic2);
    const me2 = (await h.json('GET', '/api/me')).body.user.avatar as string;
    expect(me2).not.toBe(me1);
  });

  it('новый аккаунт с чужим хостом создаётся без фото', async () => {
    const { h, login, dbAvatar } = setup();
    await login({ picture: 'https://evil.example/x.jpg' });
    expect(await dbAvatar()).toBeNull();
    expect((await h.json('GET', '/api/me')).body.user.avatar).toBeNull();
  });

  it('/api/avatar отдаёт картинку через прокси, только с сессией и только своё', async () => {
    const { h, login, fetched } = setup();
    await login({ picture: PIC });
    const path = (await h.json('GET', '/api/me')).body.user.avatar as string;
    const id = path.split('/')[3]!.split('?')[0]!;
    const res = await h.req('GET', path);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toContain('max-age=86400');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
    expect(fetched).toEqual([PIC]);
    expect((await h.req('GET', '/api/avatar/someone-else')).status).toBe(404);
    h.logout();
    expect((await h.req('GET', `/api/avatar/${id}`)).status).toBe(404);
  });

  it('не-картинка и слишком большой файл — 404', async () => {
    const { h, login, setImage } = setup();
    await login({ picture: PIC });
    const path = (await h.json('GET', '/api/me')).body.user.avatar as string;
    setImage(() => new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    expect((await h.req('GET', path)).status).toBe(404);
    setImage(() => new Response(new Uint8Array(1_100_000), { headers: { 'content-type': 'image/jpeg' } }));
    expect((await h.req('GET', path)).status).toBe(404);
  });

  it('без фото /api/avatar — 404, avatar в /api/me — null', async () => {
    const h = harness();
    const me = await h.register();
    expect(me.user.avatar).toBeNull();
    expect((await h.req('GET', `/api/avatar/${me.user.id}`)).status).toBe(404);
  });

  it('удаление аккаунта с сохранёнными счетами стирает фото', async () => {
    const h = harness();
    const me = await h.register();
    await h.deps.db.update(users).set({ avatarUrl: PIC }).where(eq(users.id, me.user.id));
    expect((await h.json('GET', '/api/me')).body.user.avatar).toBeTruthy();
    expect((await h.json('DELETE', '/api/me', { password: 'secret-pass-1' })).status).toBe(200);
    expect(await h.deps.db.select().from(users).where(eq(users.id, me.user.id)).get()).toBeUndefined();
  });
});

describe('прокси фото: редиректы', () => {
  const img = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
  it('t.me/i/userpic → cdn telesco.pe: идёт за редиректом', async () => {
    const seen: string[] = [];
    const f = (async (u: string) => {
      seen.push(u);
      return u.startsWith('https://t.me/') ? new Response(null, { status: 302, headers: { location: 'https://cdn4.telesco.pe/file/x.jpg' } }) : img();
    }) as unknown as typeof fetch;
    const r = await fetchAvatar(f, 'u1', 'https://t.me/i/userpic/320/x.jpg');
    expect(r?.status).toBe(200);
    expect(seen).toEqual(['https://t.me/i/userpic/320/x.jpg', 'https://cdn4.telesco.pe/file/x.jpg']);
  });
  it('редирект на чужой хост — отказ', async () => {
    const f = (async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/x.jpg' } })) as unknown as typeof fetch;
    expect(await fetchAvatar(f, 'u2', 'https://t.me/i/userpic/320/y.jpg')).toBeNull();
  });
});

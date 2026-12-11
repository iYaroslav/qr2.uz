// Вход через Google, Telegram и одноразовую ссылку на почту; способы входа в настройках.
//
// Google:   GET /api/auth/google/start?next&consent&link&lang → Google → GET /api/auth/google/callback → редирект на сайт.
// Telegram: GET /api/auth/telegram/start?… → oauth.telegram.org (OpenID Connect) → GET /api/auth/telegram/callback → редирект на сайт.
// Почта:    POST /api/auth/email {email, consent, lang, next} → письмо со ссылкой /auth/email?token=… (SPA) → POST /api/auth/email/confirm.
// С включённой 2FA любой вход возвращает result 'mfa' (cookie qr2_mfa) — см. routes/mfa.ts.
// Новый аккаунт без согласия на оферту — «незавершённая регистрация» (подписанная cookie qr2_pending):
//           GET /api/auth/pending (что подтверждаем) → POST /api/auth/complete {consent: true}.
// Настройки: GET /api/me/identities, POST /api/me/identities/email {email}, DELETE /api/me/identities/:id.
import { Hono } from 'hono';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { authIdentities, emailTokens } from '../db/schema';
import { ApiError, readJson, requireUser, str, type AppEnv, type C } from '../http';
import { randomToken, sha256 } from '../lib/crypto';
import { createSession } from '../lib/session';
import { rateLimit } from '../lib/ratelimit';
import { nowSec } from '../lib/time';
import { clearSignedCookie, readSignedCookie, safeNext, setSignedCookie } from '../lib/signed';
import { EMAIL_RE, linkIdentity, listIdentities, loginWithIdentity, unlinkIdentity, type ExtIdentity } from '../lib/identity';
import { exchangeGoogleCode, googleAuthUrl, pkceChallenge, verifyGoogleIdToken } from '../lib/google';
import { exchangeTelegramCode, telegramAuthUrl, verifyTelegramIdToken } from '../lib/telegram';
import { magicLinkEmail } from '../lib/mail-templates';
import { hasMfa, startMfa } from '../lib/mfa';

const OAUTH_COOKIE = 'qr2_oauth';
const PENDING_COOKIE = 'qr2_pending';
const OAUTH_TTL = 600;
const PENDING_TTL = 900;
export const EMAIL_TOKEN_TTL = 900;
const SETTINGS = '/app/settings';

type Lang = 'ru' | 'uz';
const langOf = (v: unknown): Lang => (v === 'uz' ? 'uz' : 'ru');

interface OAuthState { p: 'google' | 'telegram'; state?: string; verifier?: string; nonce?: string; next: string; consent: boolean; link: string | null; lang: Lang }
interface Pending { ext: ExtIdentity; next: string; lang: Lang }

/** Результат входа для клиента: ok — сессия есть; new — аккаунт создан (знакомство); pending — нужно согласие; linked — способ привязан. */
type Outcome = { result: 'ok' | 'new' | 'pending' | 'linked' | 'mfa'; next: string };

async function finish(c: C, ext: ExtIdentity, o: { consent: boolean; lang: Lang; next: string; link: string | null }): Promise<Outcome> {
  if (o.link) {
    await linkIdentity(c.env.db, o.link, ext);
    return { result: 'linked', next: SETTINGS };
  }
  const r = await loginWithIdentity(c.env.db, ext, { consent: o.consent, lang: o.lang });
  if (r.kind === 'pending') {
    await setSignedCookie(c, PENDING_COOKIE, { ext, next: o.next, lang: o.lang } satisfies Pending, PENDING_TTL);
    return { result: 'pending', next: o.next };
  }
  // у пользователя включена 2FA: сессию выдаём только после кода (POST /api/auth/2fa)
  if (!r.created && (await hasMfa(c.env.db, r.userId))) {
    await startMfa(c, { uid: r.userId, provider: ext.provider, next: o.next, created: false });
    return { result: 'mfa', next: o.next };
  }
  await createSession(c, r.userId, { type: r.created ? 'register' : 'login', provider: ext.provider });
  return { result: r.created ? 'new' : 'ok', next: o.next };
}

/** Куда отправить браузер после OAuth-редиректа. */
function outcomeUrl(provider: string, o: Outcome): string {
  if (o.result === 'linked') return `${SETTINGS}?linked=${provider}`;
  if (o.result === 'ok') return o.next;
  return `/auth/${provider}?result=${o.result}&next=${encodeURIComponent(o.next)}`;
}

function errorUrl(provider: string, code: string, link: boolean, next: string): string {
  return link ? `${SETTINGS}?link_error=${encodeURIComponent(code)}` : `/auth/${provider}?error=${encodeURIComponent(code)}&next=${encodeURIComponent(next)}`;
}

/** Общее начало OAuth: параметры запроса → state-cookie. link=1 — привязка к текущему аккаунту. */
function startParams(c: C) {
  const link = c.req.query('link') === '1';
  const user = c.get('user');
  return { next: safeNext(c.req.query('next')), consent: c.req.query('consent') === '1', lang: langOf(c.req.query('lang')), link: link ? (user?.id ?? null) : null, wantsLink: link };
}

const auth = new Hono<AppEnv>();

// ── Google ────────────────────────────────────────────────────
const googleRedirectUri = (c: C) => `${c.env.publicOrigin}/api/auth/google/callback`;

auth.get('/auth/google/start', async (c) => {
  const g = c.env.authProviders.google;
  const p = startParams(c);
  if (!g) return c.redirect(errorUrl('google', 'provider_disabled', p.wantsLink, p.next));
  if (p.wantsLink && !p.link) return c.redirect('/login?next=' + encodeURIComponent(SETTINGS));
  const state = randomToken(16), verifier = randomToken(32), nonce = randomToken(16);
  await setSignedCookie(c, OAUTH_COOKIE, { p: 'google', state, verifier, nonce, next: p.next, consent: p.consent, link: p.link, lang: p.lang } satisfies OAuthState, OAUTH_TTL);
  return c.redirect(googleAuthUrl({ clientId: g.clientId, redirectUri: googleRedirectUri(c), state, challenge: await pkceChallenge(verifier), nonce }));
});

auth.get('/auth/google/callback', async (c) => {
  const st = await readSignedCookie<OAuthState & Record<string, unknown>>(c, OAUTH_COOKIE);
  clearSignedCookie(c, OAUTH_COOKIE);
  const g = c.env.authProviders.google;
  const next = st?.next ?? '/app';
  const link = !!st?.link;
  if (!g) return c.redirect(errorUrl('google', 'provider_disabled', link, next));
  // CSRF: state из запроса должен совпасть с подписанной cookie этого браузера
  if (!st || st.p !== 'google' || !st.state || st.state !== c.req.query('state') || !st.verifier || !st.nonce) return c.redirect(errorUrl('google', 'state_invalid', link, next));
  if (c.req.query('error')) return c.redirect(errorUrl('google', 'cancelled', link, next));
  const code = c.req.query('code');
  if (!code) return c.redirect(errorUrl('google', 'state_invalid', link, next));
  try {
    await rateLimit(c.env, 'oauth-ip', c.env.clientIp(c.req.raw), 30, 900);
    const idToken = await exchangeGoogleCode(c.env.fetch, { clientId: g.clientId, clientSecret: g.clientSecret, redirectUri: googleRedirectUri(c), code, verifier: st.verifier });
    const claims = await verifyGoogleIdToken(c.env.fetch, idToken, { clientId: g.clientId, nonce: st.nonce, now: nowSec() });
    const ext: ExtIdentity = { provider: 'google', subject: claims.sub, email: claims.emailVerified ? claims.email : null, label: claims.email ?? claims.name, name: claims.name, picture: claims.picture };
    if (link && st.link !== c.get('user')?.id) return c.redirect(errorUrl('google', 'unauthorized', true, next));
    return c.redirect(outcomeUrl('google', await finish(c, ext, { consent: st.consent, lang: st.lang, next, link: st.link })));
  } catch (e) {
    if (e instanceof ApiError) return c.redirect(errorUrl('google', e.code, link, next));
    console.error('google callback failed', e);
    return c.redirect(errorUrl('google', 'google_failed', link, next));
  }
});

// ── Telegram (OpenID Connect) ─────────────────────────────────
const telegramRedirectUri = (c: C) => `${c.env.publicOrigin}/api/auth/telegram/callback`;

auth.get('/auth/telegram/start', async (c) => {
  const tg = c.env.authProviders.telegram;
  const p = startParams(c);
  if (!tg) return c.redirect(errorUrl('telegram', 'provider_disabled', p.wantsLink, p.next));
  if (p.wantsLink && !p.link) return c.redirect('/login?next=' + encodeURIComponent(SETTINGS));
  const state = randomToken(16), verifier = randomToken(32), nonce = randomToken(16);
  await setSignedCookie(c, OAUTH_COOKIE, { p: 'telegram', state, verifier, nonce, next: p.next, consent: p.consent, link: p.link, lang: p.lang } satisfies OAuthState, OAUTH_TTL);
  return c.redirect(telegramAuthUrl({ clientId: tg.clientId, redirectUri: telegramRedirectUri(c), state, challenge: await pkceChallenge(verifier), nonce }));
});

auth.get('/auth/telegram/callback', async (c) => {
  const st = await readSignedCookie<OAuthState & Record<string, unknown>>(c, OAUTH_COOKIE);
  clearSignedCookie(c, OAUTH_COOKIE);
  const tg = c.env.authProviders.telegram;
  const next = st?.next ?? '/app';
  const link = !!st?.link;
  if (!tg) return c.redirect(errorUrl('telegram', 'provider_disabled', link, next));
  // CSRF: state из запроса должен совпасть с подписанной cookie этого браузера
  if (!st || st.p !== 'telegram' || !st.state || st.state !== c.req.query('state') || !st.verifier || !st.nonce) return c.redirect(errorUrl('telegram', 'state_invalid', link, next));
  if (c.req.query('error')) return c.redirect(errorUrl('telegram', 'cancelled', link, next));
  const code = c.req.query('code');
  if (!code) return c.redirect(errorUrl('telegram', 'state_invalid', link, next));
  try {
    await rateLimit(c.env, 'oauth-ip', c.env.clientIp(c.req.raw), 30, 900);
    const idToken = await exchangeTelegramCode(c.env.fetch, { clientId: tg.clientId, clientSecret: tg.clientSecret, redirectUri: telegramRedirectUri(c), code, verifier: st.verifier });
    const u = await verifyTelegramIdToken(c.env.fetch, idToken, { clientId: tg.clientId, nonce: st.nonce, now: nowSec() });
    const ext: ExtIdentity = { provider: 'telegram', subject: u.id, email: null, label: u.username ? '@' + u.username : u.name || u.id, name: u.name, picture: u.picture };
    if (link && st.link !== c.get('user')?.id) return c.redirect(errorUrl('telegram', 'unauthorized', true, next));
    return c.redirect(outcomeUrl('telegram', await finish(c, ext, { consent: st.consent, lang: st.lang, next, link: st.link })));
  } catch (e) {
    if (e instanceof ApiError) return c.redirect(errorUrl('telegram', e.code, link, next));
    console.error('telegram callback failed', e);
    return c.redirect(errorUrl('telegram', 'telegram_invalid', link, next));
  }
});

// ── Ссылка на почту ───────────────────────────────────────────
function readEmail(v: unknown): string {
  const email = str(v, 200).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new ApiError(422, 'email_invalid');
  return email;
}

/** Создаёт одноразовый токен (храним только SHA-256) и отправляет письмо в фоне — ответ не ждёт почту. */
async function sendMagicLink(c: C, email: string, o: { purpose: 'login' | 'link'; userId: string | null; consent: boolean; lang: Lang; next: string }) {
  const mail = c.env.mail;
  if (!mail) throw new ApiError(503, 'provider_disabled');
  await rateLimit(c.env, 'email-ip', c.env.clientIp(c.req.raw), 20, 3600);
  await rateLimit(c.env, 'email-to', email, 5, 3600);
  const token = randomToken(32);
  const now = nowSec();
  await c.env.db.insert(emailTokens).values({
    id: await sha256(token), email, purpose: o.purpose, userId: o.userId, consent: o.consent, lang: o.lang, next: o.next, createdAt: now, expiresAt: now + EMAIL_TOKEN_TTL,
  });
  const url = `${c.env.publicOrigin}/auth/email?token=${token}`;
  c.env.defer(mail.send(magicLinkEmail(email, url, o.lang, o.purpose)).catch((e) => console.error('magic link mail failed', e)));
}

// Ответ одинаковый для любого адреса — не раскрывает, есть ли аккаунт.
auth.post('/auth/email', async (c) => {
  const b = await readJson(c);
  const email = readEmail(b.email);
  await sendMagicLink(c, email, { purpose: 'login', userId: null, consent: b.consent === true, lang: langOf(b.lang), next: safeNext(b.next) });
  return c.json({ ok: true });
});

auth.post('/auth/email/confirm', async (c) => {
  const b = await readJson(c);
  await rateLimit(c.env, 'email-confirm-ip', c.env.clientIp(c.req.raw), 30, 900);
  const token = str(b.token, 100);
  if (token.length < 32) throw new ApiError(400, 'token_invalid');
  const id = await sha256(token);
  const now = nowSec();
  // одноразовость: помечаем использованным атомарно — второй запрос с тем же токеном не пройдёт
  const rows = await c.env.db.update(emailTokens).set({ usedAt: now })
    .where(and(eq(emailTokens.id, id), isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, now)))
    .returning();
  const t = rows[0];
  if (!t) {
    const old = await c.env.db.select({ usedAt: emailTokens.usedAt }).from(emailTokens).where(eq(emailTokens.id, id)).get();
    throw new ApiError(410, !old ? 'token_invalid' : old.usedAt !== null ? 'token_used' : 'token_expired');
  }
  const ext: ExtIdentity = { provider: 'email', subject: t.email, email: t.email, label: t.email, name: '' };
  if (t.purpose === 'link') {
    if (!t.userId) throw new Error('link token without user');
    return c.json(await finish(c, ext, { consent: false, lang: langOf(t.lang), next: SETTINGS, link: t.userId }));
  }
  return c.json(await finish(c, ext, { consent: t.consent, lang: langOf(t.lang), next: safeNext(t.next), link: null }));
});

// ── Незавершённая регистрация ─────────────────────────────────
auth.get('/auth/pending', async (c) => {
  const p = await readSignedCookie<Pending & Record<string, unknown>>(c, PENDING_COOKIE);
  if (!p) throw new ApiError(404, 'pending_expired');
  return c.json({ provider: p.ext.provider, label: p.ext.label, next: p.next });
});

auth.post('/auth/complete', async (c) => {
  const b = await readJson(c);
  const p = await readSignedCookie<Pending & Record<string, unknown>>(c, PENDING_COOKIE);
  if (!p) throw new ApiError(404, 'pending_expired');
  if (b.consent !== true) throw new ApiError(422, 'consent_required');
  const lang = 'lang' in b ? langOf(b.lang) : p.lang;
  const out = await finish(c, p.ext, { consent: true, lang, next: p.next, link: null });
  clearSignedCookie(c, PENDING_COOKIE);
  return c.json(out);
});

// ── Способы входа в настройках ────────────────────────────────
auth.get('/me/identities', async (c) => {
  const u = requireUser(c);
  return c.json({ items: await listIdentities(c.env.db, u.id) });
});

auth.post('/me/identities/email', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  const email = readEmail(b.email);
  await rateLimit(c.env, 'email-link-user', u.id, 10, 3600);
  const mine = await c.env.db.select({ id: authIdentities.id }).from(authIdentities)
    .where(and(eq(authIdentities.userId, u.id), eq(authIdentities.provider, 'email'), eq(authIdentities.subject, email))).get();
  if (mine) throw new ApiError(409, 'already_linked');
  await sendMagicLink(c, email, { purpose: 'link', userId: u.id, consent: false, lang: langOf(b.lang ?? u.lang), next: SETTINGS });
  return c.json({ ok: true });
});

auth.delete('/me/identities/:id', async (c) => {
  const u = requireUser(c);
  await unlinkIdentity(c.env.db, u.id, c.req.param('id'));
  return c.json({ items: await listIdentities(c.env.db, u.id) });
});

export default auth;

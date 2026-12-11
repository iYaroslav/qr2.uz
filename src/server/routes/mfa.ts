// 2FA пользователя.
// Настройки (нужна сессия):
//   GET  /api/me/2fa                 → {enabled, backupLeft, available}
//   POST /api/me/2fa/setup           → {secret, otpauth}   новый секрет (до подтверждения его можно перевыпустить)
//   POST /api/me/2fa/confirm {code}  → {backupCodes}       включает 2FA, 10 резервных кодов показываются один раз
//   POST /api/me/2fa/disable {code}  → {ok}                код из приложения или резервный
//   POST /api/me/2fa/backup-codes {code} → {backupCodes}   перевыпуск (старые перестают действовать)
// Вход (cookie qr2_mfa после первого фактора):
//   GET  /api/auth/2fa               → {provider, next}    есть ли ожидающий вход
//   POST /api/auth/2fa {code}        → {result: 'ok'|'new', next}  выдаёт сессию
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { userBackupCodes, userTotp } from '../db/schema';
import { ApiError, readJson, requireUser, type AppEnv } from '../http';
import { rateLimit } from '../lib/ratelimit';
import { nowSec } from '../lib/time';
import { base32Encode, otpauthUrl } from '../lib/totp';
import { seal } from '../lib/secretbox';
import { logEvent } from '../lib/events';
import { createSession } from '../lib/session';
import { clearSignedCookie, readSignedCookie, safeNext } from '../lib/signed';
import { backupLeft, checkUserCode, hasMfa, issueBackupCodes, MFA_COOKIE, totpKey, userTotpOf, type MfaPending } from '../lib/mfa';

const m = new Hono<AppEnv>();

m.get('/me/2fa', async (c) => {
  const u = requireUser(c);
  const enabled = await hasMfa(c.env.db, u.id);
  return c.json({ enabled, backupLeft: enabled ? await backupLeft(c.env.db, u.id) : 0, available: !!c.env.adminTotpKey });
});

m.post('/me/2fa/setup', async (c) => {
  const u = requireUser(c);
  const key = totpKey(c);
  await rateLimit(c.env, 'mfa-setup', u.id, 10, 3600);
  if (await hasMfa(c.env.db, u.id)) throw new ApiError(409, 'mfa_already_set');
  const secret = crypto.getRandomValues(new Uint8Array(20));
  const secretEnc = await seal(key, secret, u.id);
  const cur = await userTotpOf(c.env.db, u.id);
  if (cur) await c.env.db.update(userTotp).set({ secretEnc, lastStep: 0 }).where(eq(userTotp.userId, u.id));
  else await c.env.db.insert(userTotp).values({ userId: u.id, secretEnc, createdAt: nowSec() });
  const b32 = base32Encode(secret);
  return c.json({ secret: b32, otpauth: otpauthUrl(b32, u.phone ? '+' + u.phone : u.email || u.name || u.id) });
});

m.post('/me/2fa/confirm', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  const row = await userTotpOf(c.env.db, u.id);
  if (!row) throw new ApiError(409, 'mfa_not_started');
  if (row.confirmedAt !== null) throw new ApiError(409, 'mfa_already_set');
  await checkUserCode(c, u.id, b.code, { allowBackup: false });
  await c.env.db.update(userTotp).set({ confirmedAt: nowSec() }).where(eq(userTotp.userId, u.id));
  const codes = await issueBackupCodes(c, u.id);
  logEvent(c.env, u.id, '2fa_enable');
  return c.json({ backupCodes: codes });
});

m.post('/me/2fa/disable', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  if (!(await hasMfa(c.env.db, u.id))) throw new ApiError(409, 'mfa_not_set');
  await checkUserCode(c, u.id, b.code, { allowBackup: true });
  await c.env.db.delete(userBackupCodes).where(eq(userBackupCodes.userId, u.id));
  await c.env.db.delete(userTotp).where(eq(userTotp.userId, u.id));
  logEvent(c.env, u.id, '2fa_disable');
  return c.json({ ok: true });
});

m.post('/me/2fa/backup-codes', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  if (!(await hasMfa(c.env.db, u.id))) throw new ApiError(409, 'mfa_not_set');
  await checkUserCode(c, u.id, b.code, { allowBackup: true });
  const codes = await issueBackupCodes(c, u.id);
  logEvent(c.env, u.id, '2fa_backup_regen');
  return c.json({ backupCodes: codes });
});

m.get('/auth/2fa', async (c) => {
  const p = await readSignedCookie<MfaPending & Record<string, unknown>>(c, MFA_COOKIE);
  if (!p) throw new ApiError(404, 'mfa_expired');
  return c.json({ provider: p.provider, next: safeNext(p.next) });
});

m.post('/auth/2fa', async (c) => {
  const b = await readJson(c);
  const p = await readSignedCookie<MfaPending & Record<string, unknown>>(c, MFA_COOKIE);
  if (!p || typeof p.uid !== 'string') throw new ApiError(404, 'mfa_expired');
  const how = await checkUserCode(c, p.uid, b.code, { allowBackup: true });
  clearSignedCookie(c, MFA_COOKIE);
  await createSession(c, p.uid, { type: p.created ? 'register' : 'login', provider: p.provider });
  if (how === 'backup') logEvent(c.env, p.uid, '2fa_backup_login', { provider: p.provider });
  return c.json({ result: p.created ? 'new' : 'ok', next: safeNext(p.next), method: how });
});

export default m;

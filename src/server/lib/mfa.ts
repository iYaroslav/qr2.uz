// 2FA обычных пользователей (TOTP + резервные коды): хранение, проверка кода, шаг «введите код» при входе.
// Секрет шифруется ключом ADMIN_TOTP_KEY (тот же, что у админа), таблицы отдельные: user_totp / user_backup_codes.
// Вход любым способом при включённой 2FA не выдаёт сессию, а ставит короткую подписанную cookie qr2_mfa (10 минут);
// сессия создаётся только после POST /api/auth/2fa с верным кодом.
import { and, count, eq, isNull, lt } from 'drizzle-orm';
import { userBackupCodes, userTotp } from '../db/schema';
import { ApiError, str, type C } from '../http';
import type { DB } from '../deps';
import { hmac, newId } from './crypto';
import { BACKUP_CODES, newBackupCode, normBackup } from './backup-codes';
import { open } from './secretbox';
import { verifyTotp } from './totp';
import { nowSec } from './time';
import { rateLimit } from './ratelimit';
import { setSignedCookie } from './signed';

export const MFA_COOKIE = 'qr2_mfa';
export const MFA_PENDING_TTL = 600;

export interface MfaPending { uid: string; provider: string; next: string; created: boolean }

export function totpKey(c: C): string {
  const k = c.env.adminTotpKey;
  if (!k) throw new ApiError(503, 'mfa_key_missing');
  return k;
}

export const userTotpOf = (db: DB, userId: string) => db.select().from(userTotp).where(eq(userTotp.userId, userId)).get();

/** Включена ли 2FA (настройка подтверждена). */
export async function hasMfa(db: DB, userId: string): Promise<boolean> {
  const row = await db.select({ at: userTotp.confirmedAt }).from(userTotp).where(eq(userTotp.userId, userId)).get();
  return !!row && row.at !== null;
}

export async function backupLeft(db: DB, userId: string): Promise<number> {
  const r = await db.select({ n: count() }).from(userBackupCodes).where(and(eq(userBackupCodes.userId, userId), isNull(userBackupCodes.usedAt))).get();
  return r?.n ?? 0;
}

const backupHash = (c: C, userId: string, code: string) => hmac(c.env.hashSecret, `ubackup|${userId}|${normBackup(code)}`);

/** Новые 10 резервных кодов (старые удаляются). В БД — только HMAC; сами коды показываются один раз. */
export async function issueBackupCodes(c: C, userId: string): Promise<string[]> {
  const now = nowSec();
  const codes = Array.from({ length: BACKUP_CODES }, newBackupCode);
  await c.env.db.delete(userBackupCodes).where(eq(userBackupCodes.userId, userId));
  const rows = await Promise.all(codes.map(async (code) => ({ id: newId(), userId, codeHash: await backupHash(c, userId, code), createdAt: now })));
  for (let i = 0; i < rows.length; i += 5) await c.env.db.insert(userBackupCodes).values(rows.slice(i, i + 5));
  return codes;
}

/**
 * Проверка кода: 6 цифр — TOTP (±1 шаг, только шаг новее последнего принятого — атомарно),
 * иначе резервный код (если разрешён; помечается использованным атомарно). Попытки ограничены:
 * 10 за 15 минут на пользователя и 30 на IP. Неверный код — 422 code_invalid.
 */
export async function checkUserCode(c: C, userId: string, codeRaw: unknown, o: { allowBackup: boolean }): Promise<'totp' | 'backup'> {
  await rateLimit(c.env, 'mfa-user', userId, 10, 900);
  await rateLimit(c.env, 'mfa-ip', c.env.clientIp(c.req.raw), 30, 900);
  const row = await userTotpOf(c.env.db, userId);
  if (!row) throw new ApiError(409, 'mfa_not_set');
  const code = str(codeRaw, 40).replace(/\s/g, '');
  const now = nowSec();
  if (/^\d{6}$/.test(code)) {
    const secret = await open(totpKey(c), row.secretEnc, row.userId);
    const step = await verifyTotp(secret, code, now, row.lastStep);
    if (step !== null) {
      // два запроса с одним кодом: last_step двигается только вперёд, второй не пройдёт
      const ok = await c.env.db.update(userTotp).set({ lastStep: step }).where(and(eq(userTotp.userId, userId), lt(userTotp.lastStep, step))).returning({ s: userTotp.lastStep });
      if (ok.length) return 'totp';
    }
  } else if (o.allowBackup && row.confirmedAt !== null && normBackup(code).length === 8) {
    const used = await c.env.db.update(userBackupCodes).set({ usedAt: now })
      .where(and(eq(userBackupCodes.userId, userId), eq(userBackupCodes.codeHash, await backupHash(c, userId, code)), isNull(userBackupCodes.usedAt))).returning({ id: userBackupCodes.id });
    if (used.length) return 'backup';
  }
  throw new ApiError(422, 'code_invalid');
}

/** Вход прошёл первый фактор, но у пользователя 2FA: запоминаем в cookie, сессию пока не выдаём. */
export async function startMfa(c: C, p: MfaPending): Promise<void> {
  await setSignedCookie(c, MFA_COOKIE, { ...p }, MFA_PENDING_TTL);
}

// Журнал действий админа (admin_audit): пишется синхронно на каждое изменяющее действие —
// если запись не удалась, запрос падает (действие без следа недопустимо).
import { adminAudit } from '../db/schema';
import { nowSec } from './time';
import type { DB } from '../deps';

export interface AuditTarget { type: 'user' | 'link' | 'report' | 'users' | 'admin' | 'segments'; id: string }

export async function audit(db: DB, adminId: string, action: string, target: AuditTarget, before: unknown = null, after: unknown = null): Promise<void> {
  await db.insert(adminAudit).values({
    adminId, ts: nowSec(), action, targetType: target.type, targetId: target.id,
    before: before === null ? null : JSON.stringify(before), after: after === null ? null : JSON.stringify(after),
  });
}

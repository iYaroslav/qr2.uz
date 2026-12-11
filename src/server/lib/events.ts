// Журнал действий пользователей (user_events): пишется в фоне после ответа (defer/waitUntil),
// ошибка записи не ломает основной запрос. В meta — только то, что нужно админке: способ входа,
// слаг, тариф, сумма. Хранится 180 дней (чистка в cron, worker.ts).
import { userEvents } from '../db/schema';
import { nowSec } from './time';
import type { Deps } from '../deps';

export type EventType = 'login' | 'register' | 'link_create' | 'link_update' | 'link_delete' | 'bio_publish' | 'plan_change' | 'payment' | '2fa_enable' | '2fa_disable' | '2fa_backup_login' | '2fa_backup_regen';
export const EVENTS_KEEP_DAYS = 180;

export function logEvent(deps: Deps, userId: string, type: EventType, meta: Record<string, string | number | boolean | null> = {}): void {
  deps.defer(
    deps.db.insert(userEvents).values({ userId, ts: nowSec(), type, meta: JSON.stringify(meta) })
      .then(() => undefined, (e) => { console.error('logEvent failed', type, e); }),
  );
}

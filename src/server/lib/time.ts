// Сутки и часы считаем по Ташкенту (UTC+5, без перехода на летнее время).
const TZ_OFFSET = 5 * 3600;

export const nowSec = (): number => Math.floor(Date.now() / 1000);

export function tashkentDay(ts: number): string {
  return new Date((ts + TZ_OFFSET) * 1000).toISOString().slice(0, 10);
}

export function tashkentHour(ts: number): number {
  return new Date((ts + TZ_OFFSET) * 1000).getUTCHours();
}

/** Начало текущего календарного месяца по Ташкенту, unix-секунды. */
export function monthStart(ts: number): number {
  const d = new Date((ts + TZ_OFFSET) * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000 - TZ_OFFSET;
}

/** Начало суток по Ташкенту для даты YYYY-MM-DD. */
export function dayStart(day: string): number {
  return Date.parse(day + 'T00:00:00Z') / 1000 - TZ_OFFSET;
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400_000).toISOString().slice(0, 10);
}

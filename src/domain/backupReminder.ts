import { diffDays, toDateKey } from './dates';
/** Nach so vielen Tagen ohne Backup erinnert die Startseite. */
export const BACKUP_REMINDER_DAYS = 14;

const DAY_MS = 86_400_000;

/**
 * Ist ein Backup fällig? Ohne bisheriges Backup zählt die Zeit ab dem ersten App-Start,
 * und nur, wenn es überhaupt schon Daten gibt.
 */
export function isBackupDue(lastBackupAt: number | null, installedAt: number, hasData: boolean, now: number): boolean {
  if (lastBackupAt === null && !hasData) return false;
  return now - (lastBackupAt ?? installedAt) >= BACKUP_REMINDER_DAYS * DAY_MS;
}

/** Kalendertage seit einem Zeitpunkt (gestern 23 Uhr → heute 8 Uhr = 1). */
export function daysSince(ms: number, now: number): number {
  return Math.max(0, diffDays(toDateKey(new Date(ms)), toDateKey(new Date(now))));
}

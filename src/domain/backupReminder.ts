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

/** Volle Tage seit einem Zeitpunkt. */
export function daysSince(ms: number, now: number): number {
  return Math.max(0, Math.floor((now - ms) / DAY_MS));
}

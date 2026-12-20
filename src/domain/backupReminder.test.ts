import { describe, expect, it } from 'vitest';
import { daysSince, isBackupDue } from './backupReminder';

const DAY = 86_400_000;
const installed = Date.UTC(2026, 11, 1);

describe('Backup-Erinnerung', () => {
  it('erinnert nach 14 Tagen ohne Backup', () => {
    expect(isBackupDue(installed, installed, true, installed + 13 * DAY)).toBe(false);
    expect(isBackupDue(installed, installed, true, installed + 14 * DAY)).toBe(true);
  });

  it('ohne bisheriges Backup zählt der erste App-Start, aber nur wenn es Daten gibt', () => {
    expect(isBackupDue(null, installed, false, installed + 30 * DAY)).toBe(false);
    expect(isBackupDue(null, installed, true, installed + 14 * DAY)).toBe(true);
    expect(isBackupDue(null, installed, true, installed + 2 * DAY)).toBe(false);
  });

  it('zählt volle Tage', () => {
    expect(daysSince(installed, installed + 1.5 * DAY)).toBe(1);
    expect(daysSince(installed, installed - DAY)).toBe(0);
  });
});

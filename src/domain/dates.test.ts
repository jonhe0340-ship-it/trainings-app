import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  eachDay,
  formatLong,
  formatWeekRange,
  isDateKey,
  isoWeekday,
  startOfWeek,
  toDateKey,
} from './dates';

describe('Datumsfunktionen', () => {
  it('läuft in deutscher Zeitzone (Voraussetzung für die DST-Tests)', () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-120); // Sommerzeit
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-60); // Winterzeit
  });

  it('erkennt gültige und ungültige Tage', () => {
    expect(isDateKey('2026-12-19')).toBe(true);
    expect(isDateKey('2024-02-29')).toBe(true);
    expect(isDateKey('2026-02-29')).toBe(false);
    expect(isDateKey('2026-13-01')).toBe(false);
    expect(isDateKey('19.12.2026')).toBe(false);
    expect(isDateKey(20261219)).toBe(false);
  });

  it('nimmt den lokalen Kalendertag, auch kurz vor/nach Mitternacht', () => {
    expect(toDateKey(new Date(2026, 11, 19, 23, 59))).toBe('2026-12-19');
    expect(toDateKey(new Date(2026, 11, 20, 0, 1))).toBe('2026-12-20');
  });

  it('rechnet über die Umstellung auf Sommerzeit (29.03.2026) ohne Sprünge', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2);
    // Der 29.03. hat lokal nur 23 Stunden – trotzdem genau ein Kalendertag.
    expect(toDateKey(new Date(2026, 2, 29, 0, 30))).toBe('2026-03-29');
    expect(toDateKey(new Date(2026, 2, 29, 23, 30))).toBe('2026-03-29');
    expect(eachDay('2026-03-27', '2026-03-31')).toEqual([
      '2026-03-27',
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
      '2026-03-31',
    ]);
  });

  it('rechnet über die Umstellung auf Winterzeit (25.10.2026) ohne doppelte Tage', () => {
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(eachDay('2026-10-24', '2026-10-26')).toHaveLength(3);
    expect(toDateKey(new Date(2026, 9, 25, 23, 59))).toBe('2026-10-25');
  });

  it('kennt Wochentage und Wochenanfang (Montag)', () => {
    expect(isoWeekday('2026-12-14')).toBe(1); // Montag
    expect(isoWeekday('2026-12-20')).toBe(7); // Sonntag
    expect(startOfWeek('2026-12-20')).toBe('2026-12-14');
    expect(startOfWeek('2026-12-14')).toBe('2026-12-14');
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28');
  });

  it('formatiert deutsch', () => {
    expect(formatLong('2026-12-19', '2026-12-01')).toBe('Samstag, 19. Dezember');
    expect(formatLong('2025-12-19', '2026-12-01')).toBe('Freitag, 19. Dezember 2025');
    expect(formatWeekRange('2026-12-14')).toBe('14.–20. Dez.');
    expect(formatWeekRange('2026-12-28')).toBe('28. Dez. – 3. Jan.');
  });
});

import { describe, expect, it } from 'vitest';
import {
  addMonths,
  calendarState,
  dayAriaLabel,
  daysInMonth,
  formatMonth,
  isMonthKey,
  lastDay,
  monthGrid,
  monthOf,
  parseMonth,
  summarizeMonth,
} from './calendar';
import { addDays, isoWeekday } from './dates';

/** Alle Tage des Rasters hintereinander. */
function flat(month: string) {
  return monthGrid(month).flat();
}

/** Prüft: ganze Wochen Mo–So, lückenlos, jeder Monatstag genau einmal. */
function expectValidGrid(month: string) {
  const weeks = monthGrid(month);
  for (const w of weeks) {
    expect(w).toHaveLength(7);
    expect(isoWeekday(w[0].date)).toBe(1);
    expect(isoWeekday(w[6].date)).toBe(7);
  }
  const cells = weeks.flat();
  for (let i = 1; i < cells.length; i++) expect(cells[i].date).toBe(addDays(cells[i - 1].date, 1));
  const inMonth = cells.filter((c) => c.inMonth);
  expect(inMonth).toHaveLength(daysInMonth(month));
  expect(inMonth[0].date).toBe(`${month}-01`);
  expect(inMonth[inMonth.length - 1].date).toBe(lastDay(month));
  expect(inMonth.every((c) => monthOf(c.date) === month)).toBe(true);
  expect(cells.filter((c) => !c.inMonth).every((c) => monthOf(c.date) !== month)).toBe(true);
}

describe('Monat lesen und blättern', () => {
  it('läuft in deutscher Zeitzone (Voraussetzung für die DST-Tests)', () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-120);
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-60);
  });

  it('erkennt gültige und ungültige Monate', () => {
    expect(isMonthKey('2026-12')).toBe(true);
    expect(isMonthKey('2026-01')).toBe(true);
    expect(isMonthKey('2026-13')).toBe(false);
    expect(isMonthKey('2026-00')).toBe(false);
    expect(isMonthKey('2026-1')).toBe(false);
    expect(isMonthKey('2026-12-01')).toBe(false);
    expect(isMonthKey('Dezember')).toBe(false);
    expect(isMonthKey(undefined)).toBe(false);
  });

  it('nimmt bei ungültiger Angabe den aktuellen Monat', () => {
    expect(parseMonth('2026-03', '2026-12-19')).toBe('2026-03');
    expect(parseMonth(undefined, '2026-12-19')).toBe('2026-12');
    expect(parseMonth('quatsch', '2026-12-19')).toBe('2026-12');
  });

  it('blättert über Jahresgrenzen', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-05', -5)).toBe('2025-12');
    expect(addMonths('2026-05', 0)).toBe('2026-05');
    expect(addMonths('2026-01', -13)).toBe('2024-12');
  });

  it('schreibt den Monatsnamen deutsch', () => {
    expect(formatMonth('2026-12')).toBe('Dezember 2026');
    expect(formatMonth('2026-03')).toBe('März 2026');
    expect(formatMonth('2027-01')).toBe('Januar 2027');
  });

  it('kennt die Monatslängen inkl. Schaltjahr', () => {
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-04')).toBe(30);
    expect(daysInMonth('2026-12')).toBe(31);
  });
});

describe('Monatsraster', () => {
  it('Dezember 2026: beginnt Dienstag, 5 Wochen', () => {
    const weeks = monthGrid('2026-12');
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toEqual({ date: '2026-11-30', inMonth: false });
    expect(weeks[0][1]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(weeks[4][6]).toEqual({ date: '2027-01-03', inMonth: false });
    expectValidGrid('2026-12');
  });

  it('Februar 2026 (Monatsanfang Sonntag): 6 führende Tage', () => {
    const cells = flat('2026-02');
    expect(cells[0].date).toBe('2026-01-26');
    expect(cells.slice(0, 6).every((c) => !c.inMonth)).toBe(true);
    expect(cells[6]).toEqual({ date: '2026-02-01', inMonth: true });
    expect(monthGrid('2026-02')).toHaveLength(5);
    expectValidGrid('2026-02');
  });

  it('Februar 2021 (beginnt Montag, 28 Tage): genau 4 Wochen', () => {
    expect(monthGrid('2021-02')).toHaveLength(4);
    expect(flat('2021-02').every((c) => c.inMonth)).toBe(true);
    expectValidGrid('2021-02');
  });

  it('Schaltjahr Februar 2024', () => {
    expectValidGrid('2024-02');
    expect(flat('2024-02').filter((c) => c.inMonth)).toHaveLength(29);
  });

  it('März 2026 (Zeitumstellung am 29.): 6 Wochen ohne doppelte oder fehlende Tage', () => {
    const weeks = monthGrid('2026-03');
    expect(weeks).toHaveLength(6);
    const dates = weeks.flat().map((c) => c.date);
    expect(dates).toContain('2026-03-29');
    expect(dates).toContain('2026-03-30');
    expect(new Set(dates).size).toBe(42);
    expectValidGrid('2026-03');
  });

  it('Oktober 2026 (Zeitumstellung am 25.): lückenlos', () => {
    const dates = flat('2026-10').map((c) => c.date);
    expect(dates[0]).toBe('2026-09-28');
    expect(dates[dates.length - 1]).toBe('2026-11-01');
    expect(dates.filter((d) => d === '2026-10-25')).toHaveLength(1);
    expectValidGrid('2026-10');
  });

  it('alle Monate 2026 sind gültig', () => {
    for (let m = 0; m < 12; m++) expectValidGrid(addMonths('2026-01', m));
  });
});

describe('Zustände und Zusammenfassung', () => {
  it('ordnet Outcomes Kalender-Zuständen zu', () => {
    expect(calendarState('done', 'done')).toBe('done');
    expect(calendarState('excused', 'skipped')).toBe('skipped');
    expect(calendarState('missed', 'skipped')).toBe('skipped');
    expect(calendarState('missed')).toBe('missed');
    expect(calendarState('open')).toBe('open');
    expect(calendarState('future')).toBe('future');
    // „An anderem Tag gemacht“ taucht im Kalender nicht auf.
    expect(calendarState('ignored', 'skipped')).toBeNull();
  });

  it('zählt erledigt / übersprungen / geplant ohne „An anderem Tag gemacht“', () => {
    const s = summarizeMonth([
      calendarState('done', 'done'),
      calendarState('done', 'done'),
      calendarState('excused', 'skipped'),
      calendarState('missed', 'skipped'),
      calendarState('missed'),
      calendarState('open'),
      calendarState('future'),
      calendarState('ignored', 'skipped'),
    ]);
    expect(s).toEqual({ done: 2, skipped: 2, planned: 3, total: 7 });
  });

  it('leerer Monat', () => {
    expect(summarizeMonth([])).toEqual({ done: 0, skipped: 0, planned: 0, total: 0 });
  });

  it('baut Vorlese-Texte für Tageszellen', () => {
    expect(
      dayAriaLabel(
        '2026-12-17',
        [
          { name: 'Push', state: 'done' },
          { name: 'Bauch', state: 'skipped' },
        ],
        '2026-12-19',
      ),
    ).toBe('17. Dezember: Push erledigt, Bauch übersprungen');
    expect(dayAriaLabel('2026-12-20', [], '2026-12-19')).toBe('20. Dezember: Ruhetag');
    expect(dayAriaLabel('2026-12-19', [{ name: 'Lauf', state: 'open' }], '2026-12-19')).toBe('19. Dezember (heute): Lauf offen');
  });

  it('nennt Kranktage im Vorlese-Text', () => {
    expect(dayAriaLabel('2026-12-20', [], '2026-12-19', 'krank')).toBe('20. Dezember: krank');
    expect(dayAriaLabel('2026-12-17', [{ name: 'Push', state: 'skipped' }], '2026-12-19', 'verletzt')).toBe(
      '17. Dezember: verletzt, Push übersprungen',
    );
  });
});

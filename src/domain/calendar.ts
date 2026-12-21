import { addDays, isDateKey, isoWeekday } from './dates';
import type { Outcome } from './outcomes';
import type { DateKey, SickReason } from './types';

/*
 * Monatskalender: reine Logik ohne UI.
 * Ein Monat ist Text "YYYY-MM". Gerechnet wird wie in dates.ts über UTC – Zeitumstellung spielt keine Rolle.
 */

export type MonthKey = string;

const MONTH_RE = /^(\d{4})-(\d{2})$/;

const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Gültiger Monat "YYYY-MM" (Monat 01–12)? */
export function isMonthKey(value: unknown): value is MonthKey {
  if (typeof value !== 'string') return false;
  const m = MONTH_RE.exec(value);
  if (!m) return false;
  const month = Number(m[2]);
  return month >= 1 && month <= 12;
}

/** Monat aus der Adresse lesen; ungültig oder leer → Monat von `today`. */
export function parseMonth(value: string | undefined, today: DateKey): MonthKey {
  return isMonthKey(value) ? value : monthOf(today);
}

/** Monat, in dem ein Tag liegt. */
export function monthOf(date: DateKey): MonthKey {
  return date.slice(0, 7);
}

/** Monat um `n` verschieben (negativ = zurück). */
export function addMonths(month: MonthKey, n: number): MonthKey {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + n;
  const year = y + Math.floor(m / 12);
  const mon = ((m % 12) + 12) % 12;
  return `${year}-${pad(mon + 1)}`;
}

/** „Dezember 2026“ */
export function formatMonth(month: MonthKey): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** „17. Dezember“ (für Vorlese-Texte). */
export function formatDayOfMonth(date: DateKey): string {
  return `${Number(date.slice(8, 10))}. ${MONTH_NAMES[Number(date.slice(5, 7)) - 1]}`;
}

/** Erster Tag des Monats. */
export function firstDay(month: MonthKey): DateKey {
  return `${month}-01`;
}

/** Anzahl Tage im Monat. */
export function daysInMonth(month: MonthKey): number {
  for (let d = 31; d >= 28; d--) if (isDateKey(`${month}-${pad(d)}`)) return d;
  return 28;
}

/** Letzter Tag des Monats. */
export function lastDay(month: MonthKey): DateKey {
  return `${month}-${pad(daysInMonth(month))}`;
}

export interface CalendarCell {
  date: DateKey;
  /** false = führender/folgender Tag eines Nachbarmonats */
  inMonth: boolean;
}

/** Raster in ganzen Wochen Mo–So, das den Monat vollständig abdeckt (4–6 Zeilen). */
export function monthGrid(month: MonthKey): CalendarCell[][] {
  const first = firstDay(month);
  const last = lastDay(month);
  const start = addDays(first, 1 - isoWeekday(first));
  const end = addDays(last, 7 - isoWeekday(last));
  const weeks: CalendarCell[][] = [];
  for (let monday = start; monday <= end; monday = addDays(monday, 7)) {
    const week: CalendarCell[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(monday, i);
      week.push({ date, inMonth: monthOf(date) === month });
    }
    weeks.push(week);
  }
  return weeks;
}

/**
 * Darstellung einer geplanten Einheit im Kalender:
 * - done:    erledigt
 * - skipped: übersprungen (jeder Grund außer „An anderem Tag gemacht“, auch Krank/Verletzt)
 * - missed:  vergangener Tag ohne Eintrag
 * - open:    heute, noch ohne Eintrag
 * - future:  geplant (Zukunft)
 */
export type CalendarState = 'done' | 'skipped' | 'missed' | 'open' | 'future';

/** Zustand für den Kalender; `null` = „An anderem Tag gemacht“ (taucht nicht auf). */
export function calendarState(outcome: Outcome, entryStatus?: 'done' | 'skipped'): CalendarState | null {
  if (outcome === 'ignored') return null;
  if (outcome === 'done') return 'done';
  if (outcome === 'excused' || entryStatus === 'skipped') return 'skipped';
  return outcome === 'missed' ? 'missed' : outcome;
}

export const STATE_LABEL: Record<CalendarState, string> = {
  done: 'erledigt',
  skipped: 'übersprungen',
  missed: 'nicht eingetragen',
  open: 'offen',
  future: 'geplant',
};

export interface MonthSummary {
  done: number;
  skipped: number;
  /** geplant, offen oder ohne Eintrag */
  planned: number;
  total: number;
}

/** Zählt die Zustände eines Monats (Einträge mit `null` werden nicht gezählt). */
export function summarizeMonth(states: ReadonlyArray<CalendarState | null>): MonthSummary {
  const s: MonthSummary = { done: 0, skipped: 0, planned: 0, total: 0 };
  for (const st of states) {
    if (st === null) continue;
    s.total++;
    if (st === 'done') s.done++;
    else if (st === 'skipped') s.skipped++;
    else s.planned++;
  }
  return s;
}

/**
 * Vorlese-Text einer Tageszelle, z. B. „17. Dezember: Push erledigt, Bauch übersprungen“.
 * Kranktag: „17. Dezember: krank“ bzw. „17. Dezember: verletzt, Push übersprungen“.
 */
export function dayAriaLabel(
  date: DateKey,
  units: ReadonlyArray<{ name: string; state: CalendarState }>,
  today: DateKey,
  sick?: SickReason,
): string {
  const head = `${formatDayOfMonth(date)}${date === today ? ' (heute)' : ''}`;
  const parts = units.map((u) => `${u.name} ${STATE_LABEL[u.state]}`);
  if (sick) return `${head}: ${[sick, ...parts].join(', ')}`;
  if (units.length === 0) return `${head}: Ruhetag`;
  return `${head}: ${parts.join(', ')}`;
}

import type { DateKey } from './types';

/*
 * Tage werden als Text "YYYY-MM-DD" gespeichert. Gerechnet wird mit UTC-Mitternacht dieser
 * Tage: UTC kennt keine Zeitumstellung, deshalb hat jeder Tag hier exakt 24 Stunden.
 * Nur `toDateKey` schaut auf die lokale Uhr des Geräts.
 */

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Lokaler Kalendertag eines Zeitpunkts. */
export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayKey(now: Date = new Date()): DateKey {
  return toDateKey(now);
}

/** UTC-Mitternacht des Tages in ms (nur zum Rechnen und Formatieren). */
export function keyToUtc(key: DateKey): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcToKey(ms: number): DateKey {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isDateKey(value: unknown): value is DateKey {
  return typeof value === 'string' && DATE_RE.test(value) && utcToKey(keyToUtc(value)) === value;
}

export function addDays(key: DateKey, days: number): DateKey {
  return utcToKey(keyToUtc(key) + days * DAY_MS);
}

/** Anzahl Tage von `from` bis `to` (positiv, wenn `to` später ist). */
export function diffDays(from: DateKey, to: DateKey): number {
  return Math.round((keyToUtc(to) - keyToUtc(from)) / DAY_MS);
}

/** ISO-Wochentag: 1 = Montag … 7 = Sonntag. */
export function isoWeekday(key: DateKey): number {
  const d = new Date(keyToUtc(key)).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Montag der Woche, in der `key` liegt. */
export function startOfWeek(key: DateKey): DateKey {
  return addDays(key, 1 - isoWeekday(key));
}

/** Alle Tage von `from` bis einschließlich `to`. */
export function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export function minKey(a: DateKey, b: DateKey): DateKey {
  return a < b ? a : b;
}

export function maxKey(a: DateKey, b: DateKey): DateKey {
  return a > b ? a : b;
}

// --- Formatierung (deutsch) -------------------------------------------------

const fmtLong = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const fmtLongYear = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const fmtDayMonth = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtNumeric = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const fmtTime = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const WEEKDAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;

/** „Samstag, 19. Dezember“ (mit Jahr, wenn es nicht das aktuelle ist). */
export function formatLong(key: DateKey, today?: DateKey): string {
  const sameYear = today ? today.slice(0, 4) === key.slice(0, 4) : true;
  return (sameYear ? fmtLong : fmtLongYear).format(keyToUtc(key));
}

/** „19. Dez.“ */
export function formatDayMonth(key: DateKey): string {
  return fmtDayMonth.format(keyToUtc(key));
}

/** „19.12.2026“ */
export function formatNumeric(key: DateKey): string {
  return fmtNumeric.format(keyToUtc(key));
}

/** Lokale Uhrzeit eines Zeitpunkts, „18:42“. */
export function formatTime(ms: number): string {
  return fmtTime.format(ms);
}

export function weekdayShort(key: DateKey): string {
  return WEEKDAY_SHORT[isoWeekday(key) - 1];
}

/** „14.–20. Dez.“ bzw. „29. Dez. – 4. Jan.“ */
export function formatWeekRange(monday: DateKey): string {
  const sunday = addDays(monday, 6);
  if (monday.slice(0, 7) === sunday.slice(0, 7)) {
    return `${Number(monday.slice(8))}.–${formatDayMonth(sunday)}`;
  }
  return `${formatDayMonth(monday)} – ${formatDayMonth(sunday)}`;
}

/** Ganze Tage zwischen zwei Zeitpunkten nach lokalem Kalender. */
export function calendarDaysBetween(fromMs: number, toMs: number): number {
  return diffDays(toDateKey(new Date(fromMs)), toDateKey(new Date(toMs)));
}

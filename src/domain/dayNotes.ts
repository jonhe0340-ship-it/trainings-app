import { isDateKey } from './dates';
import type { DateKey, DayNote, SickReason } from './types';

/*
 * Tagesnotizen: Schlaf (Stunden der Nacht davor), Stimmung und Energie (1–5), Sauna und ein freier Text.
 */

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const MAX_NOTE_LENGTH = 500;

export const MOOD_LABELS: Record<number, string> = { 1: 'Schlecht', 2: 'Eher schlecht', 3: 'Okay', 4: 'Gut', 5: 'Sehr gut' };
export const ENERGY_LABELS: Record<number, string> = { 1: 'Sehr müde', 2: 'Müde', 3: 'Normal', 4: 'Fit', 5: 'Voller Energie' };

export function isRating(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= RATING_MIN && v <= RATING_MAX;
}

export const SICK_LABELS: Record<SickReason, string> = { krank: 'Krank', verletzt: 'Verletzt' };

export function isSickReason(v: unknown): v is SickReason {
  return v === 'krank' || v === 'verletzt';
}

/** Tage, die als ganz krank bzw. verletzt markiert sind. */
export function sickDays(notes: readonly DayNote[]): Set<DateKey> {
  return new Set(notes.filter((n) => n.sick).map((n) => n.date));
}

export function isSleep(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 24;
}

/** Hat die Notiz irgendeinen Inhalt? */
export function hasContent(n: Partial<DayNote>): boolean {
  return n.sick !== undefined || n.sleepHours !== undefined || n.mood !== undefined || n.energy !== undefined || n.sauna === true || !!n.note?.trim();
}

/** Liest eine Tagesnotiz aus Datenbank oder Backup; ungültige Felder fallen weg. */
export function normalizeDayNote(raw: unknown): DayNote | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || !isDateKey(r.date)) return null;
  const note: DayNote = { date: r.date as DateKey, updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0 };
  if (isSickReason(r.sick)) note.sick = r.sick;
  if (isSleep(r.sleepHours)) note.sleepHours = Math.round(r.sleepHours * 10) / 10;
  if (isRating(r.mood)) note.mood = r.mood;
  if (isRating(r.energy)) note.energy = r.energy;
  if (r.sauna === true) note.sauna = true;
  if (typeof r.note === 'string' && r.note.trim()) note.note = r.note.slice(0, MAX_NOTE_LENGTH);
  return note;
}

/** Kranktage im Zeitraum (beide Enden eingeschlossen). */
export function sickCount(notes: readonly DayNote[], from: DateKey, to: DateKey): number {
  return notes.filter((n) => n.sick && n.date >= from && n.date <= to).length;
}

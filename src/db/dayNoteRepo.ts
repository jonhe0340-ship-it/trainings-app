import { hasContent, normalizeDayNote } from '../domain/dayNotes';
import type { DateKey, DayNote } from '../domain/types';
import { read, write } from './db';

/** Alle Tagesnotizen, älteste zuerst. */
export function loadDayNotes(): Promise<DayNote[]> {
  return read(['dayNotes'], async (tx) => {
    const raw = await tx.objectStore('dayNotes').getAll();
    return raw.flatMap((r) => normalizeDayNote(r) ?? []).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  });
}

export type DayNoteFields = Partial<Pick<DayNote, 'sleepHours' | 'mood' | 'energy' | 'note'>>;

/**
 * Felder einer Tagesnotiz ändern. `undefined` im Patch löscht das Feld.
 * Bleibt nichts übrig, wird die Notiz entfernt.
 */
export function saveDayNote(date: DateKey, patch: DayNoteFields, now: number = Date.now()): Promise<DayNote | null> {
  return write('Tagesnotiz speichern', ['dayNotes'], async (tx) => {
    const store = tx.objectStore('dayNotes');
    const current = normalizeDayNote(await store.get(date)) ?? { date, updatedAt: now };
    const next: DayNote = { ...current, ...patch, date, updatedAt: now };
    for (const key of ['sleepHours', 'mood', 'energy', 'note'] as const) if (next[key] === undefined) delete next[key];
    const clean = normalizeDayNote(next);
    if (!clean || !hasContent(clean)) {
      await store.delete(date);
      return null;
    }
    await store.put(clean);
    return clean;
  });
}

import { hasContent, normalizeDayNote } from '../domain/dayNotes';
import type { DateKey, DayNote, Entry, SickReason } from '../domain/types';
import { read, write } from './db';
import { newId } from './ids';

/** Alle Tagesnotizen, älteste zuerst. */
export function loadDayNotes(): Promise<DayNote[]> {
  return read(['dayNotes'], async (tx) => {
    const raw = await tx.objectStore('dayNotes').getAll();
    return raw.flatMap((r) => normalizeDayNote(r) ?? []).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  });
}

export type DayNoteFields = Partial<Pick<DayNote, 'sick' | 'sleepHours' | 'mood' | 'energy' | 'sauna' | 'note'>>;

/**
 * Felder einer Tagesnotiz ändern. `undefined` im Patch löscht das Feld.
 * Bleibt nichts übrig, wird die Notiz entfernt.
 */
export function saveDayNote(date: DateKey, patch: DayNoteFields, now: number = Date.now()): Promise<DayNote | null> {
  return write('Tagesnotiz speichern', ['dayNotes'], async (tx) => {
    const store = tx.objectStore('dayNotes');
    const current = normalizeDayNote(await store.get(date)) ?? { date, updatedAt: now };
    const next: DayNote = { ...current, ...patch, date, updatedAt: now };
    for (const key of ['sick', 'sleepHours', 'mood', 'energy', 'sauna', 'note'] as const) if (next[key] === undefined) delete next[key];
    const clean = normalizeDayNote(next);
    if (!clean || !hasContent(clean)) {
      await store.delete(date);
      return null;
    }
    await store.put(clean);
    return clean;
  });
}

/**
 * Ganzen Tag als krank/verletzt markieren (`reason`) oder das zurücknehmen (`null`).
 * Mit Plan: alle noch offenen Einheiten (`openUnitIds`) werden mit diesem Grund übersprungen.
 * Beim Zurücknehmen verschwinden genau diese automatisch angelegten Einträge wieder.
 */
export function setSickDay(date: DateKey, reason: SickReason | null, openUnitIds: readonly string[] = [], now: number = Date.now()): Promise<void> {
  return write(reason ? 'Krank/Verletzt eintragen' : 'Krank/Verletzt zurücknehmen', ['dayNotes', 'entries'], async (tx) => {
    const notes = tx.objectStore('dayNotes');
    const current = normalizeDayNote(await notes.get(date)) ?? { date, updatedAt: now };
    const next: DayNote = { ...current, updatedAt: now };
    if (reason) next.sick = reason;
    else delete next.sick;
    if (hasContent(next)) await notes.put(next);
    else await notes.delete(date);

    const entries = tx.objectStore('entries');
    const sameDay = await entries.index('date').getAll(date);
    // Alte automatische Einträge entfernen (bei Zurücknehmen oder Wechsel krank ↔ verletzt)
    for (const e of sameDay) if (e.sickDay) await entries.delete(e.id);
    if (!reason) return;
    const taken = new Set(sameDay.filter((e) => !e.sickDay).map((e) => e.unitTypeId));
    for (const unitTypeId of openUnitIds) {
      if (taken.has(unitTypeId)) continue;
      const entry: Entry = { id: newId(), date, unitTypeId, status: 'skipped', reason, at: now, createdAt: now, updatedAt: now, sickDay: true };
      await entries.put(entry);
    }
  });
}

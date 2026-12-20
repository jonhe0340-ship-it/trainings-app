import { normalizeBodyWeight, sortByDate } from '../domain/bodyWeight';
import type { BodyWeight, DateKey } from '../domain/types';
import { read, write } from './db';
import { newId } from './ids';

/*
 * Körpergewicht: höchstens ein Wert pro Tag. Ein neuer Wert für denselben Tag ersetzt den alten.
 */

/** Alle Werte, älteste zuerst. */
export function loadBodyWeights(): Promise<BodyWeight[]> {
  return read(['bodyWeights'], async (tx) => {
    const raw = await tx.objectStore('bodyWeights').getAll();
    return sortByDate(raw.flatMap((r) => normalizeBodyWeight(r) ?? []));
  });
}

/** Speichert den Wert eines Tages. Gibt den vorherigen Wert dieses Tages zurück (für „Rückgängig“). */
export function saveBodyWeight(date: DateKey, kg: number, now: number = Date.now()): Promise<{ saved: BodyWeight; previous?: BodyWeight }> {
  return write('Körpergewicht speichern', ['bodyWeights'], async (tx) => {
    const store = tx.objectStore('bodyWeights');
    const sameDay = await store.index('date').getAll(date);
    const previous = sameDay[0];
    // Sollten je mehrere Werte am selben Tag liegen (z. B. aus einem Import), bleibt nur einer.
    for (const extra of sameDay.slice(1)) await store.delete(extra.id);
    const saved: BodyWeight = previous
      ? { ...previous, kg, updatedAt: now }
      : { id: newId(), date, kg, createdAt: now, updatedAt: now };
    await store.put(saved);
    return previous ? { saved, previous } : { saved };
  });
}

export function deleteBodyWeight(id: string): Promise<void> {
  return write('Körpergewicht löschen', ['bodyWeights'], async (tx) => {
    await tx.objectStore('bodyWeights').delete(id);
  });
}

/** Stellt einen gelöschten oder überschriebenen Wert wieder her („Rückgängig“). */
export function restoreBodyWeight(record: BodyWeight): Promise<void> {
  return write('Körpergewicht wiederherstellen', ['bodyWeights'], async (tx) => {
    const store = tx.objectStore('bodyWeights');
    for (const other of await store.index('date').getAll(record.date)) {
      if (other.id !== record.id) await store.delete(other.id);
    }
    await store.put(record);
  });
}

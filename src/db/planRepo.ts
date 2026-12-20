import { isoWeekday } from '../domain/dates';
import { applyPermanentChange, sameUnits, weeklyUnitsFor } from '../domain/planEdit';
import type { DateKey, UnitKind, UnitType } from '../domain/types';
import { validateUnitName } from '../domain/unitTypes';
import { write, read } from './db';
import type { WriteTx } from './db';
import { newId } from './ids';

/*
 * Wochenplan und Einheitstypen ändern.
 */

export type PlanScope = 'day' | 'permanent';

async function setWeekdayFrom(tx: WriteTx, from: DateKey, weekdayIndex: number, ids: string[], now: number) {
  const store = tx.objectStore('planVersions');
  const versions = await store.getAll();
  const change = applyPermanentChange(versions, from, weekdayIndex, ids, { id: newId(), createdAt: now });
  for (const id of change.remove) await store.delete(id);
  for (const v of change.put) await store.put(v);
}

/**
 * Plan für einen Tag ändern.
 * - `day`: nur dieses Datum (Ausnahme). Entspricht die Auswahl dem Wochenplan, entfällt die Ausnahme.
 * - `permanent`: dieser Wochentag ab diesem Datum; eine Ausnahme an genau diesem Tag entfällt.
 */
export function saveDayPlan(date: DateKey, ids: string[], scope: PlanScope, now: number = Date.now()): Promise<void> {
  return write('Plan ändern', ['planVersions', 'dayOverrides'], async (tx) => {
    const overrides = tx.objectStore('dayOverrides');
    if (scope === 'permanent') {
      await setWeekdayFrom(tx, date, isoWeekday(date) - 1, ids, now);
      await overrides.delete(date);
      return;
    }
    const versions = await tx.objectStore('planVersions').getAll();
    if (sameUnits(weeklyUnitsFor(versions, date), ids)) await overrides.delete(date);
    else await overrides.put({ date, unitTypeIds: [...ids], updatedAt: now });
  });
}

/**
 * Einheiten eines Tages im Modus ohne Plan festlegen. Es gibt keinen Wochenplan als Grundlage:
 * Die Auswahl wird als Tagesänderung gespeichert, eine leere Auswahl entfernt sie.
 */
export function saveFreeDay(date: DateKey, ids: string[], now: number = Date.now()): Promise<void> {
  return write('Einheiten eintragen', ['dayOverrides'], async (tx) => {
    const overrides = tx.objectStore('dayOverrides');
    if (ids.length === 0) await overrides.delete(date);
    else await overrides.put({ date, unitTypeIds: [...ids], updatedAt: now, free: true });
  });
}

/** Einen Wochentag dauerhaft ab `from` ändern (aus der Wochenplan-Ansicht). Ausnahmen bleiben. */
export function saveWeekdayPlan(weekdayIndex: number, ids: string[], from: DateKey, now: number = Date.now()): Promise<void> {
  return write('Wochenplan ändern', ['planVersions'], (tx) => setWeekdayFrom(tx, from, weekdayIndex, ids, now));
}

/** Ausnahme für einen Tag entfernen – es gilt wieder der Wochenplan. */
export function resetDayOverride(date: DateKey): Promise<void> {
  return write('Plan zurücksetzen', ['dayOverrides'], async (tx) => {
    await tx.objectStore('dayOverrides').delete(date);
  });
}

// --- Einheitstypen -------------------------------------------------------------

export interface UnitTypeInput {
  name: string;
  color: string;
  kind: UnitKind;
}

/** Fachlicher Fehler (z. B. Name doppelt). Die Meldung ist für Menschen geschrieben. */
export class UnitTypeError extends Error {}

export function createUnitType(input: UnitTypeInput, now: number = Date.now()): Promise<UnitType> {
  return write('Einheitstyp anlegen', ['unitTypes'], async (tx) => {
    const store = tx.objectStore('unitTypes');
    const all = await store.getAll();
    const problem = validateUnitName(input.name, all);
    if (problem) throw new UnitTypeError(problem);
    const unit: UnitType = {
      id: newId(),
      name: input.name.trim(),
      color: input.color,
      kind: input.kind,
      archived: false,
      order: all.reduce((max, t) => Math.max(max, t.order), -1) + 1,
      createdAt: now,
    };
    await store.put(unit);
    return unit;
  });
}

export function updateUnitType(id: string, input: UnitTypeInput): Promise<void> {
  return write('Einheitstyp ändern', ['unitTypes'], async (tx) => {
    const store = tx.objectStore('unitTypes');
    const all = await store.getAll();
    const current = all.find((t) => t.id === id);
    if (!current) throw new UnitTypeError('Diesen Einheitstyp gibt es nicht mehr.');
    const problem = validateUnitName(input.name, all, id);
    if (problem) throw new UnitTypeError(problem);
    const next: UnitType = { ...current, name: input.name.trim(), color: input.color, kind: input.kind };
    // Ein Lauf-Untertyp passt nur zu Läufen.
    if (next.kind !== 'lauf') delete next.runKind;
    await store.put(next);
  });
}

export function setUnitTypeArchived(id: string, archived: boolean): Promise<void> {
  return write(archived ? 'Archivieren' : 'Wiederherstellen', ['unitTypes'], async (tx) => {
    const store = tx.objectStore('unitTypes');
    const current = await store.get(id);
    if (current) await store.put({ ...current, archived });
  });
}

export interface UnitTypeUsage {
  entries: number;
  templates: number;
  /** Kommt in irgendeiner Planversion oder Tages-Ausnahme vor. */
  planned: boolean;
}

export function isUnused(u: UnitTypeUsage): boolean {
  return u.entries === 0 && u.templates === 0 && !u.planned;
}

export function unitTypeUsage(id: string): Promise<UnitTypeUsage> {
  return read(['entries', 'templates', 'planVersions', 'dayOverrides'], async (tx) => {
    const [entries, templates, versions, overrides] = await Promise.all([
      tx.objectStore('entries').index('unitTypeId').count(id),
      tx.objectStore('templates').index('unitTypeId').count(id),
      tx.objectStore('planVersions').getAll(),
      tx.objectStore('dayOverrides').getAll(),
    ]);
    const planned = versions.some((v) => v.days.some((d) => d.includes(id))) || overrides.some((o) => o.unitTypeIds.includes(id));
    return { entries, templates, planned };
  });
}

/** Löscht nur unbenutzte Typen. Benutzte werden archiviert, damit ihre Historie bleibt. */
export function deleteUnitType(id: string): Promise<void> {
  return write('Einheitstyp löschen', ['unitTypes', 'entries', 'templates', 'planVersions', 'dayOverrides'], async (tx) => {
    const [entries, templates, versions, overrides] = await Promise.all([
      tx.objectStore('entries').index('unitTypeId').count(id),
      tx.objectStore('templates').index('unitTypeId').count(id),
      tx.objectStore('planVersions').getAll(),
      tx.objectStore('dayOverrides').getAll(),
    ]);
    const planned = versions.some((v) => v.days.some((d) => d.includes(id))) || overrides.some((o) => o.unitTypeIds.includes(id));
    if (!isUnused({ entries, templates, planned })) {
      throw new UnitTypeError('Der Einheitstyp wird schon verwendet und kann nur archiviert werden.');
    }
    await tx.objectStore('unitTypes').delete(id);
  });
}

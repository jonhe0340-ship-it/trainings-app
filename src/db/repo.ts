import { defaultSettings } from '../domain/defaults';
import { normalizeBodyweightNames } from '../domain/bodyweightExercises';
import { normalizeGoals, normalizeModes } from '../domain/modes';
import type { DateKey, DayOverride, Entry, PlanVersion, SettingRecord, Settings, SkipReason, UnitType } from '../domain/types';
import { read, write } from './db';
import { newId } from './ids';
import { STORE_NAMES } from './schema';
import type { Dump } from './schema';

/** Alles, was Startseite, Woche und Streaks brauchen. Die Datenmengen sind klein (wenige tausend Einträge). */
export interface CoreData {
  unitTypes: UnitType[];
  planVersions: PlanVersion[];
  overrides: DayOverride[];
  entries: Entry[];
  settings: Settings;
}

export function settingsFromRecords(records: readonly SettingRecord[], now: Date = new Date()): Settings {
  const settings = defaultSettings(now) as unknown as Record<string, unknown>;
  for (const r of records) {
    if (r.key in settings) settings[r.key] = r.value;
  }
  // Listen aus Datenbank oder Backup nie ungeprüft übernehmen
  settings.trainingModes = normalizeModes(settings.trainingModes);
  settings.weeklyGoals = normalizeGoals(settings.weeklyGoals);
  settings.restEnabled = settings.restEnabled !== false;
  settings.bodyweightExercises = normalizeBodyweightNames(settings.bodyweightExercises);
  return settings as unknown as Settings;
}

export function loadCore(): Promise<CoreData> {
  return read(['unitTypes', 'planVersions', 'dayOverrides', 'entries', 'settings'], async (tx) => {
    const [unitTypes, planVersions, overrides, entries, settingRecords] = await Promise.all([
      tx.objectStore('unitTypes').getAll(),
      tx.objectStore('planVersions').getAll(),
      tx.objectStore('dayOverrides').getAll(),
      tx.objectStore('entries').getAll(),
      tx.objectStore('settings').getAll(),
    ]);
    unitTypes.sort((a, b) => a.order - b.order);
    return { unitTypes, planVersions, overrides, entries, settings: settingsFromRecords(settingRecords) };
  });
}

export function loadSettings(): Promise<Settings> {
  return read(['settings'], async (tx) => settingsFromRecords(await tx.objectStore('settings').getAll()));
}

export function saveSetting<K extends keyof Settings>(key: K, value: Settings[K], label = 'Einstellung'): Promise<void> {
  return write(label, ['settings'], async (tx) => {
    await tx.objectStore('settings').put({ key, value });
  });
}

// --- Abhaken und Überspringen ------------------------------------------------

interface EntryPatch {
  status: Entry['status'];
  reason?: SkipReason;
  note?: string;
}

function upsertEntry(label: string, date: DateKey, unitTypeId: string, patch: EntryPatch, now: number): Promise<Entry> {
  return write(label, ['entries'], async (tx) => {
    const store = tx.objectStore('entries');
    const existing = await store.index('dateUnit').get([date, unitTypeId]);
    const entry: Entry = {
      id: existing?.id ?? newId(),
      date,
      unitTypeId,
      status: patch.status,
      at: now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (patch.reason) entry.reason = patch.reason;
    const note = patch.note?.trim();
    if (note) entry.note = note;
    if (existing?.workoutId) entry.workoutId = existing.workoutId;
    if (existing?.runId) entry.runId = existing.runId;
    await store.put(entry);
    return entry;
  });
}

export function markDone(date: DateKey, unitTypeId: string, now: number = Date.now()): Promise<Entry> {
  return upsertEntry('Abhaken', date, unitTypeId, { status: 'done' }, now);
}

export function markSkipped(
  date: DateKey,
  unitTypeId: string,
  reason: SkipReason,
  note?: string,
  now: number = Date.now(),
): Promise<Entry> {
  return upsertEntry('Überspringen', date, unitTypeId, { status: 'skipped', reason, note }, now);
}

/** Entfernt Abhaken/Überspringen, die Einheit ist danach wieder offen. */
export function clearEntry(date: DateKey, unitTypeId: string): Promise<void> {
  return write('Eintrag entfernen', ['entries'], async (tx) => {
    const store = tx.objectStore('entries');
    const key = await store.index('dateUnit').getKey([date, unitTypeId]);
    if (key !== undefined) await store.delete(key);
  });
}

/**
 * Stellt den vorherigen Zustand einer Einheit exakt wieder her (für „Rückgängig“),
 * inklusive ursprünglicher Uhrzeit. `previous` leer = Einheit wieder offen.
 */
export function restoreEntry(date: DateKey, unitTypeId: string, previous: Entry | undefined): Promise<void> {
  return write('Rückgängig', ['entries'], async (tx) => {
    const store = tx.objectStore('entries');
    const key = await store.index('dateUnit').getKey([date, unitTypeId]);
    if (key !== undefined) await store.delete(key);
    if (previous) await store.put(structuredClone(previous));
  });
}

// --- Export / Import ---------------------------------------------------------

export function exportDump(): Promise<Dump> {
  return read([...STORE_NAMES], async (tx) => {
    const dump: Dump = {};
    for (const name of STORE_NAMES) dump[name] = await tx.objectStore(name).getAll();
    return dump;
  });
}

/** Ersetzt ALLE Daten in einer einzigen Transaktion. Schlägt etwas fehl, bleibt der alte Stand. */
export function replaceAllData(dump: Dump): Promise<void> {
  return write('Daten wiederherstellen', [...STORE_NAMES], async (tx) => {
    for (const name of STORE_NAMES) {
      const store = tx.objectStore(name);
      await store.clear();
      for (const record of dump[name] ?? []) await store.put(record as never);
    }
  });
}

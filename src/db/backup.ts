import { isDateKey } from '../domain/dates';
import { MIGRATIONS, latestVersion, migrateDump } from './migrations';
import type { MigrationStep } from './migrations';
import { STORE_NAMES } from './schema';
import type { Dump, StoreName } from './schema';

/*
 * Backup-Format (JSON). Dasselbe Format nutzen die automatischen Sicherheitskopien.
 * Reine Funktionen ohne Datenbank, damit sie vollständig testbar sind.
 */

export const BACKUP_APP_ID = 'trainings-app';

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  /** ISO-Zeitpunkt des Exports. */
  exportedAt: string;
  counts: Partial<Record<StoreName, number>>;
  data: Dump;
}

export const STORE_LABELS: Record<StoreName, string> = {
  settings: 'Einstellungen',
  unitTypes: 'Einheitstypen',
  planVersions: 'Planversionen',
  dayOverrides: 'Tagesänderungen',
  entries: 'Einträge',
  templates: 'Vorlagen',
  workouts: 'Trainings',
  runs: 'Läufe',
  bodyWeights: 'Körpergewicht',
  dayNotes: 'Tagesnotizen',
};

export function countRecords(dump: Dump): Partial<Record<StoreName, number>> {
  const counts: Partial<Record<StoreName, number>> = {};
  for (const name of STORE_NAMES) counts[name] = dump[name]?.length ?? 0;
  return counts;
}

export function makeBackup(dump: Dump, schemaVersion: number, now: Date = new Date()): BackupFile {
  return {
    app: BACKUP_APP_ID,
    schemaVersion,
    exportedAt: now.toISOString(),
    counts: countRecords(dump),
    data: dump,
  };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** „training-backup-2026-12-19-1803.json“ (lokale Zeit). */
export function backupFileName(now: Date = new Date()): string {
  const d = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `training-backup-${d}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

export interface ParsedBackup {
  exportedAt: string;
  fromVersion: number;
  /** Auf das aktuelle Schema migrierte Daten. */
  dump: Dump;
  counts: Partial<Record<StoreName, number>>;
}

export type ParseResult = { ok: true; value: ParsedBackup } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isPos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const isStrArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

type Check = (r: Record<string, unknown>) => boolean;

const RECORD_CHECKS: Record<StoreName, Check> = {
  settings: (r) => isStr(r.key),
  unitTypes: (r) =>
    isStr(r.id) && isStr(r.name) && isStr(r.color) && ['kraft', 'lauf', 'sonstiges'].includes(r.kind as string),
  planVersions: (r) =>
    isStr(r.id) && isDateKey(r.validFrom) && Array.isArray(r.days) && r.days.length === 7 && r.days.every(isStrArray),
  dayOverrides: (r) => isDateKey(r.date) && isStrArray(r.unitTypeIds),
  entries: (r) =>
    isStr(r.id) &&
    isDateKey(r.date) &&
    isStr(r.unitTypeId) &&
    (r.status === 'done' || r.status === 'skipped') &&
    typeof r.at === 'number' &&
    Number.isFinite(r.at),
  templates: (r) => isStr(r.id) && isStr(r.unitTypeId) && typeof r.name === 'string' && Array.isArray(r.exercises),
  workouts: (r) =>
    isStr(r.id) && isDateKey(r.date) && isStr(r.unitTypeId) && (r.status === 'active' || r.status === 'done') && Array.isArray(r.exercises),
  runs: (r) => isStr(r.id) && isDateKey(r.date) && isStr(r.unitTypeId) && isPos(r.distanceKm) && isPos(r.durationSec),
  bodyWeights: (r) => isStr(r.id) && isDateKey(r.date) && isPos(r.kg),
  dayNotes: (r) => isDateKey(r.date),
};

/** Prüft Daten im aktuellen Schema. Liefert eine Fehlermeldung oder `null`. */
export function validateDump(dump: Dump): string | null {
  for (const name of STORE_NAMES) {
    const records = dump[name];
    if (records === undefined) continue;
    if (!Array.isArray(records)) return `„${STORE_LABELS[name]}“ ist keine Liste.`;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (!isObj(r) || !RECORD_CHECKS[name](r)) {
        return `Ungültiger Datensatz in „${STORE_LABELS[name]}“ (Nr. ${i + 1}).`;
      }
    }
  }
  if (!dump.planVersions?.length) return 'Das Backup enthält keinen Wochenplan.';
  const seen = new Set<string>();
  for (const e of (dump.entries ?? []) as Array<{ date: string; unitTypeId: string }>) {
    const key = `${e.date}|${e.unitTypeId}`;
    if (seen.has(key)) return `Doppelter Eintrag für ${e.date} (${e.unitTypeId}).`;
    seen.add(key);
  }
  return null;
}

/** Liest eine Backup-Datei, prüft sie und bringt sie auf das aktuelle Schema. */
export function parseBackup(text: string, steps: readonly MigrationStep[] = MIGRATIONS): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Die Datei ist kein gültiges JSON.' };
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP_ID) {
    return { ok: false, error: 'Die Datei ist kein Backup dieser App.' };
  }
  const version = raw.schemaVersion;
  const current = latestVersion(steps);
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: 'Im Backup fehlt die Schema-Version.' };
  }
  if (version > current) {
    return {
      ok: false,
      error: `Das Backup stammt aus einer neueren App-Version (Schema ${version}, diese App kennt ${current}). Bitte zuerst die App aktualisieren.`,
    };
  }
  if (!isObj(raw.data)) return { ok: false, error: 'Im Backup fehlen die Daten.' };
  const exportedAt = typeof raw.exportedAt === 'string' && !Number.isNaN(Date.parse(raw.exportedAt)) ? raw.exportedAt : '';
  if (!exportedAt) return { ok: false, error: 'Im Backup fehlt das Exportdatum.' };

  // Nur bekannte Stores übernehmen; fehlende als leer behandeln.
  const input: Dump = {};
  for (const name of STORE_NAMES) {
    const value = (raw.data as Record<string, unknown>)[name];
    if (value !== undefined) input[name] = value as unknown[];
  }
  const shapeError = Object.entries(input).find(([, v]) => !Array.isArray(v));
  if (shapeError) return { ok: false, error: `„${STORE_LABELS[shapeError[0] as StoreName]}“ ist keine Liste.` };

  let dump: Dump;
  try {
    dump = migrateDump(input, version, steps);
  } catch (e) {
    return { ok: false, error: `Das Backup konnte nicht auf die aktuelle Version gebracht werden: ${(e as Error).message}` };
  }
  for (const name of STORE_NAMES) dump[name] ??= [];

  const error = validateDump(dump);
  if (error) return { ok: false, error };
  return { ok: true, value: { exportedAt, fromVersion: version, dump, counts: countRecords(dump) } };
}

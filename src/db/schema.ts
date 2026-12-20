import type { DBSchema } from 'idb';
import type { DayOverride, Entry, GenericRecord, PlanVersion, SettingRecord, Template, UnitType, Workout } from '../domain/types';

export const DB_NAME = 'trainings-app';
/** Getrennte Datenbank für automatische Sicherheitskopien (vor Migration und Import). */
export const SNAPSHOT_DB_NAME = 'trainings-app-sicherungen';

/** Alle Stores der Haupt-Datenbank. Neue Stores nur über eine Migration hinzufügen. */
export const STORE_NAMES = [
  'settings',
  'unitTypes',
  'planVersions',
  'dayOverrides',
  'entries',
  'templates',
  'workouts',
  'runs',
  'bodyWeights',
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

export interface AppDB extends DBSchema {
  settings: { key: string; value: SettingRecord };
  unitTypes: { key: string; value: UnitType };
  planVersions: { key: string; value: PlanVersion; indexes: { validFrom: string } };
  dayOverrides: { key: string; value: DayOverride };
  entries: {
    key: string;
    value: Entry;
    indexes: { date: string; dateUnit: [string, string]; unitTypeId: string };
  };
  templates: { key: string; value: Template; indexes: { unitTypeId: string } };
  workouts: { key: string; value: Workout; indexes: { date: string; status: string } };
  // Die folgenden Stores werden in späteren Etappen mit Leben gefüllt.
  runs: { key: string; value: GenericRecord; indexes: { date: string } };
  bodyWeights: { key: string; value: GenericRecord; indexes: { date: string } };
}

/** Inhalt aller Stores als einfache Arrays – Format von Backups, Sicherheitskopien und Migrationen. */
export type Dump = Partial<Record<StoreName, unknown[]>>;

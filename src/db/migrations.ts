import type { IDBPDatabase, IDBPTransaction } from 'idb';
import type { Dump } from './schema';

/*
 * Versioniertes Datenschema.
 *
 * Jeder Schritt hebt die Datenbank um genau eine Version an:
 * - `schema` legt Stores und Indizes an (läuft im IndexedDB-Upgrade).
 * - `data` formt vorhandene Daten um. Das ist eine reine Funktion auf JSON-Daten und läuft
 *   sowohl beim Datenbank-Upgrade als auch beim Import eines älteren Backups.
 *
 * Neue Version = neuen Schritt ans Ende anhängen. Bestehende Schritte nie ändern.
 */

// Die Upgrade-Funktionen arbeiten bewusst untypisiert: Sie müssen auch alte Schemata kennen.
export type UpgradeDb = IDBPDatabase<any>;
export type UpgradeTx = IDBPTransaction<any, any, 'versionchange'>;

export interface MigrationStep {
  version: number;
  description: string;
  schema: (db: UpgradeDb, tx: UpgradeTx) => void;
  data?: (dump: Dump) => Dump;
}

export const MIGRATIONS: readonly MigrationStep[] = [
  {
    version: 1,
    description: 'Grundschema: Einstellungen, Einheitstypen, Wochenplan, Einträge, Vorlagen, Trainings, Läufe, Körpergewicht',
    schema(db) {
      db.createObjectStore('settings', { keyPath: 'key' });
      db.createObjectStore('unitTypes', { keyPath: 'id' });
      db.createObjectStore('planVersions', { keyPath: 'id' }).createIndex('validFrom', 'validFrom');
      db.createObjectStore('dayOverrides', { keyPath: 'date' });
      const entries = db.createObjectStore('entries', { keyPath: 'id' });
      entries.createIndex('date', 'date');
      entries.createIndex('dateUnit', ['date', 'unitTypeId'], { unique: true });
      entries.createIndex('unitTypeId', 'unitTypeId');
      db.createObjectStore('templates', { keyPath: 'id' }).createIndex('unitTypeId', 'unitTypeId');
      const workouts = db.createObjectStore('workouts', { keyPath: 'id' });
      workouts.createIndex('date', 'date');
      workouts.createIndex('status', 'status');
      db.createObjectStore('runs', { keyPath: 'id' }).createIndex('date', 'date');
      db.createObjectStore('bodyWeights', { keyPath: 'id' }).createIndex('date', 'date');
    },
  },
  {
    version: 2,
    description: 'Tagesnotizen: Schlaf, Stimmung, Energie und Notiz je Tag',
    schema(db) {
      db.createObjectStore('dayNotes', { keyPath: 'date' });
    },
  },
  {
    version: 3,
    description: 'Ein Training = eine Übungsliste: je Einheit bleibt nur die erste Vorlage',
    schema() {
      // keine neuen Stores
    },
    data: onlyFirstTemplate,
  },
];

/**
 * v3: Je Einheitstyp bleibt nur die erste Vorlage (kleinste Reihenfolge, dann älteste).
 * Trainings im Verlauf, die eine gelöschte Vorlage nutzten, zeigen auf die verbleibende.
 */
export function onlyFirstTemplate(dump: Dump): Dump {
  type Tpl = { id: string; unitTypeId: string; order?: number; createdAt?: number };
  const templates = (dump.templates ?? []) as Tpl[];
  const sorted = [...templates].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const keep = new Map<string, Tpl>();
  for (const t of sorted) if (!keep.has(t.unitTypeId)) keep.set(t.unitTypeId, t);
  const kept = new Set([...keep.values()].map((t) => t.id));
  const replacement = new Map(templates.filter((t) => !kept.has(t.id)).map((t) => [t.id, keep.get(t.unitTypeId)!.id]));
  return {
    ...dump,
    templates: templates.filter((t) => kept.has(t.id)).map((t) => ({ ...t, order: 0 })),
    workouts: (dump.workouts ?? []).map((w) => {
      const wo = w as { templateId?: string | null };
      const to = wo.templateId ? replacement.get(wo.templateId) : undefined;
      return to ? { ...wo, templateId: to } : w;
    }),
  };
}

export function latestVersion(steps: readonly MigrationStep[] = MIGRATIONS): number {
  return steps[steps.length - 1].version;
}

export const SCHEMA_VERSION = latestVersion();

/** Bringt Daten aus Schema-Version `fromVersion` auf den neuesten Stand (ohne das Original zu verändern). */
export function migrateDump(dump: Dump, fromVersion: number, steps: readonly MigrationStep[] = MIGRATIONS): Dump {
  let current: Dump = structuredClone(dump);
  for (const step of steps) {
    if (step.version > fromVersion && step.data) current = step.data(current);
  }
  return current;
}

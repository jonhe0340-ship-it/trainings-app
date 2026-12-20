import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import { makeBackup } from './backup';
import type { BackupFile } from './backup';
import { latestVersion } from './migrations';
import type { MigrationStep, UpgradeTx } from './migrations';
import type { AppDB, Dump, StoreName } from './schema';
import { saveSnapshot } from './snapshots';

/*
 * Öffnet die Haupt-Datenbank sicher:
 * 1. Vorhandene Version ermitteln, ohne etwas anzulegen.
 * 2. Ist ein Update nötig: alle Daten auslesen und als Sicherheitskopie in die zweite Datenbank legen.
 *    Klappt das nicht, wird NICHT migriert.
 * 3. Öffnen mit Upgrade. Schlägt ein Migrationsschritt fehl, bricht IndexedDB die ganze
 *    Upgrade-Transaktion ab – die alten Daten bleiben unverändert.
 */

export type AppDbErrorKind = 'unavailable' | 'newer' | 'snapshot' | 'migration' | 'open';

export class AppDbError extends Error {
  readonly kind: AppDbErrorKind;
  readonly cause: unknown;
  /** Bei fehlgeschlagener Sicherheitskopie: die ausgelesenen Daten zum Herunterladen. */
  readonly rescue?: BackupFile;

  constructor(kind: AppDbErrorKind, message: string, cause?: unknown, rescue?: BackupFile) {
    super(message);
    this.name = 'AppDbError';
    this.kind = kind;
    this.cause = cause;
    this.rescue = rescue;
  }
}

export interface OpenOptions {
  name: string;
  snapshotDbName: string;
  steps: readonly MigrationStep[];
  /** Füllt eine neu angelegte Datenbank mit Startdaten. */
  seed?: (tx: UpgradeTx) => Promise<void>;
  /** Wird aufgerufen, wenn der Browser die Verbindung unerwartet schließt. */
  onTerminated?: () => void;
}

/** Version einer vorhandenen Datenbank, 0 wenn es sie nicht gibt. Legt nichts an. */
export function getExistingVersion(name: string): Promise<number> {
  return new Promise((resolve, reject) => {
    let creating = false;
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => {
      // Gibt es die Datenbank nicht, würde sie jetzt leer angelegt: abbrechen.
      creating = true;
      req.transaction?.abort();
    };
    req.onsuccess = () => {
      const version = req.result.version;
      req.result.close();
      resolve(version);
    };
    req.onerror = (event) => {
      if (creating) {
        event.preventDefault();
        resolve(0);
      } else {
        reject(req.error);
      }
    };
  });
}

/** Liest alle Stores einer vorhandenen Datenbank in der aktuellen Version. */
export async function dumpDatabase(name: string): Promise<{ version: number; dump: Dump }> {
  const db = await openDB(name);
  try {
    const dump: Dump = {};
    const names = Array.from(db.objectStoreNames) as StoreName[];
    if (names.length > 0) {
      const tx = db.transaction(names, 'readonly');
      for (const store of names) dump[store] = await tx.objectStore(store).getAll();
      await tx.done;
    }
    return { version: db.version, dump };
  } finally {
    db.close();
  }
}

async function readAll(tx: UpgradeTx): Promise<Dump> {
  const dump: Dump = {};
  for (const store of Array.from(tx.objectStoreNames) as StoreName[]) {
    dump[store] = await tx.objectStore(store).getAll();
  }
  return dump;
}

async function writeAll(tx: UpgradeTx, dump: Dump): Promise<void> {
  for (const store of Array.from(tx.objectStoreNames) as StoreName[]) {
    const records = dump[store];
    if (!records) continue;
    const os = tx.objectStore(store);
    await os.clear();
    for (const record of records) await os.put(record);
  }
}

export async function openAppDatabase(opts: OpenOptions): Promise<IDBPDatabase<AppDB>> {
  if (typeof indexedDB === 'undefined') {
    throw new AppDbError('unavailable', 'Dieser Browser stellt keinen Datenspeicher (IndexedDB) bereit.');
  }
  const target = latestVersion(opts.steps);

  let existing: number;
  try {
    existing = await getExistingVersion(opts.name);
  } catch (e) {
    throw new AppDbError('open', 'Die Datenbank konnte nicht geöffnet werden.', e);
  }

  if (existing > target) {
    throw new AppDbError(
      'newer',
      `Die gespeicherten Daten stammen von einer neueren App-Version (Schema ${existing}). Bitte die App neu laden, damit sie sich aktualisiert.`,
    );
  }

  if (existing > 0 && existing < target) {
    let backup: BackupFile | undefined;
    try {
      const { version, dump } = await dumpDatabase(opts.name);
      backup = makeBackup(dump, version);
      await saveSnapshot(opts.snapshotDbName, backup, `Vor Datenbank-Update v${version} → v${target}`);
    } catch (e) {
      throw new AppDbError(
        'snapshot',
        'Vor dem Datenbank-Update konnte keine Sicherheitskopie angelegt werden. Das Update wurde nicht ausgeführt, deine Daten sind unverändert.',
        e,
        backup,
      );
    }
  }

  let upgradeError: unknown = null;
  try {
    const db = await openDB<AppDB>(opts.name, target, {
      upgrade(rawDb, oldVersion, _newVersion, tx) {
        // Ein Abbruch wird über openDB gemeldet; das Promise der Transaktion selbst nicht unbehandelt lassen.
        tx.done.catch(() => undefined);
        const db = rawDb as unknown as Parameters<MigrationStep['schema']>[0];
        const utx = tx as unknown as UpgradeTx;
        const run = async () => {
          for (const step of opts.steps) {
            if (step.version <= oldVersion) continue;
            step.schema(db, utx);
            if (oldVersion > 0 && step.data) {
              const before = await readAll(utx);
              await writeAll(utx, step.data(before));
            }
          }
          if (oldVersion === 0 && opts.seed) await opts.seed(utx);
        };
        run().catch((err) => {
          upgradeError = err;
          try {
            tx.abort();
          } catch {
            // Transaktion ist bereits beendet
          }
        });
      },
      blocked() {
        // Eine ältere Verbindung (z. B. zweiter Tab) ist noch offen; IndexedDB wartet, bis sie schließt.
      },
      terminated() {
        opts.onTerminated?.();
      },
    });
    if (upgradeError) throw upgradeError;
    return db;
  } catch (e) {
    const cause = upgradeError ?? e;
    if (existing > 0 && existing < target) {
      throw new AppDbError(
        'migration',
        'Das Datenbank-Update ist fehlgeschlagen. Deine Daten sind unverändert; eine Sicherheitskopie liegt unter Mehr › Daten & Backup.',
        cause,
      );
    }
    throw new AppDbError('open', 'Die Datenbank konnte nicht geöffnet werden.', cause);
  }
}

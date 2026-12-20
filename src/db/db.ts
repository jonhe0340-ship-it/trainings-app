import type { IDBPDatabase, IDBPTransaction } from 'idb';
import { createSeed } from '../domain/defaults';
import type { SettingRecord } from '../domain/types';
import { notifyChange } from './changes';
import { reportError } from './errors';
import { MIGRATIONS } from './migrations';
import { openAppDatabase } from './open';
import type { OpenOptions } from './open';
import { DB_NAME, SNAPSHOT_DB_NAME } from './schema';
import type { AppDB, StoreName } from './schema';

/*
 * Zentrale Stelle für alle Datenbankzugriffe.
 * - Eine gemeinsame Verbindung; bricht Safari sie ab, wird beim nächsten Zugriff neu geöffnet.
 * - Schreibvorgänge warten, bis die Daten wirklich auf dem Gerät liegen (durability: strict),
 *   und werden bei Verbindungsverlust genau einmal wiederholt (alle Schreibvorgänge sind idempotent).
 * - Jeder Fehler wird sichtbar gemeldet und an den Aufrufer weitergegeben.
 */

export type ReadTx = IDBPTransaction<AppDB, StoreName[], 'readonly'>;
export type WriteTx = IDBPTransaction<AppDB, StoreName[], 'readwrite'>;

async function seed(tx: Parameters<NonNullable<OpenOptions['seed']>>[0]): Promise<void> {
  const data = createSeed(new Date());
  for (const u of data.unitTypes) await tx.objectStore('unitTypes').put(u);
  for (const p of data.planVersions) await tx.objectStore('planVersions').put(p);
  for (const [key, value] of Object.entries(data.settings)) {
    await tx.objectStore('settings').put({ key, value } as SettingRecord);
  }
}

let options: OpenOptions = {
  name: DB_NAME,
  snapshotDbName: SNAPSHOT_DB_NAME,
  steps: MIGRATIONS,
  seed,
};

let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

/** Nur für Tests: andere Datenbanknamen oder Migrationsschritte verwenden. */
export async function configureDb(overrides: Partial<OpenOptions>): Promise<void> {
  await closeDb();
  options = { ...options, ...overrides };
}

export function getSnapshotDbName(): string {
  return options.snapshotDbName;
}

export async function closeDb(): Promise<void> {
  const p = dbPromise;
  dbPromise = null;
  if (!p) return;
  try {
    (await p).close();
  } catch {
    // war nie offen
  }
}

export function getDb(): Promise<IDBPDatabase<AppDB>> {
  if (!dbPromise) {
    const p: Promise<IDBPDatabase<AppDB>> = openAppDatabase({
      ...options,
      onTerminated: () => {
        if (dbPromise === p) dbPromise = null;
      },
    }).then((db) => {
      db.addEventListener('versionchange', () => {
        // Eine neuere App-Version (anderer Tab) will updaten: Verbindung freigeben.
        db.close();
        if (dbPromise === p) dbPromise = null;
      });
      return db;
    });
    p.catch(() => {
      if (dbPromise === p) dbPromise = null;
    });
    dbPromise = p;
  }
  return dbPromise;
}

function isConnectionLost(err: unknown): boolean {
  const name = (err as { name?: string })?.name ?? '';
  const message = String((err as { message?: string })?.message ?? '');
  return (
    name === 'InvalidStateError' ||
    name === 'UnknownError' ||
    /connection.*lost|database server lost|connection is closing/i.test(message)
  );
}

async function runTx<T, M extends 'readonly' | 'readwrite'>(
  stores: StoreName[],
  mode: M,
  fn: (tx: IDBPTransaction<AppDB, StoreName[], M>) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const db = await getDb();
    let tx: IDBPTransaction<AppDB, StoreName[], M> | undefined;
    try {
      tx = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
      const result = await fn(tx);
      await tx.done;
      return result;
    } catch (err) {
      if (tx) {
        tx.done.catch(() => undefined);
        try {
          tx.abort();
        } catch {
          // bereits abgebrochen oder abgeschlossen
        }
      }
      if (attempt === 0 && isConnectionLost(err)) {
        if (dbPromise) {
          dbPromise = null;
          try {
            db.close();
          } catch {
            // ignorieren: Verbindung ist ohnehin weg
          }
        }
        continue;
      }
      throw err;
    }
  }
}

/** Lesen. Fehler werden gemeldet und weitergegeben. */
export async function read<T>(stores: StoreName[], fn: (tx: ReadTx) => Promise<T>): Promise<T> {
  try {
    return await runTx(stores, 'readonly', fn);
  } catch (err) {
    reportError('Daten konnten nicht geladen werden.', err);
    throw err;
  }
}

/**
 * Schreiben in einer Transaktion. Entweder wird alles gespeichert oder nichts.
 * `label` beschreibt für die Fehlermeldung, was gespeichert werden sollte.
 */
export async function write<T>(label: string, stores: StoreName[], fn: (tx: WriteTx) => Promise<T>): Promise<T> {
  let result: T;
  try {
    result = await runTx(stores, 'readwrite', fn);
  } catch (err) {
    reportError(`Speichern fehlgeschlagen: ${label}`, err);
    throw err;
  }
  notifyChange();
  return result;
}

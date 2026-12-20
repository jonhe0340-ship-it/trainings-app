import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { BackupFile } from './backup';
import { newId } from './ids';

/*
 * Automatische Sicherheitskopien liegen in einer eigenen IndexedDB-Datenbank.
 * Geht bei einer Migration oder einem Import etwas schief, ist die Kopie davon nicht betroffen.
 */

export interface Snapshot {
  id: string;
  createdAt: number;
  reason: string;
  backup: BackupFile;
}

interface SnapshotDB extends DBSchema {
  snapshots: { key: string; value: Snapshot; indexes: { createdAt: number } };
}

/** So viele Kopien bleiben erhalten; ältere werden gelöscht. */
export const SNAPSHOTS_KEPT = 5;

function openSnapshotDb(name: string): Promise<IDBPDatabase<SnapshotDB>> {
  return openDB<SnapshotDB>(name, 1, {
    upgrade(db) {
      db.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
    },
  });
}

export async function saveSnapshot(
  dbName: string,
  backup: BackupFile,
  reason: string,
  keep: number = SNAPSHOTS_KEPT,
): Promise<Snapshot> {
  const db = await openSnapshotDb(dbName);
  try {
    const snapshot: Snapshot = { id: newId(), createdAt: Date.now(), reason, backup };
    const tx = db.transaction('snapshots', 'readwrite', { durability: 'strict' });
    await tx.store.put(snapshot);
    const keys = await tx.store.index('createdAt').getAllKeys();
    // getAllKeys liefert aufsteigend nach createdAt: die ältesten zuerst löschen.
    for (const key of keys.slice(0, Math.max(0, keys.length - keep))) await tx.store.delete(key);
    await tx.done;
    return snapshot;
  } finally {
    db.close();
  }
}

/** Alle Sicherheitskopien, neueste zuerst. */
export async function listSnapshots(dbName: string): Promise<Snapshot[]> {
  const db = await openSnapshotDb(dbName);
  try {
    const all = await db.getAllFromIndex('snapshots', 'createdAt');
    return all.reverse();
  } finally {
    db.close();
  }
}

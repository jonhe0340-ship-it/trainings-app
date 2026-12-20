import { backupFileName, makeBackup, parseBackup } from './backup';
import type { BackupFile, ParsedBackup } from './backup';
import { getSnapshotDbName } from './db';
import { reportError } from './errors';
import { SCHEMA_VERSION } from './migrations';
import { exportDump, replaceAllData, saveSetting } from './repo';
import type { Dump } from './schema';
import { listSnapshots, saveSnapshot } from './snapshots';
import type { Snapshot } from './snapshots';

/** Erstellt die Backup-Datei mit allen Daten. */
export async function createBackupFile(now: Date = new Date()): Promise<{ file: File; backup: BackupFile }> {
  const dump = await exportDump();
  const backup = makeBackup(dump, SCHEMA_VERSION, now);
  const file = new File([JSON.stringify(backup, null, 1)], backupFileName(now), { type: 'application/json' });
  return { file, backup };
}

/** Merkt sich, dass gerade ein Backup gemacht wurde (für die 14-Tage-Erinnerung). */
export function markBackupDone(now: number = Date.now()): Promise<void> {
  return saveSetting('lastBackupAt', now, 'Backup-Datum');
}

export function snapshotToFile(snapshot: Snapshot): File {
  const date = new Date(snapshot.createdAt);
  const name = backupFileName(date).replace('training-backup', 'training-sicherheitskopie');
  return new File([JSON.stringify(snapshot.backup, null, 1)], name, { type: 'application/json' });
}

function withLastBackup(dump: Dump, at: number): Dump {
  const settings = (dump.settings ?? []).filter((r) => (r as { key?: string }).key !== 'lastBackupAt');
  return { ...dump, settings: [...settings, { key: 'lastBackupAt', value: at }] };
}

/**
 * Spielt ein geprüftes Backup ein. Vorher wird der aktuelle Stand als Sicherheitskopie abgelegt;
 * ohne diese Kopie wird nichts überschrieben.
 */
export async function importBackup(parsed: ParsedBackup, reason = 'Vor Import'): Promise<void> {
  try {
    const current = await exportDump();
    await saveSnapshot(getSnapshotDbName(), makeBackup(current, SCHEMA_VERSION), reason);
  } catch (err) {
    reportError('Sicherheitskopie vor dem Import fehlgeschlagen – Import abgebrochen, deine Daten sind unverändert.', err);
    throw err;
  }
  await replaceAllData(withLastBackup(parsed.dump, Date.parse(parsed.exportedAt)));
}

export async function getSnapshots(): Promise<Snapshot[]> {
  try {
    return await listSnapshots(getSnapshotDbName());
  } catch (err) {
    reportError('Sicherheitskopien konnten nicht geladen werden.', err);
    throw err;
  }
}

/** Stellt eine Sicherheitskopie wieder her (mit erneuter Sicherheitskopie des aktuellen Stands). */
export async function restoreSnapshot(snapshot: Snapshot): Promise<void> {
  const result = parseBackup(JSON.stringify(snapshot.backup));
  if (!result.ok) {
    reportError('Sicherheitskopie ist nicht lesbar.', new Error(result.error));
    throw new Error(result.error);
  }
  await importBackup(result.value, 'Vor Wiederherstellung');
}

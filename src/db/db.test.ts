import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseBackup } from './backup';
import { createBackupFile, getSnapshots, importBackup, restoreSnapshot } from './backupActions';
import { closeDb, configureDb, getDb } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS, SCHEMA_VERSION } from './migrations';
import type { MigrationStep } from './migrations';
import { AppDbError, getExistingVersion } from './open';
import { clearEntry, exportDump, loadCore, markDone, markSkipped, replaceAllData, restoreEntry } from './repo';
import { listSnapshots, saveSnapshot } from './snapshots';
import { makeBackup } from './backup';

let n = 0;
let dbName = '';
let snapName = '';

beforeEach(async () => {
  n += 1;
  dbName = `test-${n}`;
  snapName = `test-snap-${n}`;
  for (const e of getErrors()) dismissError(e.id);
  await configureDb({ name: dbName, snapshotDbName: snapName, steps: MIGRATIONS });
});

afterEach(async () => {
  await closeDb();
});

/** Testschritt (eine Version über der aktuellen): markiert alle Einträge als migriert. */
const v2: MigrationStep = {
  version: SCHEMA_VERSION + 1,
  description: 'Test-Migration',
  schema: () => undefined,
  data: (dump) => ({ ...dump, entries: (dump.entries ?? []).map((e) => ({ ...(e as object), migrated: true })) }),
};

describe('Datenbank öffnen', () => {
  it('legt eine neue Datenbank mit Standarddaten an', async () => {
    expect(await getExistingVersion(dbName)).toBe(0);
    const core = await loadCore();
    expect(core.unitTypes.map((u) => u.name)).toEqual([
      'Push',
      'Pull',
      'Beine',
      'Bauch',
      'Intervalle',
      'Short Run',
      'Long Run',
    ]);
    expect(core.planVersions).toHaveLength(1);
    expect(core.planVersions[0].days[5]).toEqual([]); // Samstag Ruhetag
    expect(core.settings.theme).toBe('system');
    expect(core.settings.lastBackupAt).toBeNull();
    expect(core.settings.streakStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(await getExistingVersion(dbName)).toBe(SCHEMA_VERSION);
  });

  it('getExistingVersion legt keine leere Datenbank an', async () => {
    expect(await getExistingVersion('gibt-es-nicht')).toBe(0);
    expect(await getExistingVersion('gibt-es-nicht')).toBe(0);
    const names = (await indexedDB.databases()).map((d) => d.name);
    expect(names).not.toContain('gibt-es-nicht');
  });

  it('migriert vorhandene Daten und legt vorher eine Sicherheitskopie an', async () => {
    await markDone('2026-12-14', 'push');
    await closeDb();

    await configureDb({ steps: [...MIGRATIONS, v2] });
    const core = await loadCore();
    expect((core.entries[0] as unknown as { migrated: boolean }).migrated).toBe(true);
    expect(core.unitTypes).toHaveLength(7); // nichts verloren

    const snaps = await listSnapshots(snapName);
    expect(snaps).toHaveLength(1);
    expect(snaps[0].reason).toBe(`Vor Datenbank-Update v${SCHEMA_VERSION} → v${SCHEMA_VERSION + 1}`);
    expect(snaps[0].backup.schemaVersion).toBe(SCHEMA_VERSION);
    expect(snaps[0].backup.data.entries).toHaveLength(1);
    expect((snaps[0].backup.data.entries![0] as { migrated?: boolean }).migrated).toBeUndefined();
  });

  it('eine fehlschlagende Migration lässt die alten Daten unverändert', async () => {
    await markDone('2026-12-14', 'push');
    await closeDb();

    const broken: MigrationStep = {
      ...v2,
      data: () => {
        throw new Error('kaputt');
      },
    };
    await configureDb({ steps: [...MIGRATIONS, broken] });
    const err = await getDb().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppDbError);
    expect((err as AppDbError).kind).toBe('migration');
    expect(await getExistingVersion(dbName)).toBe(SCHEMA_VERSION);
    expect((await listSnapshots(snapName)).length).toBe(1);

    await configureDb({ steps: MIGRATIONS });
    const core = await loadCore();
    expect(core.entries).toHaveLength(1);
    expect(core.entries[0].unitTypeId).toBe('push');
  });

  it('meldet Daten aus einer neueren App-Version', async () => {
    await configureDb({ steps: [...MIGRATIONS, v2] });
    await getDb();
    await configureDb({ steps: MIGRATIONS });
    const err = await getDb().catch((e: unknown) => e);
    expect((err as AppDbError).kind).toBe('newer');
  });

  it('öffnet nach einem Verbindungsabbruch neu und speichert trotzdem', async () => {
    const db = await getDb();
    db.close(); // simuliert „Connection to Indexed Database server lost“
    await markDone('2026-12-14', 'push');
    const core = await loadCore();
    expect(core.entries).toHaveLength(1);
    expect(getErrors()).toHaveLength(0);
  });
});

describe('Abhaken und Überspringen', () => {
  it('hält pro Tag und Einheit genau einen Eintrag', async () => {
    const first = await markDone('2026-12-14', 'push', 1000);
    const second = await markSkipped('2026-12-14', 'push', 'krank', '  Fieber  ', 2000);
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(1000);
    let core = await loadCore();
    expect(core.entries).toHaveLength(1);
    expect(core.entries[0]).toMatchObject({ status: 'skipped', reason: 'krank', note: 'Fieber', at: 2000 });

    await markDone('2026-12-14', 'push', 3000);
    core = await loadCore();
    expect(core.entries[0].reason).toBeUndefined();
    expect(core.entries[0].note).toBeUndefined();

    await clearEntry('2026-12-14', 'push');
    core = await loadCore();
    expect(core.entries).toHaveLength(0);
  });

  it('Rückgängig stellt den vorherigen Eintrag exakt wieder her', async () => {
    const original = await markDone('2026-12-14', 'push', 1000);
    // Abhaken zurückgenommen → Rückgängig
    await clearEntry('2026-12-14', 'push');
    await restoreEntry('2026-12-14', 'push', original);
    let core = await loadCore();
    expect(core.entries).toEqual([original]);

    // Überspringen → Rückgängig (vorher erledigt)
    await markSkipped('2026-12-14', 'push', 'muede', '', 5000);
    await restoreEntry('2026-12-14', 'push', original);
    core = await loadCore();
    expect(core.entries).toEqual([original]);

    // vorher offen → Rückgängig entfernt den Eintrag
    await markDone('2026-12-15', 'pull', 6000);
    await restoreEntry('2026-12-15', 'pull', undefined);
    core = await loadCore();
    expect(core.entries.map((e) => e.date)).toEqual(['2026-12-14']);
  });

  it('meldet Speicherfehler sichtbar und lässt den alten Stand unverändert', async () => {
    await markDone('2026-12-14', 'push');
    const dump = await exportDump();
    const duplicate = { ...(dump.entries![0] as object), id: 'zweite-id' };
    await expect(replaceAllData({ ...dump, entries: [...dump.entries!, duplicate] })).rejects.toBeTruthy();
    expect(getErrors()).toHaveLength(1);
    expect(getErrors()[0].message).toMatch(/Speichern fehlgeschlagen/);
    const core = await loadCore();
    expect(core.entries).toHaveLength(1);
    expect(core.unitTypes).toHaveLength(7);
  });
});

describe('Backup und Wiederherstellung', () => {
  it('Export → Import ergibt denselben Datenstand, vorher wird gesichert', async () => {
    await markDone('2026-12-14', 'push');
    await markSkipped('2026-12-15', 'pull', 'muede', 'schlecht geschlafen');
    const { file, backup } = await createBackupFile(new Date('2026-12-19T10:00:00Z'));
    expect(file.name).toMatch(/^training-backup-2026-12-19-\d{4}\.json$/);
    const text = await file.text();

    // Neues, leeres Gerät
    await configureDb({ name: `${dbName}-neu`, snapshotDbName: `${snapName}-neu` });
    await markDone('2026-12-01', 'push'); // wird durch den Import ersetzt
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await importBackup(parsed.value);

    const core = await loadCore();
    expect(core.entries.map((e) => e.date).sort()).toEqual(['2026-12-14', '2026-12-15']);
    expect(core.entries.find((e) => e.date === '2026-12-15')?.note).toBe('schlecht geschlafen');
    expect(core.settings.lastBackupAt).toBe(Date.parse(backup.exportedAt));

    const snaps = await getSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].reason).toBe('Vor Import');
    expect(snaps[0].backup.data.entries).toHaveLength(1); // der überschriebene Stand

    // Wiederherstellen der Sicherheitskopie bringt den alten Stand zurück
    await restoreSnapshot(snaps[0]);
    const restored = await loadCore();
    expect(restored.entries.map((e) => e.date)).toEqual(['2026-12-01']);
    expect((await getSnapshots()).map((s) => s.reason)).toEqual(['Vor Wiederherstellung', 'Vor Import']);
  });

  it('behält nur die letzten 5 Sicherheitskopien', async () => {
    const backup = makeBackup({}, 1);
    for (let i = 0; i < 7; i++) {
      await saveSnapshot(snapName, backup, `Kopie ${i}`);
      await new Promise((r) => setTimeout(r, 2));
    }
    const snaps = await listSnapshots(snapName);
    expect(snaps.map((s) => s.reason)).toEqual(['Kopie 6', 'Kopie 5', 'Kopie 4', 'Kopie 3', 'Kopie 2']);
  });

  it('die Sicherheitskopie-Datenbank ist unabhängig von der Hauptdatenbank', async () => {
    await saveSnapshot(snapName, makeBackup({}, 1), 'unabhängig');
    const db = await openDB(snapName);
    expect(Array.from(db.objectStoreNames)).toEqual(['snapshots']);
    db.close();
  });
});

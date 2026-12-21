import { describe, expect, it } from 'vitest';
import { createSeed } from '../domain/defaults';
import { backupFileName, makeBackup, parseBackup, validateDump } from './backup';
import { MIGRATIONS, migrateDump, SCHEMA_VERSION } from './migrations';
import type { MigrationStep } from './migrations';
import type { Dump } from './schema';

function sampleDump(): Dump {
  const seed = createSeed(new Date(2026, 11, 1));
  return {
    settings: Object.entries(seed.settings).map(([key, value]) => ({ key, value })),
    unitTypes: seed.unitTypes,
    planVersions: seed.planVersions,
    dayOverrides: [],
    entries: [
      { id: 'a', date: '2026-12-14', unitTypeId: 'push', status: 'done', at: 1, createdAt: 1, updatedAt: 1 },
      {
        id: 'b',
        date: '2026-12-15',
        unitTypeId: 'pull',
        status: 'skipped',
        reason: 'krank',
        note: 'Erkältung',
        at: 2,
        createdAt: 2,
        updatedAt: 2,
      },
    ],
  };
}

function backupText(dump: Dump, version = 1): string {
  return JSON.stringify(makeBackup(dump, version, new Date('2026-12-19T10:00:00Z')));
}

describe('Backup-Format', () => {
  it('Dateiname enthält Datum und Uhrzeit', () => {
    expect(backupFileName(new Date(2026, 11, 19, 18, 3))).toBe('training-backup-2026-12-19-1803.json');
  });

  it('liest ein gültiges Backup vollständig ein', () => {
    const result = parseBackup(backupText(sampleDump()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.counts.entries).toBe(2);
    expect(result.value.counts.unitTypes).toBe(7);
    expect(result.value.dump.templates).toEqual([]); // fehlende Stores werden leer ergänzt
    expect(result.value.exportedAt).toBe('2026-12-19T10:00:00.000Z');
  });

  it('lehnt fremde und kaputte Dateien mit verständlicher Meldung ab', () => {
    const cases: Array<[string, RegExp]> = [
      ['kein json', /kein gültiges JSON/],
      ['{"app":"andere-app"}', /kein Backup dieser App/],
      ['{"app":"trainings-app","schemaVersion":1,"exportedAt":"2026-12-19T10:00:00Z"}', /fehlen die Daten/],
      ['{"app":"trainings-app","exportedAt":"2026-12-19T10:00:00Z","data":{}}', /Schema-Version/],
      [backupText(sampleDump(), 99), /neueren App-Version/],
    ];
    for (const [text, pattern] of cases) {
      const r = parseBackup(text);
      expect(r.ok, text).toBe(false);
      if (!r.ok) expect(r.error).toMatch(pattern);
    }
  });

  it('erkennt ungültige Datensätze und doppelte Einträge', () => {
    const broken = sampleDump();
    (broken.entries as Array<Record<string, unknown>>)[1].date = '15.12.2026';
    const r1 = parseBackup(backupText(broken));
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toMatch(/Einträge.*Nr\. 2/);

    const dup = sampleDump();
    dup.entries = [...(dup.entries ?? []), { ...(dup.entries![0] as object), id: 'c' }];
    expect(validateDump(dup)).toMatch(/Doppelter Eintrag/);

    // Eintrag ohne Zeitpunkt würde später „Heute“ abstürzen lassen
    const noAt = sampleDump();
    delete (noAt.entries as Array<Record<string, unknown>>)[0].at;
    expect(parseBackup(backupText(noAt)).ok).toBe(false);

    const noPlan = { ...sampleDump(), planVersions: [] };
    expect(validateDump(noPlan)).toMatch(/keinen Wochenplan/);
  });

  it('bringt ein älteres Backup über die Migrationen auf den aktuellen Stand', () => {
    const v2: MigrationStep = {
      version: SCHEMA_VERSION + 1,
      description: 'Test: Notizen in Großbuchstaben',
      schema: () => undefined,
      data: (dump) => ({
        ...dump,
        entries: (dump.entries ?? []).map((e) => {
          const entry = e as { note?: string };
          return entry.note ? { ...entry, note: entry.note.toUpperCase() } : entry;
        }),
      }),
    };
    const steps = [...MIGRATIONS, v2];
    const r = parseBackup(backupText(sampleDump(), SCHEMA_VERSION), steps);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.fromVersion).toBe(SCHEMA_VERSION);
      expect((r.value.dump.entries![1] as { note: string }).note).toBe('ERKÄLTUNG');
    }
    // Ein Backup, das schon die neue Version hat, wird nicht erneut migriert
    const r2 = parseBackup(backupText(sampleDump(), SCHEMA_VERSION + 1), steps);
    expect(r2.ok && (r2.value.dump.entries![1] as { note: string }).note).toBe('Erkältung');
  });

  it('prüft Läufe: gültige werden angenommen, ungültige (z. B. 0 km) abgelehnt', () => {
    const current = MIGRATIONS[MIGRATIONS.length - 1].version;
    const goodRun = {
      id: 'r1',
      date: '2026-12-14',
      unitTypeId: 'lauf',
      kind: 'short',
      distanceKm: 5.2,
      durationSec: 1710,
      createdAt: 1,
      updatedAt: 1,
    };
    const ok = parseBackup(backupText({ ...sampleDump(), runs: [goodRun] }, current));
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.counts.runs).toBe(1);
      expect(ok.value.dump.runs).toEqual([goodRun]);
    }

    const bad = [
      { ...goodRun, distanceKm: 0 },
      { ...goodRun, durationSec: -5 },
      { ...goodRun, date: '14.12.2026' },
      { ...goodRun, unitTypeId: '' },
    ];
    for (const run of bad) {
      const r = parseBackup(backupText({ ...sampleDump(), runs: [goodRun, run] }, current));
      expect(r).toEqual({ ok: false, error: 'Ungültiger Datensatz in „Läufe“ (Nr. 2).' });
    }
  });

  it('prüft Körpergewichte: gültige werden angenommen, ohne kg abgelehnt', () => {
    const current = MIGRATIONS[MIGRATIONS.length - 1].version;
    const good = { id: 'b1', date: '2026-12-14', kg: 72.4, createdAt: 1, updatedAt: 1 };
    const ok = parseBackup(backupText({ ...sampleDump(), bodyWeights: [good] }, current));
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.counts.bodyWeights).toBe(1);
      expect(ok.value.dump.bodyWeights).toEqual([good]);
    }

    const { kg: _kg, ...missingKg } = good;
    for (const bw of [missingKg, { ...good, kg: 0 }, { ...good, kg: '72' }, { ...good, date: 'heute' }]) {
      const r = parseBackup(backupText({ ...sampleDump(), bodyWeights: [bw] }, current));
      expect(r).toEqual({ ok: false, error: 'Ungültiger Datensatz in „Körpergewicht“ (Nr. 1).' });
    }
  });

  it('migrateDump verändert das Original nicht', () => {
    const dump = sampleDump();
    const copy = JSON.stringify(dump);
    migrateDump(dump, 0, [
      { version: 1, description: '', schema: () => undefined, data: (d) => ({ ...d, entries: [] }) },
    ]);
    expect(JSON.stringify(dump)).toBe(copy);
  });
});

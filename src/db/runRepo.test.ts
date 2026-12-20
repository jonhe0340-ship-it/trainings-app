import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Entry } from '../domain/types';
import { closeDb, configureDb, write } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS } from './migrations';
import { loadCore, markDone, markSkipped } from './repo';
import { RunAlreadyExists, addRun, deleteRun, loadRuns, updateRun } from './runRepo';

let n = 0;
beforeEach(async () => {
  n += 1;
  for (const e of getErrors()) dismissError(e.id);
  await configureDb({ name: `run-${n}`, snapshotDbName: `run-snap-${n}`, steps: MIGRATIONS });
});
afterEach(() => closeDb());

const T0 = Date.UTC(2026, 11, 14, 8);
const DAY = '2026-12-14';

const add = (opts: { date?: string; unitTypeId?: string; now?: number; distanceKm?: number; note?: string } = {}) =>
  addRun({
    date: opts.date ?? DAY,
    unitTypeId: opts.unitTypeId ?? 'lauf-short',
    kind: 'short',
    input: { distanceKm: opts.distanceKm ?? 5.2, durationSec: 1710, note: opts.note },
    now: opts.now ?? T0,
  });

const entryFor = async (date = DAY, unitTypeId = 'lauf-short') =>
  (await loadCore()).entries.find((e) => e.date === date && e.unitTypeId === unitTypeId);

describe('Lauf speichern', () => {
  it('speichert den Lauf und hakt die Einheit ab', async () => {
    const run = await add({ note: '  locker  ' });
    expect(run).toMatchObject({ date: DAY, unitTypeId: 'lauf-short', kind: 'short', distanceKm: 5.2, durationSec: 1710, note: 'locker', createdAt: T0, updatedAt: T0 });
    expect(run.intervals).toBeUndefined();
    expect(await loadRuns()).toEqual([run]);
    expect(await entryFor()).toMatchObject({ status: 'done', at: T0, runId: run.id, createdAt: T0 });
  });

  it('leere Notiz wird nicht gespeichert', async () => {
    const run = await add({ note: '   ' });
    expect(run.note).toBeUndefined();
    expect('note' in (await loadRuns())[0]).toBe(false);
  });

  it('vorhandenes Abhaken behält Uhrzeit und Trainings-Verknüpfung', async () => {
    const existing: Entry = {
      id: 'e1',
      date: DAY,
      unitTypeId: 'lauf-short',
      status: 'done',
      at: T0 - 5000,
      createdAt: T0 - 5000,
      updatedAt: T0 - 5000,
      workoutId: 'w1',
    };
    await write('Test', ['entries'], async (tx) => {
      await tx.objectStore('entries').put(existing);
    });
    const run = await add({ now: T0 + 1000 });
    expect(await entryFor()).toEqual({ ...existing, runId: run.id, updatedAt: T0 + 1000 });
  });

  it('einfach abgehakte Einheit behält ihre Uhrzeit', async () => {
    await markDone(DAY, 'lauf-short', T0 - 9000);
    const run = await add();
    expect(await entryFor()).toMatchObject({ status: 'done', at: T0 - 9000, runId: run.id });
  });

  it('übersprungene Einheit wird zu erledigt, Grund und Notiz entfallen', async () => {
    await markSkipped(DAY, 'lauf-short', 'muede', 'schlapp', T0 - 9000);
    const before = await entryFor();
    const run = await add();
    const entry = await entryFor();
    expect(entry).toMatchObject({ id: before?.id, status: 'done', at: T0, runId: run.id, createdAt: T0 - 9000 });
    expect(entry?.reason).toBeUndefined();
    expect(entry?.note).toBeUndefined();
  });

  it('zweiter Lauf für dieselbe Einheit am selben Tag wird abgelehnt', async () => {
    await add();
    await expect(add({ now: T0 + 1000, distanceKm: 10 })).rejects.toBeInstanceOf(RunAlreadyExists);
    expect(getErrors()).toHaveLength(1); // sichtbar gemeldet
    const runs = await loadRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0].distanceKm).toBe(5.2);
  });

  it('andere Einheit am selben Tag oder gleiche Einheit an anderem Tag ist erlaubt', async () => {
    const a = await add();
    const b = await add({ unitTypeId: 'lauf-long', now: T0 + 1000 });
    const c = await add({ date: '2026-12-15', now: T0 + 2000 });
    expect(await loadRuns()).toHaveLength(3);
    expect((await entryFor(DAY, 'lauf-long'))?.runId).toBe(b.id);
    expect((await entryFor(DAY))?.runId).toBe(a.id);
    expect((await entryFor('2026-12-15'))?.runId).toBe(c.id);
  });
});

describe('Lauf ändern und löschen', () => {
  it('ändert Werte, behält Tag und Einheit', async () => {
    const run = await addRun({
      date: DAY,
      unitTypeId: 'lauf-int',
      kind: 'intervall',
      input: { distanceKm: 6, durationSec: 1800, intervals: { count: 8, meters: 400 }, note: 'hart' },
      now: T0,
    });
    expect(run.intervals).toEqual({ count: 8, meters: 400 });

    const changed = await updateRun(run.id, { distanceKm: 7.5, durationSec: 2100, intervals: { count: 6, meters: 800 }, note: 'sehr hart' }, T0 + 5000);
    expect(changed).toEqual({ ...run, distanceKm: 7.5, durationSec: 2100, intervals: { count: 6, meters: 800 }, note: 'sehr hart', updatedAt: T0 + 5000 });
    expect(await loadRuns()).toEqual([changed]);
  });

  it('entfernt Intervalle und Notiz, wenn sie nicht mehr angegeben sind', async () => {
    const run = await addRun({
      date: DAY,
      unitTypeId: 'lauf-int',
      kind: 'intervall',
      input: { distanceKm: 6, durationSec: 1800, intervals: { count: 8, meters: 400 }, note: 'hart' },
      now: T0,
    });
    const changed = await updateRun(run.id, { distanceKm: 6, durationSec: 1750, note: '  ' }, T0 + 5000);
    expect(changed.intervals).toBeUndefined();
    expect(changed.note).toBeUndefined();
    const [stored] = await loadRuns();
    expect('intervals' in stored).toBe(false);
    expect('note' in stored).toBe(false);
    expect(stored).toMatchObject({ date: DAY, unitTypeId: 'lauf-int', kind: 'intervall', createdAt: T0, durationSec: 1750 });
  });

  it('ändern eines nicht vorhandenen Laufs schlägt fehl', async () => {
    await expect(updateRun('gibts-nicht', { distanceKm: 5, durationSec: 1500 })).rejects.toThrow(/gibt es nicht mehr/);
  });

  it('löschen: Lauf und Verknüpfung weg, Einheit bleibt abgehakt', async () => {
    const run = await add();
    await deleteRun(run.id);
    expect(await loadRuns()).toEqual([]);
    const entry = await entryFor();
    expect(entry?.status).toBe('done');
    expect(entry?.at).toBe(T0);
    expect(entry && 'runId' in entry).toBe(false);
    // danach darf wieder ein Lauf eingetragen werden
    await expect(add({ now: T0 + 1000 })).resolves.toMatchObject({ distanceKm: 5.2 });
  });

  it('löschen eines unbekannten Laufs ändert nichts', async () => {
    const run = await add();
    await deleteRun('gibts-nicht');
    expect(await loadRuns()).toEqual([run]);
    expect((await entryFor())?.runId).toBe(run.id);
  });
});

describe('Läufe laden', () => {
  it('neueste zuerst, am selben Tag der zuletzt erstellte zuerst', async () => {
    const a = await add({ date: '2026-12-10', now: T0 });
    const b = await add({ date: '2026-12-14', unitTypeId: 'lauf-short', now: T0 + 1 });
    const c = await add({ date: '2026-12-14', unitTypeId: 'lauf-long', now: T0 + 2 });
    const d = await add({ date: '2026-12-12', now: T0 + 3 });
    expect((await loadRuns()).map((r) => r.id)).toEqual([c.id, b.id, d.id, a.id]);
  });

  it('überspringt fehlerhafte Datensätze', async () => {
    const run = await add();
    await write('Test', ['runs'], async (tx) => {
      await tx.objectStore('runs').put({ ...run, id: 'kaputt', distanceKm: 0 });
    });
    expect(await loadRuns()).toEqual([run]);
  });
});

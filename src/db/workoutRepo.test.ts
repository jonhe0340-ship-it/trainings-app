import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseBackup } from './backup';
import { createBackupFile } from './backupActions';
import { closeDb, configureDb } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS } from './migrations';
import { loadCore, markDone, markSkipped } from './repo';
import type { Template } from '../domain/types';
import {
  TrainingAlreadyRunning,
  deleteWorkout,
  discardWorkout,
  finishWorkout,
  loadWorkouts,
  saveWorkout,
  startWorkout,
} from './workoutRepo';

let n = 0;
beforeEach(async () => {
  n += 1;
  for (const e of getErrors()) dismissError(e.id);
  await configureDb({ name: `wo-${n}`, snapshotDbName: `wo-snap-${n}`, steps: MIGRATIONS });
});
afterEach(() => closeDb());

const T0 = Date.UTC(2026, 11, 14, 8);
const template: Template = {
  id: 'tpl-a',
  name: 'Push A',
  unitTypeId: 'push',
  order: 0,
  createdAt: 0,
  updatedAt: 0,
  exercises: [{ id: 'e1', name: 'Bankdrücken', sets: [{ kg: 40, reps: 8 }, { kg: 40, reps: 8 }] }],
};

const start = (now = T0, date = '2026-12-14') =>
  startWorkout({ date, unitTypeId: 'push', template, title: 'Push A', now });

const entryFor = async (date: string, unitTypeId = 'push') =>
  (await loadCore()).entries.find((e) => e.date === date && e.unitTypeId === unitTypeId);

describe('Trainings', () => {
  it('starten: Übungen aus der Vorlage, läuft und ist gespeichert', async () => {
    const w = await start();
    expect(w.status).toBe('active');
    expect(w.templateId).toBe('tpl-a');
    expect(w.exercises[0].sets).toEqual([
      { kg: 40, reps: 8, warmup: false, done: false },
      { kg: 40, reps: 8, warmup: false, done: false },
    ]);
    expect(await loadWorkouts()).toEqual([w]);
  });

  it('nur ein laufendes Training gleichzeitig', async () => {
    await start();
    await expect(start(T0 + 1000)).rejects.toBeInstanceOf(TrainingAlreadyRunning);
    expect(getErrors()).toHaveLength(1); // sichtbar gemeldet
  });

  it('beenden hakt die Einheit ab und verknüpft sie – in einer Transaktion', async () => {
    const w = await start();
    const changed = { ...w, exercises: [{ ...w.exercises[0], sets: w.exercises[0].sets.map((s) => ({ ...s, kg: 45, done: true })) }] };
    const done = await finishWorkout(changed, T0 + 3_000_000);
    expect(done.status).toBe('done');
    expect(done.endedAt).toBe(T0 + 3_000_000);
    expect(done.exercises[0].sets[0]).toEqual({ kg: 45, reps: 8, warmup: false, done: true });
    const entry = await entryFor('2026-12-14');
    expect(entry).toMatchObject({ status: 'done', workoutId: w.id, at: T0 + 3_000_000 });
  });

  it('ein vorhandenes Abhaken behält seine Uhrzeit; Überspringen wird zu erledigt', async () => {
    await markDone('2026-12-14', 'push', T0 - 5000);
    const w = await start();
    await finishWorkout(w, T0 + 1000);
    expect(await entryFor('2026-12-14')).toMatchObject({ status: 'done', at: T0 - 5000, workoutId: w.id });

    await markSkipped('2026-12-21', 'push', 'muede', 'schlapp');
    const w2 = await start(T0 + 7 * 86_400_000, '2026-12-21');
    await finishWorkout(w2, T0 + 7 * 86_400_000 + 1000);
    const e2 = await entryFor('2026-12-21');
    expect(e2).toMatchObject({ status: 'done', workoutId: w2.id });
    expect(e2?.reason).toBeUndefined();
    expect(e2?.note).toBeUndefined();
  });

  it('nächstes Training ist mit den Werten vom letzten Mal vorbefüllt', async () => {
    const w = await start();
    const sets = [
      { kg: 20, reps: 10, warmup: true, done: true },
      { kg: 45, reps: 8, warmup: false, done: true },
      { kg: 45, reps: 6, warmup: false, done: true },
    ];
    await finishWorkout({ ...w, exercises: [{ ...w.exercises[0], sets }] }, T0 + 1000);
    const next = await start(T0 + 7 * 86_400_000, '2026-12-21');
    expect(next.exercises[0].sets).toEqual(sets.map((s) => ({ ...s, done: false })));
  });

  it('verspätetes Speichern überschreibt kein beendetes Training', async () => {
    const w = await start();
    await finishWorkout(w, T0 + 1000);
    await saveWorkout({ ...w, title: 'alt' }, T0 + 2000);
    const [stored] = await loadWorkouts();
    expect(stored.status).toBe('done');
    expect(stored.title).toBe('Push A');
  });

  it('Änderungen im Verlauf werden gespeichert', async () => {
    const w = await start();
    const done = await finishWorkout(w, T0 + 1000);
    await saveWorkout({ ...done, note: 'gut', energy: 4, sleepHours: 7.5 }, T0 + 5000);
    const [stored] = await loadWorkouts();
    expect(stored).toMatchObject({ note: 'gut', energy: 4, sleepHours: 7.5, updatedAt: T0 + 5000, createdAt: T0 });
  });

  it('verwerfen löscht nur ein laufendes Training', async () => {
    const w = await start();
    await discardWorkout(w.id);
    expect(await loadWorkouts()).toEqual([]);
    expect(await entryFor('2026-12-14')).toBeUndefined();

    const w2 = await start();
    await finishWorkout(w2, T0 + 1000);
    await discardWorkout(w2.id);
    expect(await loadWorkouts()).toHaveLength(1);
  });

  it('löschen: Training weg, Einheit bleibt abgehakt ohne Verknüpfung', async () => {
    const w = await start();
    await finishWorkout(w, T0 + 1000);
    await deleteWorkout(w.id);
    expect(await loadWorkouts()).toEqual([]);
    const entry = await entryFor('2026-12-14');
    expect(entry?.status).toBe('done');
    expect(entry?.workoutId).toBeUndefined();
  });

  it('Backup enthält Trainings und lässt sich wieder einlesen', async () => {
    const w = await start();
    await finishWorkout(w, T0 + 1000);
    const { backup: file } = await createBackupFile();
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.counts.workouts).toBe(1);
    const broken = { ...file, data: { ...file.data, workouts: [{ id: 'x', date: 'kaputt' }] } };
    expect(parseBackup(JSON.stringify(broken))).toEqual({ ok: false, error: 'Ungültiger Datensatz in „Trainings“ (Nr. 1).' });
  });
});

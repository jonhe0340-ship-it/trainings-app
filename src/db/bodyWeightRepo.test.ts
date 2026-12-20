import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deleteBodyWeight, loadBodyWeights, restoreBodyWeight, saveBodyWeight } from './bodyWeightRepo';
import { closeDb, configureDb, write } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS } from './migrations';

let n = 0;
beforeEach(async () => {
  n += 1;
  for (const e of getErrors()) dismissError(e.id);
  await configureDb({ name: `bw-${n}`, snapshotDbName: `bw-snap-${n}`, steps: MIGRATIONS });
});
afterEach(() => closeDb());

const T0 = Date.UTC(2026, 11, 14, 8);
const DAY = '2026-12-14';

describe('Körpergewicht speichern', () => {
  it('neuer Wert ohne vorherigen', async () => {
    const result = await saveBodyWeight(DAY, 72.4, T0);
    expect(result.previous).toBeUndefined();
    expect('previous' in result).toBe(false);
    expect(result.saved).toMatchObject({ date: DAY, kg: 72.4, createdAt: T0, updatedAt: T0 });
    expect(await loadBodyWeights()).toEqual([result.saved]);
  });

  it('am selben Tag wird überschrieben und der vorherige Wert zurückgegeben', async () => {
    const first = (await saveBodyWeight(DAY, 72.4, T0)).saved;
    const second = await saveBodyWeight(DAY, 71.8, T0 + 1000);
    expect(second.previous).toEqual(first);
    expect(second.saved).toEqual({ ...first, kg: 71.8, updatedAt: T0 + 1000 });
    expect(await loadBodyWeights()).toEqual([second.saved]);
  });

  it('mehrere Werte am selben Tag (z. B. aus Import) werden zu einem', async () => {
    await write('Test', ['bodyWeights'], async (tx) => {
      const store = tx.objectStore('bodyWeights');
      await store.put({ id: 'a', date: DAY, kg: 70, createdAt: 1, updatedAt: 1 });
      await store.put({ id: 'b', date: DAY, kg: 71, createdAt: 2, updatedAt: 2 });
    });
    await saveBodyWeight(DAY, 72, T0);
    const all = await loadBodyWeights();
    expect(all).toHaveLength(1);
    expect(all[0].kg).toBe(72);
  });

  it('löschen', async () => {
    const { saved } = await saveBodyWeight(DAY, 72.4, T0);
    const other = (await saveBodyWeight('2026-12-15', 72, T0)).saved;
    await deleteBodyWeight(saved.id);
    expect(await loadBodyWeights()).toEqual([other]);
    await deleteBodyWeight('gibts-nicht'); // kein Fehler
    expect(await loadBodyWeights()).toEqual([other]);
  });
});

describe('Rückgängig', () => {
  it('stellt einen gelöschten Wert wieder her', async () => {
    const { saved } = await saveBodyWeight(DAY, 72.4, T0);
    await deleteBodyWeight(saved.id);
    await restoreBodyWeight(saved);
    expect(await loadBodyWeights()).toEqual([saved]);
  });

  it('nach Überschreiben: alter Wert wieder da, nur einer pro Tag', async () => {
    await saveBodyWeight(DAY, 72.4, T0);
    const { previous } = await saveBodyWeight(DAY, 75, T0 + 1000);
    expect(previous).toBeDefined();
    await restoreBodyWeight(previous!);
    expect(await loadBodyWeights()).toEqual([previous]);
  });

  it('ersetzt einen inzwischen neu angelegten Wert mit anderer ID', async () => {
    const { saved } = await saveBodyWeight(DAY, 72.4, T0);
    await deleteBodyWeight(saved.id);
    const fresh = (await saveBodyWeight(DAY, 80, T0 + 1000)).saved;
    expect(fresh.id).not.toBe(saved.id);
    await restoreBodyWeight(saved);
    expect(await loadBodyWeights()).toEqual([saved]);
  });
});

describe('Laden', () => {
  it('älteste zuerst, fehlerhafte Datensätze werden übersprungen', async () => {
    const c = (await saveBodyWeight('2026-12-20', 71, T0)).saved;
    const a = (await saveBodyWeight('2026-12-01', 73, T0)).saved;
    const b = (await saveBodyWeight('2026-12-10', 72, T0)).saved;
    await write('Test', ['bodyWeights'], async (tx) => {
      await tx.objectStore('bodyWeights').put({ id: 'kaputt', date: '2026-12-05', kg: 5, createdAt: 1, updatedAt: 1 });
    });
    expect(await loadBodyWeights()).toEqual([a, b, c]);
  });
});

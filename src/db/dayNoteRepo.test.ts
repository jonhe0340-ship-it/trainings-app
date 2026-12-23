import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadDayNotes, saveDayNote, setSickDay } from './dayNoteRepo';
import { loadCore, markDone } from './repo';
import { closeDb, configureDb, write } from './db';
import { dismissError, getErrors } from './errors';
import { MIGRATIONS } from './migrations';

let n = 0;
beforeEach(async () => {
  n += 1;
  for (const e of getErrors()) dismissError(e.id);
  await configureDb({ name: `dn-${n}`, snapshotDbName: `dn-snap-${n}`, steps: MIGRATIONS });
});
afterEach(() => closeDb());

const T0 = Date.UTC(2026, 11, 14, 8);
const DAY = '2026-12-14';

describe('Tagesnotiz speichern', () => {
  it('neue Notiz', async () => {
    const saved = await saveDayNote(DAY, { sleepHours: 7.5, mood: 4, energy: 3, note: 'Gut geschlafen' }, T0);
    expect(saved).toEqual({ date: DAY, sleepHours: 7.5, mood: 4, energy: 3, note: 'Gut geschlafen', updatedAt: T0 });
    expect(await loadDayNotes()).toEqual([saved]);
  });

  it('Teil-Update lässt andere Felder stehen', async () => {
    await saveDayNote(DAY, { sleepHours: 7 }, T0);
    await saveDayNote(DAY, { mood: 5 }, T0 + 1);
    const saved = await saveDayNote(DAY, { energy: 2 }, T0 + 2);
    expect(saved).toEqual({ date: DAY, sleepHours: 7, mood: 5, energy: 2, updatedAt: T0 + 2 });
    expect(await loadDayNotes()).toEqual([saved]);
  });

  it('undefined löscht ein Feld', async () => {
    await saveDayNote(DAY, { sleepHours: 7, mood: 3 }, T0);
    const saved = await saveDayNote(DAY, { mood: undefined }, T0 + 1);
    expect(saved).toEqual({ date: DAY, sleepHours: 7, updatedAt: T0 + 1 });
    expect('mood' in saved!).toBe(false);
  });

  it('ohne Inhalt wird die Notiz entfernt', async () => {
    await saveDayNote(DAY, { mood: 3, note: 'x' }, T0);
    expect(await saveDayNote(DAY, { mood: undefined, note: undefined }, T0 + 1)).toBeNull();
    expect(await loadDayNotes()).toEqual([]);
    // Leerer Text zählt nicht als Inhalt.
    expect(await saveDayNote(DAY, { note: '   ' }, T0 + 2)).toBeNull();
    expect(await loadDayNotes()).toEqual([]);
  });

  it('ungültige Werte werden nicht gespeichert', async () => {
    const saved = await saveDayNote(DAY, { sleepHours: 30, mood: 7, energy: 4 }, T0);
    expect(saved).toEqual({ date: DAY, energy: 4, updatedAt: T0 });
  });
});

describe('Laden', () => {
  it('älteste zuerst, fehlerhafte Datensätze werden übersprungen', async () => {
    const c = await saveDayNote('2026-12-20', { mood: 2 }, T0);
    const a = await saveDayNote('2026-12-01', { energy: 5 }, T0);
    const b = await saveDayNote('2026-12-10', { sleepHours: 6 }, T0);
    await write('Test', ['dayNotes'], async (tx) => {
      await tx.objectStore('dayNotes').put({ date: 'kein-datum', mood: 3, updatedAt: 1 });
    });
    expect(await loadDayNotes()).toEqual([a, b, c]);
  });
});

describe('Ganzer Tag krank/verletzt', () => {
  it('markiert den Tag, überspringt offene Einheiten und nimmt alles wieder zurück', async () => {
    await saveDayNote(DAY, { sleepHours: 6 }, T0);
    await markDone(DAY, 'push', T0);
    await setSickDay(DAY, 'krank', ['push', 'bauch'], T0 + 1);
    expect((await loadDayNotes())[0]).toMatchObject({ sick: 'krank', sleepHours: 6 });
    let entries = (await loadCore()).entries.filter((e) => e.date === DAY);
    expect(entries.find((e) => e.unitTypeId === 'push')?.status).toBe('done'); // bleibt
    expect(entries.find((e) => e.unitTypeId === 'bauch')).toMatchObject({ status: 'skipped', reason: 'krank', sickDay: true });

    // Wechsel auf verletzt
    await setSickDay(DAY, 'verletzt', ['bauch'], T0 + 2);
    entries = (await loadCore()).entries.filter((e) => e.date === DAY);
    expect(entries.find((e) => e.unitTypeId === 'bauch')?.reason).toBe('verletzt');

    await setSickDay(DAY, null, [], T0 + 3);
    entries = (await loadCore()).entries.filter((e) => e.date === DAY);
    expect(entries.map((e) => e.unitTypeId)).toEqual(['push']);
    expect((await loadDayNotes())[0].sick).toBeUndefined();
  });

  it('ohne Plan: nur der Tag; leere Notiz verschwindet beim Zurücknehmen', async () => {
    await setSickDay(DAY, 'verletzt', [], T0);
    expect(await loadDayNotes()).toEqual([{ date: DAY, sick: 'verletzt', updatedAt: T0 }]);
    await setSickDay(DAY, null, [], T0 + 1);
    expect(await loadDayNotes()).toEqual([]);
  });
});

describe('Sauna', () => {
  it('wird gespeichert, bleibt bei anderen Änderungen und lässt sich zurücknehmen', async () => {
    expect(await saveDayNote(DAY, { sauna: true }, T0)).toEqual({ date: DAY, sauna: true, updatedAt: T0 });
    await saveDayNote(DAY, { mood: 4 }, T0 + 1);
    expect((await loadDayNotes())[0]).toMatchObject({ sauna: true, mood: 4 });
    expect(await saveDayNote(DAY, { sauna: undefined }, T0 + 2)).toEqual({ date: DAY, mood: 4, updatedAt: T0 + 2 });
  });
});

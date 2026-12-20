import { describe, expect, it } from 'vitest';
import { doneCount, isEmptyReview, periodReview, weekReview } from './review';
import type { WeekReviewInput } from './review';
import type { DateKey, Entry, Run, SkipReason, Workout, WorkoutSet } from './types';

// Woche Mo 14.12. – So 20.12.2026
const MONDAY = '2026-12-14';
const PAST_TODAY = '2027-01-10';

let seq = 0;
function done(date: DateKey, unitTypeId: string): Entry {
  seq += 1;
  return { id: `e${seq}`, date, unitTypeId, status: 'done', at: 0, createdAt: 0, updatedAt: 0 };
}
function skip(date: DateKey, unitTypeId: string, reason?: SkipReason): Entry {
  seq += 1;
  const e: Entry = { id: `e${seq}`, date, unitTypeId, status: 'skipped', at: 0, createdAt: 0, updatedAt: 0 };
  if (reason) e.reason = reason;
  return e;
}
const set = (kg: number | null, reps: number | null, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  kg,
  reps,
  warmup: false,
  done: true,
  ...extra,
});
function workout(id: string, date: DateKey, startedAt: number, exercises: Array<[string, WorkoutSet[]]>, status: Workout['status'] = 'done'): Workout {
  return {
    id,
    date,
    unitTypeId: 'push',
    templateId: null,
    title: 'Push',
    status,
    startedAt,
    endedAt: status === 'done' ? startedAt + 45 * 60_000 : null,
    exercises: exercises.map(([name, sets], i) => ({ id: `${id}-${i}`, name, sets })),
    rest: null,
    createdAt: startedAt,
    updatedAt: startedAt,
  };
}
function run(id: string, date: DateKey, km: number, sec: number): Run {
  return { id, date, unitTypeId: 'lauf', kind: 'short', distanceKm: km, durationSec: sec, createdAt: 0, updatedAt: 0 };
}

// Plan: jeden Tag eine Einheit „push“, mittwochs zusätzlich „lauf“.
const plan = (date: DateKey): string[] => (date === '2026-12-16' ? ['push', 'lauf'] : ['push']);

function review(over: Partial<WeekReviewInput>) {
  return weekReview({ monday: MONDAY, today: PAST_TODAY, plannedFor: plan, entries: [], workouts: [], runs: [], ...over });
}

describe('weekReview', () => {
  it('leere Woche: nichts geplant, nichts trainiert', () => {
    const r = review({ plannedFor: () => [] });
    expect(r.planned).toBe(0);
    expect(r.percent).toBeNull();
    expect(r.reasons).toEqual([]);
    expect(r.heaviest).toBeNull();
    expect(isEmptyReview(r)).toBe(true);
  });

  it('vergangene Woche: Quote über alle geplanten Einheiten, fehlende Einträge = verpasst', () => {
    const r = review({ entries: [done('2026-12-14', 'push'), done('2026-12-16', 'lauf'), skip('2026-12-15', 'push', 'muede')] });
    expect(r.planned).toBe(8);
    expect(r.done).toBe(2);
    expect(r.skipped).toBe(1);
    expect(r.missed).toBe(5);
    expect(r.open).toBe(0);
    expect(r.due).toBe(8);
    expect(r.percent).toBe(25);
    expect(isEmptyReview(r)).toBe(false);
  });

  it('laufende Woche: heute offen und Zukunft zählen nicht als verpasst und nicht in die Quote', () => {
    const r = review({
      today: '2026-12-17', // Donnerstag
      entries: [done('2026-12-14', 'push'), done('2026-12-15', 'push'), done('2026-12-16', 'push')],
    });
    // Mo–Mi fällig: 4 Einheiten, 3 erledigt, Lauf am Mi verpasst; Do offen, Fr–So zukünftig.
    expect(r.due).toBe(4);
    expect(r.done).toBe(3);
    expect(r.missed).toBe(1);
    expect(r.open).toBe(4);
    expect(r.percent).toBe(75);
  });

  it('laufende Woche: heute erledigt zählt sofort mit', () => {
    const r = review({ today: '2026-12-14', entries: [done('2026-12-14', 'push')] });
    expect(r.due).toBe(1);
    expect(r.percent).toBe(100);
    expect(r.open).toBe(7);
  });

  it('zukünftige Woche: noch nichts fällig', () => {
    const r = review({ today: '2026-12-01' });
    expect(r.planned).toBe(8);
    expect(r.due).toBe(0);
    expect(r.percent).toBeNull();
  });

  it('„An anderem Tag gemacht“ wird komplett ausgeschlossen', () => {
    const r = review({
      plannedFor: (d) => (d === '2026-12-14' || d === '2026-12-15' ? ['push'] : []),
      entries: [skip('2026-12-14', 'push', 'andererTag'), done('2026-12-15', 'push')],
    });
    expect(r.planned).toBe(1);
    expect(r.skipped).toBe(0);
    expect(r.percent).toBe(100);
    expect(r.reasons).toEqual([]);
  });

  it('Krank/Verletzt zählt als übersprungen und erscheint bei den Gründen', () => {
    const r = review({
      entries: [
        skip('2026-12-14', 'push', 'krank'),
        skip('2026-12-15', 'push', 'krank'),
        skip('2026-12-16', 'push', 'verletzt'),
        skip('2026-12-17', 'push', 'keineZeit'),
        skip('2026-12-18', 'push', 'keineZeit'),
        skip('2026-12-19', 'push', 'keineZeit'),
        skip('2026-12-20', 'push'),
      ],
    });
    expect(r.skipped).toBe(7);
    expect(r.excused).toBe(3);
    expect(r.missed).toBe(1); // Lauf am Mittwoch ohne Eintrag
    expect(r.reasons).toEqual([
      { reason: 'keineZeit', label: 'Keine Zeit', count: 3 },
      { reason: 'krank', label: 'Krank', count: 2 },
      { reason: 'verletzt', label: 'Verletzt', count: 1 },
      { reason: null, label: 'Ohne Grund', count: 1 },
    ]);
  });

  it('Einträge für nicht geplante Einheiten zählen nicht', () => {
    const r = review({ plannedFor: () => [], entries: [skip('2026-12-14', 'push', 'muede'), done('2026-12-15', 'push')] });
    expect(r.planned).toBe(0);
    expect(r.reasons).toEqual([]);
  });

  it('Volumen, Trainingszeit und Läufe: nur fertige Trainings innerhalb der Woche', () => {
    const r = review({
      workouts: [
        workout('a', '2026-12-14', 1000, [['Bankdrücken', [set(60, 10), set(20, 10, { warmup: true }), set(70, 5, { done: false })]]]),
        workout('b', '2026-12-20', 2000, [['Kniebeuge', [set(100, 5)]]]),
        workout('vorher', '2026-12-13', 0, [['Kniebeuge', [set(200, 5)]]]),
        workout('nachher', '2026-12-21', 0, [['Kniebeuge', [set(200, 5)]]]),
        workout('aktiv', '2026-12-16', 3000, [['Kreuzheben', [set(300, 1)]]], 'active'),
      ],
      runs: [run('r1', '2026-12-16', 5.2, 1800), run('r2', '2026-12-20', 10.25, 3600), run('r3', '2026-12-21', 8, 2400)],
    });
    expect(r.workouts).toBe(2);
    expect(r.volume).toBe(1100);
    expect(r.workoutMs).toBe(90 * 60_000);
    expect(r.runs).toBe(2);
    expect(r.runKm).toBe(15.45);
    expect(r.runMs).toBe(5400 * 1000);
    expect(r.heaviest).toEqual({ exercise: 'Kniebeuge', kg: 100, reps: 5, date: '2026-12-20', workoutId: 'b' });
  });

  it('schwerster Satz: Gleichstand → mehr Wdh, dann der frühere; Körpergewicht zählt nicht', () => {
    const r = review({
      workouts: [
        workout('spaet', '2026-12-18', 0, [['Rudern', [set(80, 8)]]]),
        workout('frueh', '2026-12-15', 0, [
          ['Bankdrücken', [set(80, 6), set(80, 8)]],
          ['Klimmzüge', [set(null, 12), set(0, 15)]],
        ]),
      ],
    });
    expect(r.heaviest).toEqual({ exercise: 'Bankdrücken', kg: 80, reps: 8, date: '2026-12-15', workoutId: 'frueh' });
  });

  it('schwerster Satz fehlt bei reinen Körpergewichts-Trainings', () => {
    const r = review({ workouts: [workout('bw', '2026-12-15', 0, [['Liegestütze', [set(null, 20)]]])] });
    expect(r.workouts).toBe(1);
    expect(r.heaviest).toBeNull();
  });
});

describe('Monatsrückblick', () => {
  const plannedFor = (date: DateKey) => (date.endsWith('-01') || date.endsWith('-15') || date.endsWith('-31') ? ['push'] : []);
  const entries = [done('2026-12-01', 'push'), skip('2026-12-15', 'push', 'muede'), done('2026-11-30', 'push'), done('2026-12-10', 'yoga')];
  const workouts = [
    workout('m1', '2026-12-01', 1, [['Bankdrücken', [set(60, 8)]]]),
    workout('m2', '2026-12-28', 2, [['Bankdrücken', [set(70, 5)]]]),
    workout('m3', '2027-01-01', 3, [['Bankdrücken', [set(90, 5)]]]),
  ];
  const runs: Run[] = [{ id: 'r1', date: '2026-12-20', unitTypeId: 'longrun', kind: 'long', distanceKm: 10, durationSec: 3300, createdAt: 0, updatedAt: 0 }];

  it('zählt den ganzen Monat, nichts außerhalb', () => {
    const r = periodReview({ from: '2026-12-01', to: '2026-12-31', today: '2026-12-20', plannedFor, entries, workouts, runs });
    expect(r).toMatchObject({ planned: 3, done: 1, skipped: 1, open: 1, due: 2, percent: 50, workouts: 2, runs: 1, runKm: 10 });
    expect(r.heaviest).toMatchObject({ kg: 70, date: '2026-12-28' });
    expect(r.reasons[0]).toMatchObject({ reason: 'muede', count: 1 });
    expect(doneCount(entries, '2026-12-01', '2026-12-31')).toBe(2);
  });

  it('Wochenrückblick bleibt gleich', () => {
    const w = weekReview({ monday: '2026-12-14', today: '2026-12-20', plannedFor, entries, workouts, runs });
    expect(w).toMatchObject({ planned: 1, skipped: 1, runs: 1, workouts: 0 });
  });
});

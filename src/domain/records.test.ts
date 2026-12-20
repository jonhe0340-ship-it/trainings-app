import { describe, expect, it } from 'vitest';
import { beatsRecord, brokenRunRecords, exerciseRecords, runRecords } from './records';
import type { Run, Workout, WorkoutSet } from './types';

const set = (kg: number | null, reps: number, done = true, warmup = false): WorkoutSet => ({ kg, reps, done, warmup });
let seq = 0;
function workout(date: string, exercises: Array<[string, WorkoutSet[]]>, status: Workout['status'] = 'done'): Workout {
  seq += 1;
  const t = new Date(`${date}T18:00:00`).getTime();
  return {
    id: `w${seq}`,
    date,
    unitTypeId: 'push',
    templateId: null,
    title: 'Push',
    status,
    startedAt: t,
    endedAt: t + 1,
    exercises: exercises.map(([name, sets], i) => ({ id: `e${seq}-${i}`, name, sets })),
    rest: null,
    createdAt: t,
    updatedAt: t,
  };
}
function run(date: string, km: number, sec: number): Run {
  seq += 1;
  return { id: `r${seq}`, date, unitTypeId: 'longrun', kind: 'long', distanceKm: km, durationSec: sec, createdAt: seq, updatedAt: seq };
}

describe('Rekorde je Übung', () => {
  it('Gewicht vor Wiederholungen; gleiches Gewicht mit mehr Wdh gewinnt; Datum der Erreichung', () => {
    const list = exerciseRecords([
      workout('2026-12-01', [['Bankdrücken', [set(60, 10)]], ['Klimmzüge', [set(null, 8)]]]),
      workout('2026-12-04', [['Bankdrücken', [set(65, 3), set(62.5, 12)]]]),
      workout('2026-12-08', [['bankdrücken', [set(65, 5)]], ['Klimmzüge', [set(null, 6)]]]),
      workout('2026-12-10', [['Bankdrücken', [set(65, 5), set(100, 1, false), set(80, 1, true, true)]]]),
      workout('2026-12-12', [['Bankdrücken', [set(90, 1)]]], 'active'),
    ]);
    expect(list.map((r) => [r.name, r.best, r.date])).toEqual([
      ['bankdrücken', { kg: 65, reps: 5 }, '2026-12-08'],
      ['Klimmzüge', { kg: 0, reps: 8 }, '2026-12-01'],
    ]);
  });

  it('Rekord im laufenden Training erkennen', () => {
    expect(beatsRecord({ kg: 65, reps: 6 }, { kg: 65, reps: 5 })).toBe(true);
    expect(beatsRecord({ kg: 60, reps: 20 }, { kg: 65, reps: 5 })).toBe(false);
    expect(beatsRecord({ kg: 65, reps: 5 }, { kg: 65, reps: 5 })).toBe(false);
    expect(beatsRecord({ kg: 65, reps: 5 }, undefined)).toBe(false);
  });
});

describe('Lauf-Rekorde', () => {
  const a = run('2026-12-01', 5.2, 26 * 60); // 5:00 /km
  const b = run('2026-12-05', 10, 55 * 60); // 5:30 /km
  const c = run('2026-12-07', 3, 12 * 60); // 4:00 /km, aber unter 5 km

  it('schnellste 5 km nur aus Läufen ab 5 km; längster Lauf', () => {
    const r = runRecords([a, b, c]);
    expect(r.fastest5k?.run.id).toBe(a.id);
    expect(r.fastest5k?.seconds).toBe(25 * 60);
    expect(r.longest?.id).toBe(b.id);
    expect(runRecords([])).toEqual({ fastest5k: null, longest: null });
  });

  it('gebrochene Rekorde beim Eintragen', () => {
    const d = run('2026-12-09', 12, 59 * 60); // länger, 4:55 /km → beides
    expect(brokenRunRecords(d, [a, b, c, d])).toEqual(['fastest5k', 'longest']);
    expect(brokenRunRecords(c, [a, b, c])).toEqual([]);
    expect(brokenRunRecords(a, [a])).toEqual([]); // erster Lauf: nichts gebrochen
  });
});

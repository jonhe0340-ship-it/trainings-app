import { describe, expect, it } from 'vitest';
import {
  averagePerWeek,
  describePersonalRecord,
  exerciseHistories,
  findHistory,
  formatMetric,
  metricSeries,
  metricsFor,
  periodStart,
  recordsOf,
  trainingHints,
  weeklyStats,
} from './analysis';
import { diffDays } from './dates';
import type { Workout, WorkoutExercise, WorkoutSet } from './types';

const set = (kg: number | null, reps: number | null, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  kg,
  reps,
  warmup: false,
  done: true,
  ...extra,
});
const warm = (kg: number | null, reps: number | null): WorkoutSet => set(kg, reps, { warmup: true });
const ex = (name: string, sets: WorkoutSet[]): WorkoutExercise => ({ id: name, name, sets });

const HOUR = 3_600_000;

let counter = 0;
/** Training an einem Tag, Beginn 9:00 UTC, eine Stunde lang. */
function workout(date: string, exercises: WorkoutExercise[], extra: Partial<Workout> = {}): Workout {
  counter += 1;
  const startedAt = Date.parse(`${date}T09:00:00Z`);
  return {
    id: `w${counter}`,
    date,
    unitTypeId: 'push',
    templateId: null,
    title: 'Push A',
    status: 'done',
    startedAt,
    endedAt: startedAt + HOUR,
    exercises,
    rest: null,
    createdAt: startedAt,
    updatedAt: startedAt,
    ...extra,
  };
}

const TODAY = '2026-12-19';

describe('Zeiträume', () => {
  it('4 Wochen = 28 Tage einschließlich heute', () => {
    const start = periodStart('4w', TODAY);
    expect(start).toBe('2026-11-22');
    expect(diffDays(start!, TODAY) + 1).toBe(28);
  });

  it('3 Monate und 1 Jahr', () => {
    expect(periodStart('3m', TODAY)).toBe('2026-09-20');
    expect(periodStart('1j', TODAY)).toBe('2025-12-20');
    expect(periodStart('3m', '2026-01-15')).toBe('2025-10-16'); // über den Jahreswechsel
  });

  it('fehlender Tag wird zum Monatsletzten (31. März − 3 Monate)', () => {
    // 31.12.2025 gibt es; danach +1 Tag
    expect(periodStart('3m', '2026-03-31')).toBe('2026-01-01');
    // 31.05. − 3 Monate → 28.02. (gibt keinen 31.02.) → +1 Tag
    expect(periodStart('3m', '2026-05-31')).toBe('2026-03-01');
    // Schalttag − 1 Jahr → 28.02.2027 → +1 Tag
    expect(periodStart('1j', '2028-02-29')).toBe('2027-03-01');
  });

  it('„Alles“ hat keinen Anfang', () => {
    expect(periodStart('alles', TODAY)).toBeNull();
  });
});

describe('Verlauf je Übung', () => {
  const w1 = workout('2026-12-01', [
    ex('Bankdrücken', [warm(20, 10), set(40, 8), set(40, 10), set(50, 1, { done: false }), set(45, null)]),
    ex('Klimmzüge', [set(null, 6), set(0, 8)]),
    ex('Seitheben', [warm(5, 15), set(8, 12, { done: false })]),
  ]);
  const w2 = workout('2026-12-08', [ex(' BANKDRÜCKEN ', [set(42.5, 6), set(42.5, 8)]), ex('klimmzüge', [set(5, 5)])]);
  const active = workout('2026-12-15', [ex('Bankdrücken', [set(100, 5)]), ex('Dips', [set(null, 10)])], { status: 'active' });

  it('nur abgeschlossene Trainings; Aufwärmsätze und offene Sätze zählen nicht', () => {
    const hs = exerciseHistories([active, w2, w1]);
    expect(hs.map((h) => h.key)).toEqual(['bankdrücken', 'klimmzüge']); // kein Seitheben, keine Dips
    const bank = hs[0];
    expect(bank.sessions).toHaveLength(2);
    expect(bank.sessions[0]).toEqual({
      workoutId: w1.id,
      date: '2026-12-01',
      startedAt: w1.startedAt,
      maxKg: 40,
      repsAtMax: 10,
      best1RM: 53.3,
      volume: 720,
      bestReps: 10,
      sets: [set(40, 8), set(40, 10)],
    });
    expect(bank.sessions[1]).toMatchObject({ workoutId: w2.id, maxKg: 42.5, repsAtMax: 8, best1RM: 53.8, volume: 595, bestReps: 8 });
  });

  it('andere Schreibweise = dieselbe Übung, Name aus dem neuesten Training', () => {
    const [bank, klimm] = exerciseHistories([w2, w1]);
    expect(bank.name).toBe('BANKDRÜCKEN');
    expect(klimm.name).toBe('klimmzüge');
    expect(findHistory([bank, klimm], ' bankdrücken')).toBe(bank);
    expect(findHistory([bank, klimm], 'Dips')).toBeUndefined();
  });

  it('Körpergewichtsübung, bis einmal mit Gewicht trainiert wurde', () => {
    const only1 = exerciseHistories([w1]).find((h) => h.key === 'klimmzüge')!;
    expect(only1.bodyweight).toBe(true);
    expect(only1.sessions[0]).toMatchObject({ maxKg: null, repsAtMax: null, best1RM: null, volume: 0, bestReps: 8 });
    expect(metricsFor(only1)).toEqual(['wdh']);

    const both = exerciseHistories([w1, w2]).find((h) => h.key === 'klimmzüge')!;
    expect(both.bodyweight).toBe(false);
    expect(metricsFor(both)).toEqual(['kg', '1rm', 'volumen', 'wdh']);
    // Auch wenn danach wieder ohne Gewicht trainiert wird
    const w3 = workout('2026-12-12', [ex('Klimmzüge', [set(null, 9)])]);
    expect(exerciseHistories([w1, w2, w3]).find((h) => h.key === 'klimmzüge')!.bodyweight).toBe(false);
  });

  it('alphabetisch sortiert', () => {
    const w = workout('2026-12-01', [ex('Rudern', [set(30, 10)]), ex('Ätzen', [set(1, 10)]), ex('Bizeps', [set(10, 10)])]);
    expect(exerciseHistories([w]).map((h) => h.name)).toEqual(['Ätzen', 'Bizeps', 'Rudern']);
  });
});

describe('Kennzahlen', () => {
  const ws = [
    workout('2026-12-01', [ex('Kniebeuge', [set(60, 5)]), ex('Dips', [set(null, 8)])]),
    workout('2026-12-08', [ex('Kniebeuge', [set(65, 5), set(60, 8)]), ex('Dips', [set(null, 10)])]),
  ];
  const [dips, knie] = exerciseHistories(ws);

  it('Reihe ab Zeitraum-Anfang, älteste zuerst', () => {
    expect(metricSeries(knie, 'kg', null).map((p) => [p.date, p.value])).toEqual([
      ['2026-12-01', 60],
      ['2026-12-08', 65],
    ]);
    expect(metricSeries(knie, 'kg', '2026-12-08').map((p) => p.date)).toEqual(['2026-12-08']);
    expect(metricSeries(knie, 'kg', '2026-12-09')).toEqual([]);
    expect(metricSeries(knie, 'volumen', null).map((p) => p.value)).toEqual([300, 805]);
    expect(metricSeries(knie, 'wdh', null).map((p) => p.value)).toEqual([5, 8]);
    expect(metricSeries(knie, '1rm', null)[1]).toMatchObject({ value: 76, startedAt: ws[1].startedAt });
  });

  it('Körpergewicht: keine Gewichts- und Volumenwerte', () => {
    expect(metricSeries(dips, 'kg', null)).toEqual([]);
    expect(metricSeries(dips, 'volumen', null)).toEqual([]);
    expect(metricSeries(dips, 'wdh', null).map((p) => p.value)).toEqual([8, 10]);
  });

  it('Anzeige', () => {
    expect(formatMetric(12, 'wdh')).toBe('12 Wdh');
    expect(formatMetric(1234.5, 'volumen')).toBe('1.234,5 kg');
    expect(formatMetric(42.5, 'kg')).toBe('42,5 kg');
  });
});

describe('Persönliche Rekorde', () => {
  it('erster Tag des Rekords bei Gleichstand; Detail mit Satz', () => {
    const ws = [
      workout('2026-12-01', [ex('Bankdrücken', [set(60, 5), set(60, 3)])]),
      workout('2026-12-04', [ex('Bankdrücken', [set(60, 5)])]),
      workout('2026-12-08', [ex('Bankdrücken', [set(55, 10)])]),
    ];
    const [h] = exerciseHistories(ws);
    const records = recordsOf(h);
    expect(records).toEqual([
      { exercise: 'Bankdrücken', kind: 'kg', value: 60, date: '2026-12-01', detail: '60 × 5' },
      { exercise: 'Bankdrücken', kind: '1rm', value: 73.3, date: '2026-12-08' },
    ]);
    expect(describePersonalRecord(records[0])).toBe('60 kg × 5');
    expect(describePersonalRecord(records[1])).toBe('73,3 kg (1RM geschätzt)');
  });

  it('Körpergewicht: meiste Wiederholungen', () => {
    const ws = [
      workout('2026-12-01', [ex('Liegestütze', [set(null, 8)])]),
      workout('2026-12-04', [ex('Liegestütze', [set(null, 10)])]),
      workout('2026-12-08', [ex('Liegestütze', [set(null, 10), set(null, 7)])]),
    ];
    const [h] = exerciseHistories(ws);
    const records = recordsOf(h);
    expect(records).toEqual([{ exercise: 'Liegestütze', kind: 'wdh', value: 10, date: '2026-12-04' }]);
    expect(describePersonalRecord(records[0])).toBe('10 Wdh');
  });
});

describe('Wochenvolumen und Häufigkeit', () => {
  it('Volumen, Anzahl und Dauer je Woche, nur abgeschlossene Trainings', () => {
    // 14.12.2026 ist ein Montag
    const ws = [
      workout('2026-12-14', [ex('Bankdrücken', [set(40, 10), warm(20, 10)])]),
      workout('2026-12-16', [ex('Curls', [set(20.5, 3)])], {
        endedAt: Date.parse('2026-12-16T09:30:00Z'),
      }),
      workout('2026-12-15', [ex('Bankdrücken', [set(100, 10)])], { status: 'active', endedAt: undefined }),
      workout('2026-12-08', [ex('Rudern', [set(10, 10)])]),
      workout('2026-11-30', [ex('Rudern', [set(10, 10)])]), // außerhalb
      workout('2026-12-21', [ex('Rudern', [set(10, 10)])]), // nächste Woche
    ];
    const weeks = weeklyStats(ws, '2026-12-17', 2);
    expect(weeks).toEqual([
      { monday: '2026-12-07', volume: 100, trainings: 1, durationMs: HOUR },
      { monday: '2026-12-14', volume: 461.5, trainings: 2, durationMs: 1.5 * HOUR },
    ]);
  });

  it('Training ohne Ende zählt mit Dauer 0', () => {
    const w = workout('2026-12-14', [], { endedAt: undefined });
    expect(weeklyStats([w], '2026-12-14', 1)).toEqual([{ monday: '2026-12-14', volume: 0, trainings: 1, durationMs: 0 }]);
  });

  it('Durchschnitt pro Woche, eine Nachkommastelle', () => {
    const wk = (trainings: number) => ({ monday: '2026-12-14', volume: 0, trainings, durationMs: 0 });
    expect(averagePerWeek([])).toBe(0);
    expect(averagePerWeek([wk(1), wk(2)])).toBe(1.5);
    expect(averagePerWeek([wk(1), wk(1), wk(2)])).toBe(1.3);
    expect(averagePerWeek([wk(0), wk(0)])).toBe(0);
  });
});

describe('Hinweise', () => {
  const hints = (ws: Workout[], today = TODAY) => trainingHints(exerciseHistories(ws), today);

  it('Gewicht erhöhen: zweimal alle Sätze beim Höchstgewicht mit ≥ 10 Wdh', () => {
    const result = hints([
      workout('2026-12-10', [ex('Bankdrücken', [warm(20, 5), set(40, 10), set(40, 12)])]),
      workout('2026-12-17', [ex('Bankdrücken', [set(40, 10), set(40, 10), set(35, 8)])]),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ exercise: 'Bankdrücken', kind: 'erhoehen' });
    expect(result[0].text).toContain('40 kg');
  });

  it('kein Hinweis, wenn ein Satz unter 10 Wdh bleibt', () => {
    expect(
      hints([
        workout('2026-12-10', [ex('Bankdrücken', [set(40, 10), set(40, 10)])]),
        workout('2026-12-17', [ex('Bankdrücken', [set(40, 10), set(40, 9)])]),
      ]),
    ).toEqual([]);
  });

  it('kein Hinweis bei unterschiedlichem Gewicht', () => {
    expect(
      hints([
        workout('2026-12-10', [ex('Bankdrücken', [set(40, 10), set(40, 10)])]),
        workout('2026-12-17', [ex('Bankdrücken', [set(42.5, 10), set(42.5, 10)])]),
      ]),
    ).toEqual([]);
  });

  it('kein Hinweis nach nur einem Training', () => {
    expect(hints([workout('2026-12-17', [ex('Bankdrücken', [set(40, 12)])])])).toEqual([]);
  });

  it('Stagnation: dreimal derselbe beste Satz', () => {
    const result = hints([
      workout('2026-12-03', [ex('Kniebeuge', [set(50, 8), set(50, 6)])]),
      workout('2026-12-10', [ex('Kniebeuge', [set(50, 8)])]),
      workout('2026-12-17', [ex('Kniebeuge', [set(50, 8), set(45, 10)])]),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ exercise: 'Kniebeuge', kind: 'stagnation' });
    expect(result[0].text).toContain('50 × 8');
  });

  it('keine Stagnation, wenn sich der beste Satz verändert', () => {
    expect(
      hints([
        workout('2026-12-03', [ex('Kniebeuge', [set(50, 8)])]),
        workout('2026-12-10', [ex('Kniebeuge', [set(50, 9)])]),
        workout('2026-12-17', [ex('Kniebeuge', [set(50, 8)])]),
      ]),
    ).toEqual([]);
  });

  it('Stagnation bei Körpergewicht nach Wiederholungen', () => {
    const result = hints([
      workout('2026-12-03', [ex('Klimmzüge', [set(null, 8)])]),
      workout('2026-12-10', [ex('Klimmzüge', [set(null, 8), set(null, 6)])]),
      workout('2026-12-17', [ex('Klimmzüge', [set(0, 8)])]),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ exercise: 'Klimmzüge', kind: 'stagnation' });
    expect(result[0].text).toContain('8 Wdh');
  });

  it('Körpergewicht bekommt nie „erhöhen“', () => {
    expect(
      hints([
        workout('2026-12-10', [ex('Dips', [set(null, 12)])]),
        workout('2026-12-17', [ex('Dips', [set(null, 15)])]),
      ]),
    ).toEqual([]);
  });

  it('erhöhen hat Vorrang vor Stagnation', () => {
    const result = hints([
      workout('2026-12-03', [ex('Bankdrücken', [set(40, 10), set(40, 10)])]),
      workout('2026-12-10', [ex('Bankdrücken', [set(40, 10), set(40, 10)])]),
      workout('2026-12-17', [ex('Bankdrücken', [set(40, 10), set(40, 10)])]),
    ]);
    expect(result.map((h) => h.kind)).toEqual(['erhoehen']);
  });

  it('kein Hinweis, wenn die letzte Session älter als 42 Tage ist', () => {
    const series = (lastDate: string) => [
      workout('2026-10-20', [ex('Kniebeuge', [set(50, 8)])]),
      workout('2026-10-27', [ex('Kniebeuge', [set(50, 8)])]),
      workout(lastDate, [ex('Kniebeuge', [set(50, 8)])]),
    ];
    expect(hints(series('2026-11-07'))).toHaveLength(1); // genau 42 Tage
    expect(hints(series('2026-11-06'))).toEqual([]); // 43 Tage
  });

  it('mehrere Übungen bekommen eigene Hinweise', () => {
    const result = hints([
      workout('2026-12-03', [ex('Kniebeuge', [set(50, 8)]), ex('Bankdrücken', [set(40, 10)])]),
      workout('2026-12-10', [ex('Kniebeuge', [set(50, 8)]), ex('Bankdrücken', [set(40, 11)])]),
      workout('2026-12-17', [ex('Kniebeuge', [set(50, 8)])]),
    ]);
    expect(result.map((h) => [h.exercise, h.kind])).toEqual([
      ['Bankdrücken', 'erhoehen'],
      ['Kniebeuge', 'stagnation'],
    ]);
  });
});

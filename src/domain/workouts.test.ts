import { describe, expect, it } from 'vitest';
import type { Template, Workout, WorkoutExercise, WorkoutSet } from './types';
import {
  addWorkoutSet,
  adjustRest,
  buildExercises,
  clampRestSeconds,
  describeRecord,
  epley1RM,
  exerciseBest,
  findRecords,
  formatClock,
  formatDuration,
  formatSet,
  lastPerformance,
  lastUsedText,
  normalizeWorkout,
  parseSleep,
  prefillSets,
  fillFromPrevious,
  previousFor,
  restRemaining,
  setCounts,
  startRest,
  suggestTemplate,
  workoutVolume,
} from './workouts';

const set = (kg: number | null, reps: number | null, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  kg,
  reps,
  warmup: false,
  done: true,
  ...extra,
});
const warm = (kg: number | null, reps: number | null, done = true): WorkoutSet => set(kg, reps, { warmup: true, done });
const ex = (name: string, sets: WorkoutSet[]): WorkoutExercise => ({ id: name, name, sets });

let counter = 0;
function workout(startedAt: number, exercises: WorkoutExercise[], extra: Partial<Workout> = {}): Workout {
  counter += 1;
  return {
    id: `w${counter}`,
    date: '2026-12-14',
    unitTypeId: 'push',
    templateId: null,
    title: 'Push A',
    status: 'done',
    startedAt,
    endedAt: startedAt + 3_600_000,
    exercises,
    rest: null,
    createdAt: startedAt,
    updatedAt: startedAt,
    ...extra,
  };
}

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 14, 8); // Mo, 14.12.2026, 9:00 Berlin

describe('Volumen und Sätze', () => {
  it('zählt nur abgehakte Arbeitssätze', () => {
    const w = workout(T0, [
      ex('Bankdrücken', [warm(20, 10), set(42.5, 8), set(42.5, 8), set(42.5, 6, { done: false })]),
      ex('Dips', [set(null, 12)]),
    ]);
    expect(workoutVolume(w)).toBe(680);
    expect(setCounts(w)).toEqual({ done: 4, total: 5 });
  });

  it('Epley: 1 Wdh = Gewicht, sonst kg × (1 + Wdh/30)', () => {
    expect(epley1RM(100, 1)).toBe(100);
    expect(epley1RM(60, 10)).toBe(80);
    expect(epley1RM(0, 10)).toBe(0);
  });

  it('Bestwerte ohne Aufwärmsätze; Körpergewicht nach Wiederholungen', () => {
    expect(exerciseBest([warm(80, 1), set(60, 5), set(55, 10)])).toEqual({ maxKg: 60, best1RM: 73.3, maxReps: null });
    expect(exerciseBest([set(null, 9), set(0, 11)])).toEqual({ maxKg: null, best1RM: null, maxReps: 11 });
    expect(exerciseBest([warm(20, 10), set(40, 8, { done: false })])).toBeNull();
  });
});

describe('Rekorde: Gewicht geht vor, bei gleichem Gewicht zählen die Wiederholungen', () => {
  const first = workout(T0, [ex('Bankdrücken', [set(42.5, 8)]), ex('Klimmzüge', [set(null, 6)])]);

  it('beim ersten Mal kein Rekord', () => {
    expect(findRecords(first, [first])).toEqual([]);
  });

  it('mehr Gewicht schlägt mehr Wiederholungen; gleiches Gewicht mit mehr Wdh ist ein Rekord', () => {
    const second = workout(T0 + 7 * DAY, [ex('bankdrücken ', [set(45, 6)]), ex('Klimmzüge', [set(null, 8)])]);
    const third = workout(T0 + 14 * DAY, [ex('Bankdrücken', [set(45, 9)])]);
    const fourth = workout(T0 + 21 * DAY, [ex('Bankdrücken', [set(42.5, 12)])]);
    const history = [first, second, third, fourth];
    expect(findRecords(second, history)).toEqual([
      { exercise: 'bankdrücken', value: { kg: 45, reps: 6 }, previous: { kg: 42.5, reps: 8 } },
      { exercise: 'Klimmzüge', value: { kg: 0, reps: 8 }, previous: { kg: 0, reps: 6 } },
    ]);
    expect(findRecords(third, history)).toEqual([{ exercise: 'Bankdrücken', value: { kg: 45, reps: 9 }, previous: { kg: 45, reps: 6 } }]);
    // weniger Gewicht, viel mehr Wiederholungen: kein Rekord
    expect(findRecords(fourth, history)).toEqual([]);
  });

  it('spätere Trainings und Aufwärmsätze zählen nicht als Vergleich', () => {
    const later = workout(T0 + 7 * DAY, [ex('Bankdrücken', [set(50, 5)])]);
    const now = workout(T0 + 3 * DAY, [ex('Bankdrücken', [warm(60, 1), set(45, 5)])]);
    expect(findRecords(now, [first, later, now]).map((r) => r.value)).toEqual([{ kg: 45, reps: 5 }]);
  });

  it('Beschreibung', () => {
    expect(describeRecord({ exercise: 'B', value: { kg: 45, reps: 6 }, previous: { kg: 42.5, reps: 8 } })).toBe('45 kg × 6 (vorher 42,5 kg × 8)');
    expect(describeRecord({ exercise: 'K', value: { kg: 0, reps: 8 }, previous: { kg: 0, reps: 6 } })).toBe('8 Wdh (vorher 6 Wdh)');
  });
});

describe('Letztes Mal', () => {
  const old = workout(T0, [ex('Bankdrücken', [set(40, 8), set(40, 8)])]);
  const recent = workout(T0 + 7 * DAY, [ex('Bankdrücken', [warm(20, 10), set(42.5, 8), set(42.5, 7, { done: false })])]);
  const active = workout(T0 + 8 * DAY, [ex('Bankdrücken', [set(99, 1)])], { status: 'active' });

  it('nimmt das neueste abgeschlossene Training, nur abgehakte Sätze', () => {
    const last = lastPerformance(' BANKDRÜCKEN', [old, recent, active], T0 + 9 * DAY);
    expect(last?.workoutId).toBe(recent.id);
    expect(last?.sets).toEqual([warm(20, 10), set(42.5, 8)]);
  });

  it('nichts vor dem Zeitpunkt oder unbekannte Übung', () => {
    expect(lastPerformance('Bankdrücken', [old, recent], T0)).toBeNull();
    expect(lastPerformance('Dips', [old, recent], T0 + 9 * DAY)).toBeNull();
    expect(lastPerformance('  ', [old], T0 + 9 * DAY)).toBeNull();
  });
});

describe('Vorbefüllen', () => {
  const tpl = [
    { kg: 40, reps: 8 },
    { kg: 40, reps: 8 },
    { kg: 40, reps: 8 },
  ];
  const open = (s: WorkoutSet) => ({ ...s, done: false });

  it('ohne Vorgeschichte: Werte der Vorlage, nichts abgehakt', () => {
    expect(prefillSets([{ kg: 20, reps: 10, warmup: true }, ...tpl], null)).toEqual([
      warm(20, 10, false),
      set(40, 8, { done: false }),
      set(40, 8, { done: false }),
      set(40, 8, { done: false }),
    ]);
  });

  it('Werte vom letzten Mal; fehlende Arbeitssätze wiederholen den letzten', () => {
    const last = [warm(20, 10), set(42.5, 8), set(42.5, 7)];
    expect(prefillSets(tpl, last)).toEqual([warm(20, 10, false), open(set(42.5, 8)), open(set(42.5, 7)), open(set(42.5, 7))]);
  });

  it('mehr Sätze als in der Vorlage bleiben erhalten; leere Übung bekommt einen Satz', () => {
    expect(prefillSets([{ kg: 40, reps: 8 }], [set(45, 8), set(45, 8)])).toHaveLength(2);
    expect(prefillSets([], null)).toEqual([{ kg: null, reps: null, warmup: false, done: false }]);
  });

  it('„Vorher“ passt Aufwärm- und Arbeitssätze getrennt zu', () => {
    const last = [warm(20, 10), set(42.5, 8)];
    const sets = [set(40, 8), warm(20, 10), set(40, 8)];
    expect(previousFor(sets, last)).toEqual([set(42.5, 8), warm(20, 10), null]);
    expect(previousFor(sets, null)).toEqual([null, null, null]);
  });

  it('baut Übungen aus der Vorlage mit Notiz und neuen IDs', () => {
    const template: Template = {
      id: 't1',
      name: 'Push A',
      unitTypeId: 'push',
      order: 0,
      createdAt: 0,
      updatedAt: 0,
      exercises: [{ id: 'e1', name: 'Bankdrücken', note: 'eng', sets: [{ kg: 40, reps: 8 }] }],
    };
    const history = [workout(T0, [ex('Bankdrücken', [set(45, 8)])])];
    let n = 0;
    const result = buildExercises(template, history, T0 + DAY, () => `id${++n}`);
    expect(result).toEqual([{ id: 'id1', name: 'Bankdrücken', note: 'eng', sets: [set(45, 8, { done: false })] }]);
    expect(buildExercises(null, history, T0, () => 'x')).toEqual([]);
  });

  it('neuer Satz übernimmt die Werte des letzten als offenen Arbeitssatz', () => {
    expect(addWorkoutSet(ex('B', [warm(20, 10)])).sets[1]).toEqual(set(20, 10, { done: false }));
    expect(addWorkoutSet(ex('B', [])).sets).toEqual([{ kg: null, reps: null, warmup: false, done: false }]);
  });
});

describe('Vorlage vorschlagen', () => {
  const tpl = (id: string, order: number): Template => ({
    id,
    name: id,
    unitTypeId: 'push',
    order,
    exercises: [],
    createdAt: 0,
    updatedAt: 0,
  });
  const a = tpl('A', 0);
  const b = tpl('B', 1);

  it('nie benutzt zuerst, dann die am längsten nicht benutzte (A/B-Wechsel)', () => {
    expect(suggestTemplate([a, b], [])?.id).toBe('A');
    const wa = workout(T0, [], { templateId: 'A' });
    expect(suggestTemplate([a, b], [wa])?.id).toBe('B');
    const wb = workout(T0 + DAY, [], { templateId: 'B' });
    expect(suggestTemplate([a, b], [wa, wb])?.id).toBe('A');
    // Laufende Trainings zählen nicht als benutzt.
    const running = workout(T0 + 2 * DAY, [], { templateId: 'A', status: 'active' });
    expect(suggestTemplate([a, b], [wa, wb, running])?.id).toBe('A');
    expect(suggestTemplate([], [])).toBeNull();
  });

  it('Text für „zuletzt“', () => {
    expect(lastUsedText(null, T0)).toBe('noch nie gemacht');
    expect(lastUsedText(T0, T0 + 1000)).toBe('zuletzt heute');
    expect(lastUsedText(T0, T0 + DAY)).toBe('zuletzt gestern');
    expect(lastUsedText(T0, T0 + 6 * DAY)).toBe('zuletzt vor 6 Tagen');
  });
});

describe('Pausen-Timer', () => {
  it('rechnet mit dem Endzeitpunkt statt mitzuzählen', () => {
    const rest = startRest(T0, 90);
    expect(rest).toEqual({ endsAt: T0 + 90_000, seconds: 90 });
    // Gesperrter Bildschirm: Es zählt nur, wie viel Zeit wirklich vergangen ist.
    expect(restRemaining(rest, T0 + 60_000)).toBe(30_000);
    expect(restRemaining(rest, T0 + 100_000)).toBe(-10_000);
  });

  it('verlängern, verkürzen, beenden', () => {
    const rest = startRest(T0, 90);
    expect(adjustRest(rest, 15, T0)).toEqual({ endsAt: T0 + 105_000, seconds: 105 });
    expect(adjustRest(rest, -15, T0 + 70_000)).toEqual({ endsAt: T0 + 75_000, seconds: 75 });
    expect(adjustRest(rest, -15, T0 + 80_000)).toBeNull();
  });

  it('Grenzen der Pausenlänge', () => {
    expect(clampRestSeconds(5)).toBe(15);
    expect(clampRestSeconds(9999)).toBe(600);
    expect(clampRestSeconds(Number.NaN)).toBe(90);
  });
});

describe('Anzeige', () => {
  it('Uhr und Dauer', () => {
    expect(formatClock(5)).toBe('0:05');
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(3723)).toBe('1:02:03');
    expect(formatClock(-3)).toBe('0:00');
    expect(formatDuration(44.6 * 60_000)).toBe('45 min');
    expect(formatDuration(65 * 60_000)).toBe('1 h 05 min');
  });

  it('Satz kurz', () => {
    expect(formatSet({ kg: 42.5, reps: 8 })).toBe('42,5 × 8');
    expect(formatSet({ kg: null, reps: 12 })).toBe('12 Wdh');
    expect(formatSet({ kg: 0, reps: 12 })).toBe('12 Wdh');
    expect(formatSet({ kg: 20, reps: null })).toBe('20 kg');
    expect(formatSet({ kg: null, reps: null })).toBe('–');
  });

  it('Schlaf lesen', () => {
    expect(parseSleep('7,5')).toBe(7.5);
    expect(parseSleep(' 8 ')).toBe(8);
    expect(parseSleep('')).toBeNull();
    expect(parseSleep('25')).toBeUndefined();
    expect(parseSleep('7,25')).toBeUndefined();
  });
});

describe('Gelesene Trainings absichern', () => {
  it('repariert fehlerhafte Teile und verwirft Unbrauchbares', () => {
    expect(normalizeWorkout(null)).toBeNull();
    expect(normalizeWorkout({ id: 'x', date: 'gestern', unitTypeId: 'push' })).toBeNull();
    const w = normalizeWorkout({
      id: 'x',
      date: '2026-12-14',
      unitTypeId: 'push',
      status: 'done',
      startedAt: T0,
      exercises: [{ name: 'Bankdrücken', sets: [{ kg: -5, reps: 8.4, done: true, warmup: 'ja' }] }, 'kaputt'],
      energy: 9,
      sleepHours: 7.5,
      rest: { endsAt: 1, seconds: 90 },
    });
    expect(w?.exercises).toEqual([{ id: 'x-0', name: 'Bankdrücken', sets: [{ kg: null, reps: 8, warmup: false, done: true }] }]);
    expect(w?.endedAt).toBe(T0);
    expect(w?.energy).toBeUndefined();
    expect(w?.sleepHours).toBe(7.5);
    expect(w?.rest).toBeNull(); // abgeschlossene Trainings haben keine Pause
    expect(w?.templateId).toBeNull();
  });
});

describe('Vorschlag vom letzten Mal beim Abhaken', () => {
  const prev: WorkoutSet = { kg: 60, reps: 8, warmup: false, done: true };
  it('füllt nur leere Felder', () => {
    expect(fillFromPrevious({ kg: null, reps: null, warmup: false, done: false }, prev)).toMatchObject({ kg: 60, reps: 8 });
    expect(fillFromPrevious({ kg: 62.5, reps: null, warmup: false, done: false }, prev)).toMatchObject({ kg: 62.5, reps: 8 });
    expect(fillFromPrevious({ kg: null, reps: 10, warmup: false, done: false }, prev)).toMatchObject({ kg: 60, reps: 10 });
    expect(fillFromPrevious({ kg: null, reps: null, warmup: false, done: false }, null)).toMatchObject({ kg: null, reps: null });
  });
});

import { describe, expect, it } from 'vitest';
import { bodyKgAt, DEFAULT_BODY_KG, effectiveWorkout, isBodyweightExercise, normalizeBodyweightNames, toggleBodyweightName } from './bodyweightExercises';
import { exerciseRecords } from './records';
import type { BodyWeight, Workout } from './types';
import { exerciseBest } from './workouts';

const bwEntry = (date: string, kg: number): BodyWeight => ({ id: date, date, kg, createdAt: 0, updatedAt: 0 });

function workout(date: string, sets: Array<[number | null, number | null]>, name = 'Klimmzüge'): Workout {
  return {
    id: `w-${date}`,
    date,
    unitTypeId: 'pull',
    templateId: null,
    title: 'Pull',
    status: 'done',
    startedAt: Date.parse(`${date}T18:00:00`),
    endedAt: Date.parse(`${date}T19:00:00`),
    rest: null,
    exercises: [{ id: 'e1', name, sets: sets.map(([kg, reps]) => ({ kg, reps, warmup: false, done: true })) }],
    createdAt: 0,
    updatedAt: 0,
  };
}

describe('Körpergewicht je Tag', () => {
  it('ohne Eintrag 70 kg', () => {
    expect(bodyKgAt([], '2026-12-01')).toBe(DEFAULT_BODY_KG);
  });
  it('letzter Eintrag bis zum Tag; davor der früheste', () => {
    const list = [bwEntry('2026-11-01', 80), bwEntry('2026-12-01', 78)];
    expect(bodyKgAt(list, '2026-11-20')).toBe(80);
    expect(bodyKgAt(list, '2026-12-05')).toBe(78);
    expect(bodyKgAt(list, '2026-10-01')).toBe(80);
  });
});

describe('Körpergewichtsübungen', () => {
  it('Namen: Groß/Klein und Leerzeichen egal, umschalten', () => {
    const names = toggleBodyweightName([], '  Klimmzüge ');
    expect(names).toEqual(['klimmzüge']);
    expect(isBodyweightExercise(names, 'KLIMMZÜGE')).toBe(true);
    expect(toggleBodyweightName(names, 'klimmzüge')).toEqual([]);
    expect(normalizeBodyweightNames(['Dips', 'dips', 3, ''])).toEqual(['dips']);
    expect(normalizeBodyweightNames('kaputt')).toEqual([]);
  });

  it('Körpergewicht + Zusatzgewicht für 1RM und Höchstgewicht', () => {
    const w = workout('2026-12-10', [[null, 10], [10, 6], [null, null]]);
    const eff = effectiveWorkout(w, ['klimmzüge'], [bwEntry('2026-12-01', 75)]);
    expect(eff.exercises[0].sets.map((s) => s.kg)).toEqual([75, 85, null]);
    const best = exerciseBest(eff.exercises[0].sets)!;
    expect(best.maxKg).toBe(85);
    expect(best.best1RM).toBeGreaterThan(85);
    // Ausgeschaltet: unverändert
    expect(effectiveWorkout(w, [], [])).toBe(w);
    expect(effectiveWorkout(w, ['dips'], []).exercises[0].sets[0].kg).toBeNull();
  });

  it('Rekorde vergleichen mit Körpergewicht', () => {
    const list = [workout('2026-12-01', [[null, 12]]), workout('2026-12-08', [[5, 8]])].map((w) =>
      effectiveWorkout(w, ['klimmzüge'], []),
    );
    const [rec] = exerciseRecords(list);
    expect(rec.best).toEqual({ kg: 75, reps: 8 });
    expect(rec.date).toBe('2026-12-08');
  });
});

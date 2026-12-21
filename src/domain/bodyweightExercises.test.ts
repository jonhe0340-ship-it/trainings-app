import { describe, expect, it } from 'vitest';
import { bodyweight1RM, exerciseHistories, metricsFor } from './analysis';
import { bodyKgAt, DEFAULT_BODY_KG, isBodyweightExercise, normalizeBodyweightNames, toggleBodyweightName } from './bodyweightExercises';
import { exerciseRecords } from './records';
import type { BodyWeight, Workout } from './types';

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

  it('1RM: mit ganzer Last rechnen, Körpergewicht wieder abziehen', () => {
    // 70 + 7,5 kg × 9: 77,5 × 1,3 = 100,75 → +30,8 kg (vorher fälschlich 9,8 kg)
    expect(bodyweight1RM(70, 7.5, 9)).toBe(30.8);
    // ohne Zusatz: 12 Wdh → 70 × 1,4 − 70 = 28
    expect(bodyweight1RM(70, 0, 12)).toBe(28);
    // 1 Wdh = das Zusatzgewicht selbst
    expect(bodyweight1RM(70, 20, 1)).toBe(20);
  });

  it('Analyse: Höchstgewicht und Volumen nur Zusatz, 1RM mit Körpergewicht', () => {
    const list = [workout('2026-12-10', [[7.5, 9], [null, 10]])];
    const bodyKgFor = (key: string) => (key === 'klimmzüge' ? 70 : null);
    const [h] = exerciseHistories(list, bodyKgFor);
    const s = h.sessions[0];
    expect(h.withBodyKg).toBe(true);
    expect(s.maxKg).toBe(7.5);
    expect(s.volume).toBe(67.5);
    expect(s.best1RM).toBe(30.8);
    expect(metricsFor(h)).toEqual(['kg', '1rm', 'volumen', 'wdh']);
    // Ausgeschaltet: alte Rechnung nur mit dem Zusatzgewicht
    expect(exerciseHistories(list)[0].sessions[0].best1RM).toBe(9.8);
    // Nur ohne Zusatzgewicht trainiert: trotzdem 1RM
    const [only] = exerciseHistories([workout('2026-12-10', [[null, 12]])], bodyKgFor);
    expect(only.sessions[0].best1RM).toBe(28);
    expect(metricsFor(only)).toEqual(['1rm', 'wdh']);
  });

  it('Rekorde zählen nur das Zusatzgewicht', () => {
    const [rec] = exerciseRecords([workout('2026-12-01', [[null, 12]]), workout('2026-12-08', [[5, 8]])]);
    expect(rec.best).toEqual({ kg: 5, reps: 8 });
  });
});

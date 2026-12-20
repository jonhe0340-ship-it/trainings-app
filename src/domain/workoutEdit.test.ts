import { describe, expect, it } from 'vitest';
import { applyToTemplate, structureChanged } from './workoutEdit';
import type { TemplateExercise, WorkoutExercise, WorkoutSet } from './types';

const set = (kg: number | null, reps: number | null, warmup = false): WorkoutSet => ({ kg, reps, warmup, done: false });
const wo = (id: string, name: string, sets: WorkoutSet[]): WorkoutExercise => ({ id, name, sets });

const TEMPLATE: TemplateExercise[] = [
  { id: 't1', name: 'Bankdrücken', note: 'Schulterblätter zusammen', sets: [{ kg: 40, reps: 10, warmup: true }, { kg: 60, reps: 8 }, { kg: 60, reps: 8 }] },
  { id: 't2', name: 'Dips', sets: [{ kg: null, reps: 12 }] },
];
// Training aus der Vorlage (Werte vom letzten Mal können abweichen)
const BEFORE: WorkoutExercise[] = [
  wo('w1', 'Bankdrücken', [set(40, 10, true), set(62.5, 8), set(62.5, 8)]),
  wo('w2', 'Dips', [set(null, 12)]),
];

let n = 0;
const newId = () => `neu${++n}`;

describe('Training bearbeiten: Änderungen in die Vorlage übernehmen', () => {
  it('Extrasatz: Vorlage bekommt einen Satz mehr mit den Zielwerten des letzten Satzes', () => {
    const after = [wo('w1', 'Bankdrücken', [...BEFORE[0].sets, set(62.5, 8)]), BEFORE[1]];
    const r = applyToTemplate(TEMPLATE, BEFORE, after, newId);
    expect(r[0].sets).toEqual([{ kg: 40, reps: 10, warmup: true }, { kg: 60, reps: 8 }, { kg: 60, reps: 8 }, { kg: 60, reps: 8 }]);
    expect(r[0].note).toBe('Schulterblätter zusammen');
    expect(r[1]).toEqual(TEMPLATE[1]);
  });

  it('Satz weniger und Aufwärmsatz weg', () => {
    const after = [wo('w1', 'Bankdrücken', [set(62.5, 8)]), BEFORE[1]];
    expect(applyToTemplate(TEMPLATE, BEFORE, after, newId)[0].sets).toEqual([{ kg: 60, reps: 8 }]);
  });

  it('Übung entfernen, umbenennen und neue Übung an der richtigen Stelle', () => {
    const after = [
      wo('w1', 'Schrägbankdrücken', BEFORE[0].sets),
      wo('w9', 'Fliegende', [set(12, 12), set(12, 12)]),
    ];
    const r = applyToTemplate(TEMPLATE, BEFORE, after, newId);
    expect(r.map((e) => e.name)).toEqual(['Schrägbankdrücken', 'Fliegende']);
    expect(r[0].sets).toEqual(TEMPLATE[0].sets);
    expect(r[1].sets).toEqual([{ kg: 12, reps: 12 }, { kg: 12, reps: 12 }]);
  });

  it('nur kg/Wdh geändert: Vorlage bleibt gleich', () => {
    const after = [wo('w1', 'Bankdrücken', [set(40, 10, true), set(70, 5), set(70, 5)]), BEFORE[1]];
    expect(structureChanged(BEFORE, after)).toBe(false);
    expect(applyToTemplate(TEMPLATE, BEFORE, after, newId)).toEqual(TEMPLATE);
  });

  it('erkennt Änderungen am Aufbau', () => {
    expect(structureChanged(BEFORE, [BEFORE[0]])).toBe(true);
    expect(structureChanged(BEFORE, [BEFORE[0], wo('w2', 'Dips', [set(null, 12), set(null, 12)])])).toBe(true);
    expect(structureChanged(BEFORE, [BEFORE[0], wo('w2', 'Dips', [set(null, 12, true)])])).toBe(true);
  });

  it('neue Übung ohne Namen wird nicht übernommen', () => {
    const after = [...BEFORE, wo('w5', '  ', [set(null, null)])];
    expect(applyToTemplate(TEMPLATE, BEFORE, after, newId)).toEqual(TEMPLATE);
  });
});

import { describe, expect, it } from 'vitest';
import {
  copyName,
  describeStats,
  duplicateTemplate,
  exerciseVolume,
  formatKg,
  formatVolume,
  moveItem,
  nextTemplateName,
  normalizeTemplate,
  parseKg,
  parseReps,
  setLabels,
  toggleTemplateWarmup,
  withAddedSet,
} from './templates';
import type { Template } from './types';

describe('Zahlen lesen', () => {
  it('kg mit Komma oder Punkt', () => {
    expect(parseKg('62,5')).toBe(62.5);
    expect(parseKg('62.5')).toBe(62.5);
    expect(parseKg(' 100 ')).toBe(100);
    expect(parseKg('1,25')).toBe(1.25);
    expect(parseKg('0')).toBe(0);
  });

  it('leeres kg-Feld = Körpergewicht', () => {
    expect(parseKg('')).toBeNull();
    expect(parseKg('  ')).toBeNull();
  });

  it('ungültige kg-Werte', () => {
    for (const t of ['abc', '-5', '62,5,0', '1000', '12,3456', ',5', '5,', '1e3']) expect(parseKg(t), t).toBeUndefined();
  });

  it('Wiederholungen nur ganzzahlig', () => {
    expect(parseReps('8')).toBe(8);
    expect(parseReps('')).toBeNull();
    for (const t of ['8,5', '-1', 'x', '1000']) expect(parseReps(t), t).toBeUndefined();
  });

  it('kg anzeigen mit Komma', () => {
    expect(formatKg(62.5)).toBe('62,5');
    expect(formatKg(100)).toBe('100');
    expect(formatKg(null)).toBe('');
    expect(parseKg(formatKg(1.25))).toBe(1.25);
  });
});

describe('Volumen', () => {
  it('Summe kg × Wiederholungen; Körpergewicht und leere Felder zählen nicht', () => {
    const ex = {
      id: 'e',
      name: 'Bankdrücken',
      sets: [
        { kg: 62.5, reps: 8 },
        { kg: 62.5, reps: 8 },
        { kg: null, reps: 12 },
        { kg: 20, reps: null },
        { kg: 2.25, reps: 3 },
      ],
    };
    expect(exerciseVolume(ex)).toBe(1006.8); // 500 + 500 + 6,75 → gerundet
    expect(exerciseVolume({ id: 'x', name: '', sets: [] })).toBe(0);
  });

  it('Aufwärmsätze zählen nicht', () => {
    const ex = { id: 'e', name: 'B', sets: [{ kg: 20, reps: 10, warmup: true }, { kg: 40, reps: 8 }] };
    expect(exerciseVolume(ex)).toBe(320);
  });

  it('deutsch formatiert', () => {
    expect(formatVolume(1500)).toBe('1.500');
    expect(formatVolume(62.5)).toBe('62,5');
    expect(formatVolume(600)).toBe('600');
  });
});

describe('Namen', () => {
  it('nächster freier Buchstabe', () => {
    expect(nextTemplateName('Push', [])).toBe('Push A');
    expect(nextTemplateName('Push', ['Push A'])).toBe('Push B');
    expect(nextTemplateName('Push', ['push a', 'Push C'])).toBe('Push B');
  });

  it('Kopie-Namen sind eindeutig', () => {
    expect(copyName('Push A', ['Push A'])).toBe('Push A (Kopie)');
    expect(copyName('Push A', ['Push A', 'Push A (Kopie)'])).toBe('Push A (Kopie 2)');
  });
});

const tpl: Template = {
  id: 't1',
  name: 'Push A',
  unitTypeId: 'push',
  order: 0,
  createdAt: 1,
  updatedAt: 1,
  exercises: [
    { id: 'e1', name: 'Bankdrücken', note: 'Griff eng', sets: [{ kg: 60, reps: 10 }, { kg: 62.5, reps: 8 }] },
    { id: 'e2', name: 'Dips', sets: [{ kg: null, reps: 12 }] },
  ],
};

describe('Vorlagen', () => {
  it('Duplizieren erzeugt neue IDs und lässt das Original unverändert', () => {
    let n = 0;
    const before = structuredClone(tpl);
    const copy = duplicateTemplate(tpl, () => `neu${++n}`, 99, ['Push A']);
    expect(copy.id).toBe('neu1');
    expect(copy.name).toBe('Push A (Kopie)');
    expect(copy.exercises.map((e) => e.id)).toEqual(['neu2', 'neu3']);
    expect(copy.exercises[0].sets).toEqual(tpl.exercises[0].sets);
    expect(copy.createdAt).toBe(99);
    copy.exercises[0].sets[0].kg = 1;
    expect(tpl).toEqual(before);
  });

  it('neuer Satz übernimmt den letzten', () => {
    const e = withAddedSet(tpl.exercises[0]);
    expect(e.sets).toEqual([{ kg: 60, reps: 10 }, { kg: 62.5, reps: 8 }, { kg: 62.5, reps: 8 }]);
    expect(withAddedSet({ id: 'x', name: '', sets: [] }).sets).toEqual([{ kg: null, reps: null }]);
    // Nach einem Aufwärmsatz kommt ein Arbeitssatz
    expect(withAddedSet({ id: 'x', name: '', sets: [{ kg: 20, reps: 10, warmup: true }] }).sets[1]).toEqual({ kg: 20, reps: 10 });
  });

  it('Aufwärmsatz markieren und Satznummern', () => {
    const ex = { id: 'x', name: '', sets: [{ kg: 20, reps: 10 }, { kg: 40, reps: 8 }, { kg: 40, reps: 8 }] };
    const marked = toggleTemplateWarmup(ex, 0);
    expect(marked.sets[0]).toEqual({ kg: 20, reps: 10, warmup: true });
    expect(setLabels(marked.sets)).toEqual(['A', '1', '2']);
    expect(toggleTemplateWarmup(marked, 0).sets[0]).toEqual({ kg: 20, reps: 10 });
    expect(normalizeTemplate({ id: 't', unitTypeId: 'push', exercises: [{ id: 'e', sets: [{ kg: 20, reps: 10, warmup: true }, { kg: 1, reps: 1, warmup: 1 }] }] })?.exercises[0].sets).toEqual([
      { kg: 20, reps: 10, warmup: true },
      { kg: 1, reps: 1 },
    ]);
  });

  it('Verschieben', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('Zusammenfassung', () => {
    expect(describeStats(tpl)).toBe('2 Übungen · 3 Sätze');
    expect(describeStats({ ...tpl, exercises: [tpl.exercises[1]] })).toBe('1 Übung · 1 Satz');
    expect(describeStats({ ...tpl, exercises: [] })).toBe('Noch keine Übungen');
  });

  it('normalizeTemplate repariert fehlerhafte Datensätze', () => {
    expect(normalizeTemplate(null)).toBeNull();
    expect(normalizeTemplate({ id: 'x' })).toBeNull();
    const t = normalizeTemplate({
      id: 'x',
      unitTypeId: 'push',
      exercises: [{ name: 'A', sets: [{ kg: '5', reps: 8.4 }, null, { kg: -1, reps: 5000 }] }, 'kaputt'],
    });
    expect(t).toMatchObject({ id: 'x', name: '', order: 0 });
    expect(t?.exercises).toEqual([
      { id: 'x-0', name: 'A', sets: [{ kg: null, reps: 8 }, { kg: null, reps: null }, { kg: null, reps: null }] },
    ]);
    expect(normalizeTemplate(tpl)).toEqual(tpl);
  });
});

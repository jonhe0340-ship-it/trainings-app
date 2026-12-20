import { describe, expect, it } from 'vitest';
import type { BodyWeight } from './types';
import { changeOver, formatBodyKg, formatChange, normalizeBodyWeight, parseBodyKg, sortByDate, weightsInPeriod } from './bodyWeight';

const bw = (date: string, kg: number): BodyWeight => ({ id: `bw-${date}`, date, kg, createdAt: 1, updatedAt: 1 });

describe('Körpergewicht lesen', () => {
  it('Komma oder Punkt, eine Nachkommastelle, 20–400 kg', () => {
    expect(parseBodyKg('72,4')).toBe(72.4);
    expect(parseBodyKg('72.4')).toBe(72.4);
    expect(parseBodyKg(' 80 ')).toBe(80);
    expect(parseBodyKg('20')).toBe(20);
    expect(parseBodyKg('400')).toBe(400);
    expect(parseBodyKg('19,9')).toBeUndefined();
    expect(parseBodyKg('400,1')).toBeUndefined();
    expect(parseBodyKg('72,45')).toBeUndefined();
    expect(parseBodyKg('5')).toBeUndefined();
    expect(parseBodyKg('1000')).toBeUndefined();
    expect(parseBodyKg('-72')).toBeUndefined();
    expect(parseBodyKg('viel')).toBeUndefined();
    expect(parseBodyKg('')).toBeNull();
    expect(parseBodyKg('  ')).toBeNull();
  });
});

describe('Anzeige', () => {
  it('Gewicht immer mit einer Nachkommastelle', () => {
    expect(formatBodyKg(72.4)).toBe('72,4 kg');
    expect(formatBodyKg(80)).toBe('80,0 kg');
  });

  it('Veränderung mit Vorzeichen und echtem Minuszeichen', () => {
    expect(formatChange(0.8)).toBe('+0,8 kg');
    expect(formatChange(-1.2)).toBe('\u22121,2 kg');
    expect(formatChange(-1.2)).not.toContain('-');
    expect(formatChange(0)).toBe('±0,0 kg');
    expect(formatChange(0.04)).toBe('±0,0 kg');
    expect(formatChange(-0.04)).toBe('±0,0 kg');
    expect(formatChange(2.26)).toBe('+2,3 kg');
  });
});

describe('Verlauf', () => {
  const list = [bw('2026-12-10', 73.5), bw('2026-11-01', 72), bw('2026-12-18', 71.2)];

  it('sortiert älteste zuerst, ohne die Eingabe zu verändern', () => {
    expect(sortByDate(list).map((w) => w.date)).toEqual(['2026-11-01', '2026-12-10', '2026-12-18']);
    expect(list[0].date).toBe('2026-12-10');
  });

  it('Zeitraum ab Datum (einschließlich)', () => {
    expect(weightsInPeriod(list, '2026-12-10').map((w) => w.date)).toEqual(['2026-12-10', '2026-12-18']);
    expect(weightsInPeriod(list, null)).toHaveLength(3);
    expect(weightsInPeriod(list, '2026-12-19')).toEqual([]);
  });

  it('Veränderung vom ersten zum letzten Wert', () => {
    expect(changeOver(sortByDate(list))).toBe(-0.8);
    expect(changeOver([bw('2026-12-01', 70), bw('2026-12-02', 70.3)])).toBe(0.3);
    expect(changeOver([bw('2026-12-01', 70)])).toBeNull();
    expect(changeOver([])).toBeNull();
  });
});

describe('Gelesene Werte absichern', () => {
  it('übernimmt gültige, ergänzt fehlende Zeitstempel, verwirft Unbrauchbares', () => {
    const valid = { id: 'a', date: '2026-12-14', kg: 72.4, createdAt: 5, updatedAt: 9 };
    expect(normalizeBodyWeight({ ...valid, extra: 1 })).toEqual(valid);
    expect(normalizeBodyWeight({ id: 'a', date: '2026-12-14', kg: 72.4, createdAt: 5 })).toEqual({ ...valid, updatedAt: 5 });
    expect(normalizeBodyWeight({ id: 'a', date: '2026-12-14', kg: 72.4 })).toEqual({ ...valid, createdAt: 0, updatedAt: 0 });
    expect(normalizeBodyWeight(null)).toBeNull();
    expect(normalizeBodyWeight('72')).toBeNull();
    expect(normalizeBodyWeight({ ...valid, id: '' })).toBeNull();
    expect(normalizeBodyWeight({ ...valid, date: '2026-02-30' })).toBeNull();
    expect(normalizeBodyWeight({ ...valid, kg: undefined })).toBeNull();
    expect(normalizeBodyWeight({ ...valid, kg: '72' })).toBeNull();
    expect(normalizeBodyWeight({ ...valid, kg: 19.9 })).toBeNull();
    expect(normalizeBodyWeight({ ...valid, kg: 400.1 })).toBeNull();
    expect(normalizeBodyWeight({ ...valid, kg: Number.POSITIVE_INFINITY })).toBeNull();
  });
});

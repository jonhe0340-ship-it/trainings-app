import { describe, expect, it } from 'vitest';
import { doneByDay, heatLevel, parseYear, yearMonths, yearSummary } from './heatmap';
import type { Entry } from './types';

let seq = 0;
const e = (date: string, status: Entry['status'] = 'done'): Entry => ({ id: `e${++seq}`, date, unitTypeId: 'u', status, at: 0, createdAt: 0, updatedAt: 0 });

describe('Jahres-Heatmap', () => {
  it('Stufen 0–4', () => {
    expect([0, 1, 2, 3, 4, 7].map(heatLevel)).toEqual([0, 1, 2, 3, 4, 4]);
  });

  it('zählt nur erledigte Einheiten je Tag', () => {
    const counts = doneByDay([e('2026-12-14'), e('2026-12-14'), e('2026-12-15', 'skipped'), e('2026-12-16')]);
    expect(counts.get('2026-12-14')).toBe(2);
    expect(counts.has('2026-12-15')).toBe(false);
  });

  it('12 Monate, Zusammenfassung, bester Monat', () => {
    const months = yearMonths(2026);
    expect(months).toHaveLength(12);
    expect(months[1].month).toBe('2026-02');
    expect(months[1].weeks.flat().filter((c) => c.inMonth)).toHaveLength(28);
    const counts = doneByDay([e('2026-03-01'), e('2026-03-02'), e('2026-03-02'), e('2026-05-01'), e('2025-12-31')]);
    expect(yearSummary(2026, counts)).toEqual({ trainingDays: 3, units: 4, bestMonth: '2026-03', bestMonthDays: 2 });
    expect(yearSummary(2024, counts)).toEqual({ trainingDays: 0, units: 0, bestMonth: null, bestMonthDays: 0 });
  });

  it('Jahr aus der Adresse', () => {
    expect(parseYear('2025', '2026-12-21')).toBe(2025);
    expect(parseYear(undefined, '2026-12-21')).toBe(2026);
    expect(parseYear('abc', '2026-12-21')).toBe(2026);
  });
});

import { describe, expect, it } from 'vitest';
import type { GoalProgress } from '../../domain/modes';
import {
  goalAriaLabel,
  goalPercent,
  goalsSummary,
  unitsLabel,
  weekMode,
} from './goalsView';

function progress(name: string, done: number, perWeek: number): GoalProgress {
  return { goal: { id: name, name, perWeek, match: { kind: 'art', art: 'kraft' } }, done, met: done >= perWeek };
}

describe('goalsView', () => {
  it('Einzahl und Mehrzahl', () => {
    expect(unitsLabel(1)).toBe('1 Einheit');
    expect(unitsLabel(0)).toBe('0 Einheiten');
  });

  it('Modus der Woche: Sonntag, in der laufenden Woche heute', () => {
    const modes = [{ from: '2026-12-16', mode: 'ziele' as const }];
    // Wechsel am Mittwoch: Sonntag zählt
    expect(weekMode(modes, '2026-12-14', '2026-12-30')).toBe('ziele');
    expect(weekMode(modes, '2026-12-07', '2026-12-30')).toBe('plan');
    // Laufende Woche, heute vor dem Wechsel
    expect(weekMode(modes, '2026-12-14', '2026-12-15')).toBe('plan');
    expect(weekMode([], '2026-12-14', '2026-12-15')).toBe('plan');
  });

  it('Prozent höchstens 100', () => {
    expect(goalPercent(2, 4)).toBe(50);
    expect(goalPercent(5, 4)).toBe(100);
    expect(goalPercent(0, 3)).toBe(0);
  });

  it('Vorlesetext und Kopfzeile', () => {
    expect(goalAriaLabel(progress('Kraft', 2, 4))).toBe('Kraft: 2 von 4 diese Woche');
    expect(goalsSummary([progress('Kraft', 2, 4), progress('Cardio', 3, 3)])).toBe('1 von 2 Zielen erreicht');
    expect(goalsSummary([progress('Kraft', 4, 4), progress('Cardio', 3, 3)])).toBe('Alle Ziele erreicht');
    expect(goalsSummary([progress('Kraft', 4, 4)])).toBe('Ziel erreicht');
    expect(goalsSummary([progress('Kraft', 0, 4)])).toBe('0 von 1 Ziel erreicht');
  });

});

import { describe, expect, it } from 'vitest';
import {
  defaultGoals,
  makeDayResolver,
  modeAt,
  normalizeGoals,
  normalizeModes,
  weekGoalProgress,
  withModeChange,
} from './modes';
import { DEFAULT_PLAN_DAYS } from './defaults';
import type { Entry, ModeChange, PlanVersion, UnitType, WeeklyGoal } from './types';

const PLAN: PlanVersion[] = [{ id: 'p', validFrom: '2000-01-01', days: DEFAULT_PLAN_DAYS, createdAt: 0 }];

const unit = (id: string, kind: UnitType['kind']): UnitType => ({ id, name: id, color: '#888', kind, archived: false, order: 0, createdAt: 0 });
const TYPES = [unit('push', 'kraft'), unit('pull', 'kraft'), unit('beine', 'kraft'), unit('intervalle', 'lauf'), unit('longrun', 'lauf'), unit('yoga', 'sonstiges')];

const done = (date: string, unitTypeId: string): Entry => ({ id: `${date}-${unitTypeId}`, date, unitTypeId, status: 'done', at: 0, createdAt: 0, updatedAt: 0 });

const GOALS: WeeklyGoal[] = [
  { id: 'k', name: 'Kraft', perWeek: 2, match: { kind: 'art', art: 'kraft' } },
  { id: 'c', name: 'Cardio', perWeek: 1, match: { kind: 'art', art: 'lauf' } },
];

describe('Modus je Tag', () => {
  it('ohne Wechsel immer Wochenplan; Wechsel gelten ab ihrem Tag', () => {
    expect(modeAt([], '2026-12-20')).toBe('plan');
    const changes: ModeChange[] = [
      { from: '2026-12-21', mode: 'ziele' },
      { from: '2026-12-10', mode: 'frei' },
    ];
    expect(modeAt(changes, '2026-12-09')).toBe('plan');
    expect(modeAt(changes, '2026-12-10')).toBe('frei');
    expect(modeAt(changes, '2026-12-20')).toBe('frei');
    expect(modeAt(changes, '2026-12-21')).toBe('ziele');
  });

  it('Wechsel ab heute ersetzt spätere; hin und zurück am selben Tag hinterlässt nichts', () => {
    let c = withModeChange([], 'frei', '2026-12-20');
    expect(c).toEqual([{ from: '2026-12-20', mode: 'frei' }]);
    c = withModeChange(c, 'ziele', '2026-12-20');
    expect(c).toEqual([{ from: '2026-12-20', mode: 'ziele' }]);
    c = withModeChange(c, 'plan', '2026-12-20');
    expect(c).toEqual([]);
    c = withModeChange([{ from: '2026-12-01', mode: 'frei' }], 'plan', '2026-12-20');
    expect(c).toEqual([
      { from: '2026-12-01', mode: 'frei' },
      { from: '2026-12-20', mode: 'plan' },
    ]);
  });
});

describe('Was an einem Tag dran ist', () => {
  const modes: ModeChange[] = [{ from: '2026-12-16', mode: 'frei' }];

  it('vor dem Wechsel Wochenplan, danach nur Hinzugefügtes und Erledigtes', () => {
    const resolve = makeDayResolver({
      planVersions: PLAN,
      overrides: [{ date: '2026-12-17', unitTypeIds: ['yoga'], updatedAt: 0, free: true }],
      entries: [done('2026-12-18', 'beine'), done('2026-12-17', 'yoga')],
      modes,
    });
    expect(resolve('2026-12-15')).toEqual(['pull']); // Dienstag laut Plan
    expect(resolve('2026-12-16')).toEqual([]); // Mittwoch: Intervalle laut Plan, aber ohne Plan nichts
    expect(resolve('2026-12-17')).toEqual(['yoga']);
    expect(resolve('2026-12-18')).toEqual(['beine']);
  });

  it('vor „Zählung beginnt am“ gilt kein Plan, nur echte Einträge', () => {
    const resolve = makeDayResolver({
      planVersions: PLAN,
      overrides: [{ date: '2026-12-08', unitTypeIds: ['yoga'], updatedAt: 0 }],
      entries: [done('2026-12-10', 'beine')],
      modes: [],
      countFrom: '2026-12-14',
    });
    expect(resolve('2026-12-07')).toEqual([]); // Montag laut Plan Push + Bauch – zählt nicht
    expect(resolve('2026-12-08')).toEqual([]); // auch Tagesänderungen nicht
    expect(resolve('2026-12-10')).toEqual(['beine']); // wirklich Eingetragenes bleibt sichtbar
    expect(resolve('2026-12-14')).toEqual(['push', 'bauch']); // ab dem Startdatum wieder der Plan
  });

  it('ohne Plan Hinzugefügtes stört den Wochenplan nicht, wenn man am selben Tag zurückwechselt', () => {
    const overrides = [
      { date: '2026-12-17', unitTypeIds: ['pull'], updatedAt: 0, free: true },
      { date: '2026-12-15', unitTypeIds: ['yoga'], updatedAt: 0 },
    ];
    const back = makeDayResolver({ planVersions: PLAN, overrides, entries: [], modes: [] });
    expect(back('2026-12-17')).toEqual(['push', 'beine', 'bauch']); // Donnerstag laut Plan
    expect(back('2026-12-15')).toEqual(['yoga']); // echte Planänderung gilt weiter
    const free = makeDayResolver({ planVersions: PLAN, overrides, entries: [], modes: [{ from: '2026-12-14', mode: 'frei' }] });
    expect(free('2026-12-17')).toEqual(['pull']);
    expect(free('2026-12-15')).toEqual([]); // Planänderungen gelten ohne Plan nicht
  });

});

describe('Wochenziele', () => {
  it('zählt erledigte Einheiten je Ziel nach Art oder Auswahl, nur in der Woche', () => {
    const goals: WeeklyGoal[] = [...GOALS, { id: 'p', name: 'Push', perWeek: 1, match: { kind: 'units', unitTypeIds: ['push'] } }];
    const entries = [
      done('2026-12-13', 'push'), // Vorwoche
      done('2026-12-14', 'push'),
      done('2026-12-16', 'intervalle'),
      done('2026-12-20', 'pull'),
      { ...done('2026-12-17', 'beine'), status: 'skipped' as const },
      done('2026-12-21', 'beine'), // nächste Woche
    ];
    const p = weekGoalProgress(goals, entries, TYPES, '2026-12-14');
    expect(p.map((g) => [g.goal.name, g.done, g.met])).toEqual([
      ['Kraft', 2, true],
      ['Cardio', 1, true],
      ['Push', 1, true],
    ]);
  });

  it('Standardziele aus dem Beispiel: 4× Kraft, 3× Cardio', () => {
    let n = 0;
    const g = defaultGoals(() => `g${++n}`);
    expect(g.map((x) => [x.name, x.perWeek, x.match])).toEqual([
      ['Kraft', 4, { kind: 'art', art: 'kraft' }],
      ['Cardio', 3, { kind: 'art', art: 'lauf' }],
    ]);
  });
});

describe('Einlesen aus Datenbank oder Backup', () => {
  it('verwirft kaputte Einträge', () => {
    expect(normalizeModes('x')).toEqual([]);
    expect(normalizeModes([{ from: '2026-12-01', mode: 'frei' }, { from: 'gestern', mode: 'frei' }, { from: '2026-12-02', mode: 'egal' }])).toEqual([
      { from: '2026-12-01', mode: 'frei' },
    ]);
    expect(
      normalizeGoals([
        GOALS[0],
        { id: 'x', name: 'Zu oft', perWeek: 99, match: { kind: 'art', art: 'kraft' } },
        { id: 'y', name: 'Kaputt', perWeek: 2, match: { kind: 'art', art: 'schwimmen' } },
        { id: 'z', name: 'Auswahl', perWeek: 1, match: { kind: 'units', unitTypeIds: ['push', 3] } },
      ]),
    ).toEqual([GOALS[0]]);
  });
});

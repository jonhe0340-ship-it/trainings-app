import { describe, expect, it } from 'vitest';
import {
  computeWeekStreak,
  defaultGoals,
  makeDayResolver,
  modeAt,
  normalizeGoals,
  normalizeModes,
  weekGoalProgress,
  withModeChange,
} from './modes';
import { computeStreaks } from './streaks';
import { makeEntryLookup } from './outcomes';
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

  it('Tages-Streaks pausieren an Tagen ohne Plan (kein Bruch, kein Zählen)', () => {
    const entries = [done('2026-12-14', 'push'), done('2026-12-14', 'bauch'), done('2026-12-15', 'pull'), done('2026-12-18', 'beine')];
    const resolve = makeDayResolver({ planVersions: PLAN, overrides: [], entries, modes });
    const report = computeStreaks({
      today: '2026-12-20',
      start: '2026-12-14',
      planned: resolve,
      paused: (d) => modeAt(modes, d) !== 'plan',
      entry: makeEntryLookup(entries),
    });
    expect(report.all.current).toBe(2);
    expect(report.any.current).toBe(2);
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

describe('Wochen-Streak', () => {
  const base = { start: '2026-11-30', goals: GOALS, unitTypes: TYPES };

  it('ohne Plan: Wochen mit mindestens einem Training; laufende Woche bricht nicht', () => {
    const modes: ModeChange[] = [{ from: '2026-11-30', mode: 'frei' }];
    const entries = [done('2026-12-01', 'push'), done('2026-12-09', 'yoga')];
    const r = computeWeekStreak({ ...base, today: '2026-12-20', modes, entries });
    // Woche ab 30.11. ✓, ab 7.12. ✓, laufende Woche ab 14.12. noch ohne Training → offen, kein Bruch
    expect(r).toEqual({ current: 2, record: 2, thisWeek: 'pending' });
    // Zwei Tage später ist die Woche ab 14.12. vorbei und ohne Training → Streak bricht
    const later = computeWeekStreak({ ...base, today: '2026-12-22', modes, entries });
    expect(later).toEqual({ current: 0, record: 2, thisWeek: 'pending' });
  });

  it('mit Zielen: nur Wochen, in denen alle Ziele erreicht sind', () => {
    const modes: ModeChange[] = [{ from: '2026-11-30', mode: 'ziele' }];
    const entries = [
      done('2026-12-01', 'push'),
      done('2026-12-02', 'pull'),
      done('2026-12-03', 'longrun'), // Woche 1 ✓
      done('2026-12-08', 'push'),
      done('2026-12-09', 'intervalle'), // Woche 2 ✗ (nur 1× Kraft)
      done('2026-12-14', 'push'),
      done('2026-12-15', 'beine'),
      done('2026-12-16', 'intervalle'), // laufende Woche ✓
    ];
    expect(computeWeekStreak({ ...base, today: '2026-12-17', modes, entries })).toEqual({ current: 1, record: 1, thisWeek: 'met' });
  });

  it('Wochen mit Wochenplan zählen nicht und unterbrechen nicht', () => {
    const modes: ModeChange[] = [
      { from: '2026-11-30', mode: 'frei' },
      { from: '2026-12-07', mode: 'plan' },
      { from: '2026-12-14', mode: 'frei' },
    ];
    const entries = [done('2026-12-01', 'push'), done('2026-12-15', 'push')];
    expect(computeWeekStreak({ ...base, today: '2026-12-20', modes, entries })).toEqual({ current: 2, record: 2, thisWeek: 'met' });
  });

  it('nur Wochenplan: neutral, nichts gezählt', () => {
    expect(computeWeekStreak({ ...base, today: '2026-12-20', modes: [], entries: [done('2026-12-15', 'push')] })).toEqual({
      current: 0,
      record: 0,
      thisWeek: 'neutral',
    });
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

import { todayKey } from './dates';
import type { PlanVersion, Settings, UnitType } from './types';

/** Feste IDs für die Standard-Einheitstypen (stabil über Backups hinweg). */
export const DEFAULT_UNIT_TYPES: ReadonlyArray<Omit<UnitType, 'createdAt'>> = [
  { id: 'push', name: 'Push', color: '#d9774b', kind: 'kraft', archived: false, order: 0 },
  { id: 'pull', name: 'Pull', color: '#4f86c6', kind: 'kraft', archived: false, order: 1 },
  { id: 'beine', name: 'Beine', color: '#8a6fc4', kind: 'kraft', archived: false, order: 2 },
  { id: 'bauch', name: 'Bauch', color: '#c9a23a', kind: 'kraft', archived: false, order: 3 },
  { id: 'intervalle', name: 'Intervalle', color: '#d0546a', kind: 'lauf', runKind: 'intervall', archived: false, order: 4 },
  { id: 'shortrun', name: 'Short Run', color: '#3ba58b', kind: 'lauf', runKind: 'short', archived: false, order: 5 },
  { id: 'longrun', name: 'Long Run', color: '#2f7f99', kind: 'lauf', runKind: 'long', archived: false, order: 6 },
];

/** Standard-Wochenplan; gilt rückwirkend für alle Tage vor der ersten Änderung. */
export const DEFAULT_PLAN_DAYS: string[][] = [
  ['push', 'bauch'], // Mo
  ['pull'], // Di
  ['intervalle'], // Mi
  ['push', 'beine', 'bauch'], // Do
  ['pull', 'shortrun'], // Fr
  [], // Sa – Ruhetag
  ['longrun'], // So
];

export const DEFAULT_PLAN_ID = 'plan-standard';
export const DEFAULT_PLAN_VALID_FROM = '2000-01-01';

export const DEFAULT_REST_SECONDS = 90;

export function defaultSettings(now: Date): Settings {
  return {
    installedAt: now.getTime(),
    streakStart: todayKey(now),
    lastBackupAt: null,
    theme: 'system',
    restSeconds: DEFAULT_REST_SECONDS,
    restEnabled: true,
    bodyweightExercises: [],
    trainingModes: [],
    weeklyGoals: [],
  };
}

export function createSeed(now: Date): { unitTypes: UnitType[]; planVersions: PlanVersion[]; settings: Settings } {
  const t = now.getTime();
  return {
    unitTypes: DEFAULT_UNIT_TYPES.map((u) => ({ ...u, createdAt: t })),
    planVersions: [
      {
        id: DEFAULT_PLAN_ID,
        validFrom: DEFAULT_PLAN_VALID_FROM,
        days: DEFAULT_PLAN_DAYS.map((d) => [...d]),
        createdAt: t,
      },
    ],
    settings: defaultSettings(now),
  };
}

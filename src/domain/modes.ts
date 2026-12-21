import { addDays, isDateKey } from './dates';
import { makePlanResolver } from './plan';
import type { PlanResolver } from './plan';
import type { DateKey, DayOverride, Entry, GoalMatch, ModeChange, PlanVersion, TrainingMode, UnitKind, UnitType, WeeklyGoal } from './types';

export const MODE_LABELS: Record<TrainingMode, string> = {
  plan: 'Mit Wochenplan',
  frei: 'Ohne Plan',
  ziele: 'Ohne Plan, mit Wochenzielen',
};

/** Arten so, wie sie bei den Zielen heißen (wie bei den Einheitstypen). */
export const GOAL_ART_LABELS: Record<UnitKind, string> = {
  kraft: 'Kraft',
  lauf: 'Cardio',
  sonstiges: 'Sonstiges',
};

export const MAX_PER_WEEK = 14;
export const MAX_GOAL_NAME = 24;

const MODES: readonly TrainingMode[] = ['plan', 'frei', 'ziele'];
const ARTS: readonly UnitKind[] = ['kraft', 'lauf', 'sonstiges'];

/* ---------- Modus je Tag ---------- */

function sortChanges(changes: readonly ModeChange[]): ModeChange[] {
  return [...changes].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/** Modus an einem Tag: der letzte Wechsel mit `from <= date`; ohne Wechsel der Wochenplan. */
export function modeAt(changes: readonly ModeChange[], date: DateKey): TrainingMode {
  let mode: TrainingMode = 'plan';
  for (const c of sortChanges(changes)) {
    if (c.from <= date) mode = c.mode;
    else break;
  }
  return mode;
}

/**
 * Neuer Modus ab `today`. Wechsel ab heute oder später werden ersetzt;
 * gilt der Modus ohnehin schon (z. B. hin und zurück am selben Tag), entsteht kein neuer Eintrag.
 */
export function withModeChange(changes: readonly ModeChange[], mode: TrainingMode, today: DateKey): ModeChange[] {
  const before = sortChanges(changes).filter((c) => c.from < today);
  if (modeAt(before, today) === mode) return before;
  return [...before, { from: today, mode }];
}

export function isFreeMode(mode: TrainingMode): boolean {
  return mode !== 'plan';
}

/* ---------- Was an einem Tag „dran“ ist ---------- */

/**
 * Wie `makePlanResolver`, aber mit Trainingsmodus: An Tagen ohne Plan gilt nur, was du für den Tag
 * hinzugefügt (Tagesänderung) oder schon erledigt hast. So bleibt dort nie etwas „verpasst“.
 * Vor `countFrom` (Mehr › Streaks › „Zählung beginnt am“) gilt kein Plan: Dort steht nur, was du
 * wirklich eingetragen hast – nichts ist offen oder verpasst, nichts zählt in Rückblicken als geplant.
 */
export function makeDayResolver(input: {
  planVersions: readonly PlanVersion[];
  overrides: readonly DayOverride[];
  entries: readonly Entry[];
  modes: readonly ModeChange[];
  countFrom?: DateKey;
}): PlanResolver {
  const inner = makeModeResolver(input);
  const countFrom = input.countFrom;
  if (!countFrom) return inner;
  const enteredByDate = new Map<DateKey, string[]>();
  for (const e of input.entries) {
    if (e.date >= countFrom) continue;
    const list = enteredByDate.get(e.date) ?? [];
    list.push(e.unitTypeId);
    enteredByDate.set(e.date, list);
  }
  return (date) => (date >= countFrom ? inner(date) : [...new Set(enteredByDate.get(date) ?? [])]);
}

function makeModeResolver(input: {
  planVersions: readonly PlanVersion[];
  overrides: readonly DayOverride[];
  entries: readonly Entry[];
  modes: readonly ModeChange[];
}): PlanResolver {
  // Tagesänderungen aus dem Modus ohne Plan gelten nur dort; Plan-Tage sehen nur echte Planänderungen.
  const plan = makePlanResolver(input.planVersions, input.overrides.filter((o) => !o.free));
  if (input.modes.length === 0) return plan;
  const overrides = new Map(input.overrides.filter((o) => o.free).map((o) => [o.date, o.unitTypeIds]));
  const doneByDate = new Map<DateKey, string[]>();
  for (const e of input.entries) {
    if (e.status !== 'done') continue;
    const list = doneByDate.get(e.date) ?? [];
    list.push(e.unitTypeId);
    doneByDate.set(e.date, list);
  }
  return (date) => {
    if (!isFreeMode(modeAt(input.modes, date))) return plan(date);
    return [...new Set([...(overrides.get(date) ?? []), ...(doneByDate.get(date) ?? [])])];
  };
}

/* ---------- Wochenziele ---------- */

export function defaultGoals(newId: () => string): WeeklyGoal[] {
  return [
    { id: newId(), name: 'Kraft', perWeek: 4, match: { kind: 'art', art: 'kraft' } },
    { id: newId(), name: 'Cardio', perWeek: 3, match: { kind: 'art', art: 'lauf' } },
  ];
}

export function goalMatches(goal: WeeklyGoal, unit: UnitType): boolean {
  return goal.match.kind === 'art' ? unit.kind === goal.match.art : goal.match.unitTypeIds.includes(unit.id);
}

/** „Zählt: alle Kraft-Einheiten“ bzw. „Zählt: Push, Pull“. */
export function describeMatch(match: GoalMatch, unitTypes: readonly UnitType[]): string {
  if (match.kind === 'art') return `alle ${GOAL_ART_LABELS[match.art]}-Einheiten`;
  const names = unitTypes.filter((u) => match.unitTypeIds.includes(u.id)).map((u) => u.name);
  return names.length ? names.join(', ') : 'keine Einheit gewählt';
}

export interface GoalProgress {
  goal: WeeklyGoal;
  done: number;
  met: boolean;
}

/** Erledigte Einheiten der Woche (Mo–So) je Ziel. Eine Einheit kann zu mehreren Zielen zählen. */
export function weekGoalProgress(
  goals: readonly WeeklyGoal[],
  entries: readonly Entry[],
  unitTypes: readonly UnitType[],
  monday: DateKey,
): GoalProgress[] {
  const sunday = addDays(monday, 6);
  const types = new Map(unitTypes.map((u) => [u.id, u]));
  const done = entries.filter((e) => e.status === 'done' && e.date >= monday && e.date <= sunday);
  return goals.map((goal) => {
    const count = done.filter((e) => {
      const unit = types.get(e.unitTypeId);
      return unit !== undefined && goalMatches(goal, unit);
    }).length;
    return { goal, done: count, met: count >= goal.perWeek };
  });
}

/** Erledigte Einheiten in einer Woche (ohne Ziele). */
export function weekDoneCount(entries: readonly Entry[], monday: DateKey): number {
  const sunday = addDays(monday, 6);
  return entries.filter((e) => e.status === 'done' && e.date >= monday && e.date <= sunday).length;
}

/* ---------- Einlesen (Datenbank, Backup) ---------- */

export function normalizeModes(raw: unknown): ModeChange[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) => {
    const r = c as Partial<ModeChange> | null;
    return r && isDateKey(r.from) && MODES.includes(r.mode as TrainingMode) ? [{ from: r.from, mode: r.mode as TrainingMode }] : [];
  });
}

function normalizeMatch(raw: unknown): GoalMatch | null {
  const m = raw as Record<string, unknown> | null;
  if (!m) return null;
  if (m.kind === 'art' && ARTS.includes(m.art as UnitKind)) return { kind: 'art', art: m.art as UnitKind };
  if (m.kind === 'units' && Array.isArray(m.unitTypeIds) && m.unitTypeIds.every((x) => typeof x === 'string')) {
    return { kind: 'units', unitTypeIds: [...(m.unitTypeIds as string[])] };
  }
  return null;
}

export function normalizeGoals(raw: unknown): WeeklyGoal[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((g) => {
    const r = g as Record<string, unknown> | null;
    if (!r || typeof r.id !== 'string' || typeof r.name !== 'string') return [];
    const perWeek = Number(r.perWeek);
    const match = normalizeMatch(r.match);
    if (!Number.isInteger(perWeek) || perWeek < 1 || perWeek > MAX_PER_WEEK || !match) return [];
    return [{ id: r.id, name: r.name.slice(0, MAX_GOAL_NAME), perWeek, match }];
  });
}

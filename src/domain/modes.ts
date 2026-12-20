import { addDays, isDateKey, minKey, startOfWeek } from './dates';
import { makePlanResolver } from './plan';
import type { PlanResolver } from './plan';
import type { DateKey, DayOverride, Entry, GoalMatch, ModeChange, PlanVersion, TrainingMode, UnitKind, UnitType, WeeklyGoal } from './types';

export const MODE_LABELS: Record<TrainingMode, string> = {
  plan: 'Mit Wochenplan',
  frei: 'Ohne Plan',
  ziele: 'Ohne Plan, mit Wochenzielen',
};

/** Arten so, wie sie bei den Zielen heißen („Cardio“ = alle Lauf-Einheiten). */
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
 */
export function makeDayResolver(input: {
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

/* ---------- Wochen-Streak ---------- */

export interface WeekStreak {
  current: number;
  record: number;
  /** Stand der laufenden Woche: geschafft, noch offen oder (Wochenplan) nicht gezählt. */
  thisWeek: 'met' | 'pending' | 'neutral';
}

/**
 * Wochen in Folge, in denen der Modus ohne Plan galt und die Woche „geschafft“ war:
 * ohne Ziele = mindestens eine erledigte Einheit, mit Zielen = alle Ziele erreicht.
 * Maßgeblich ist der Modus am Wochenende (bzw. heute). Wochen mit Wochenplan zählen nicht und
 * unterbrechen nicht. Die laufende Woche unterbricht nie, sie zählt erst, wenn sie geschafft ist.
 */
export function computeWeekStreak(input: {
  today: DateKey;
  start: DateKey;
  modes: readonly ModeChange[];
  goals: readonly WeeklyGoal[];
  entries: readonly Entry[];
  unitTypes: readonly UnitType[];
}): WeekStreak {
  const { today, start, modes, goals, unitTypes } = input;
  const entries = input.entries.filter((e) => e.date >= start && e.date <= today);
  const thisMonday = startOfWeek(today);
  let current = 0;
  let record = 0;
  let thisWeek: WeekStreak['thisWeek'] = 'neutral';

  for (let monday = startOfWeek(start); monday <= thisMonday; monday = addDays(monday, 7)) {
    const mode = modeAt(modes, minKey(addDays(monday, 6), today));
    const isCurrent = monday === thisMonday;
    if (!isFreeMode(mode)) {
      if (isCurrent) thisWeek = 'neutral';
      continue;
    }
    const met =
      mode === 'ziele' && goals.length > 0
        ? weekGoalProgress(goals, entries, unitTypes, monday).every((g) => g.met)
        : weekDoneCount(entries, monday) > 0;
    if (met) {
      current += 1;
      record = Math.max(record, current);
      if (isCurrent) thisWeek = 'met';
    } else if (isCurrent) {
      thisWeek = 'pending';
    } else {
      current = 0;
    }
  }
  return { current, record, thisWeek };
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

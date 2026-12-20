import { addDays } from './dates';
import { unitOutcome } from './outcomes';
import type { EntryLookup, Outcome } from './outcomes';
import type { PlanResolver } from './plan';
import type { DateKey } from './types';

/*
 * Streak-Regeln (reine Funktionen, ohne Datenbank und ohne Uhr):
 *
 * Pro Tag werden entschuldigte (Krank/Verletzt) und ignorierte („An anderem Tag gemacht“)
 * Einheiten herausgenommen. Bleibt nichts übrig, ist der Tag neutral – wie ein Ruhetag:
 * er zählt nicht und unterbricht nicht.
 *
 * - „Alles erledigt“:  alles Übrige erledigt → zählt · etwas verpasst → Bruch · sonst offen
 * - „Mindestens eine“: ≥1 erledigt → zählt · nichts erledigt und nichts offen → Bruch · sonst offen
 * - je Einheitstyp:    dieselbe Logik nur für diesen Typ
 *
 * „Offen“ gibt es nur für heute. Ein offener Tag zählt (noch) nicht und unterbricht nicht.
 */

export type DayResult = 'count' | 'neutral' | 'break' | 'pending';

export interface StreakSummary {
  current: number;
  record: number;
  /** Bewertung des heutigen Tages. */
  today: DayResult;
}

export interface StreakInput {
  today: DateKey;
  /** Erster Tag, der gezählt wird. */
  start: DateKey;
  planned: PlanResolver;
  entry: EntryLookup;
  /** Optional: Tage ohne Wochenplan (Modus „ohne Plan“) – dort pausieren die Tages-Streaks. */
  paused?: (day: DateKey) => boolean;
  /** Optional: wird an jedem Tag aufgerufen, an dem der Rekord „Alles erledigt“ steigt (für Erfolge). */
  onAllRecord?: (day: DateKey, record: number) => void;
}

export interface StreakReport {
  all: StreakSummary;
  any: StreakSummary;
  /** Eine Streak je Einheitstyp, der seit dem Start mindestens einmal geplant war. */
  byType: Record<string, StreakSummary>;
}

function relevant(outcomes: readonly Outcome[]): Outcome[] {
  return outcomes.filter((o) => o !== 'excused' && o !== 'ignored');
}

/** „Alles erledigt“ für einen Tag. */
export function evaluateAll(outcomes: readonly Outcome[]): DayResult {
  const rest = relevant(outcomes);
  if (rest.length === 0) return 'neutral';
  if (rest.includes('missed')) return 'break';
  if (rest.every((o) => o === 'done')) return 'count';
  return 'pending';
}

/** „Mindestens eine“ für einen Tag. */
export function evaluateAny(outcomes: readonly Outcome[]): DayResult {
  const rest = relevant(outcomes);
  if (rest.length === 0) return 'neutral';
  if (rest.includes('done')) return 'count';
  if (rest.includes('open') || rest.includes('future')) return 'pending';
  return 'break';
}

/** Streak eines einzelnen Typs für einen Tag (`undefined` = nicht geplant). */
export function evaluateSingle(outcome: Outcome | undefined): DayResult {
  if (outcome === undefined) return 'neutral';
  return evaluateAll([outcome]);
}

/** Zählt Tagesergebnisse zu aktueller Streak und Rekord. */
class Counter {
  current = 0;
  record = 0;
  today: DayResult = 'neutral';

  /** Gibt `true` zurück, wenn der Rekord dadurch gestiegen ist. */
  add(result: DayResult, isToday: boolean): boolean {
    let raised = false;
    if (result === 'count') {
      this.current += 1;
      if (this.current > this.record) {
        this.record = this.current;
        raised = true;
      }
    } else if (result === 'break') {
      this.current = 0;
    }
    if (isToday) this.today = result;
    return raised;
  }

  summary(): StreakSummary {
    return { current: this.current, record: this.record, today: this.today };
  }
}

/** Berechnet alle Streaks vom Startdatum bis einschließlich heute. */
export function computeStreaks(input: StreakInput): StreakReport {
  const { today, start, planned, entry } = input;
  const all = new Counter();
  const any = new Counter();
  const byType = new Map<string, Counter>();

  for (let day = start; day <= today; day = addDays(day, 1)) {
    const isToday = day === today;
    const ids = input.paused?.(day) ? [] : planned(day);
    const outcomes: Outcome[] = [];
    const seen = new Set<string>();

    for (const id of ids) {
      const outcome = unitOutcome(entry(day, id), day, today);
      outcomes.push(outcome);
      seen.add(id);
      let counter = byType.get(id);
      if (!counter) {
        counter = new Counter();
        byType.set(id, counter);
      }
      counter.add(evaluateSingle(outcome), isToday);
    }
    // Typen, die heute nicht geplant sind, sind heute neutral.
    if (isToday) {
      for (const [id, counter] of byType) if (!seen.has(id)) counter.today = 'neutral';
    }

    if (all.add(evaluateAll(outcomes), isToday)) input.onAllRecord?.(day, all.record);
    any.add(evaluateAny(outcomes), isToday);
  }

  const byTypeOut: Record<string, StreakSummary> = {};
  for (const [id, counter] of byType) byTypeOut[id] = counter.summary();
  return { all: all.summary(), any: any.summary(), byType: byTypeOut };
}

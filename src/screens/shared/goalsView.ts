import { addDays, minKey } from '../../domain/dates';
import { modeAt } from '../../domain/modes';
import type { GoalProgress, WeekStreak } from '../../domain/modes';
import type { DateKey, ModeChange, TrainingMode } from '../../domain/types';

/** „1 Einheit“ / „3 Einheiten“. */
export function unitsLabel(n: number): string {
  return n === 1 ? '1 Einheit' : `${n} Einheiten`;
}

/** „1 Woche“ / „3 Wochen“. */
export function weeksLabel(n: number): string {
  return n === 1 ? '1 Woche' : `${n} Wochen`;
}

function daysLabel(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`;
}

/** Modus einer Woche: maßgeblich ist der Sonntag bzw. heute (wie beim Wochen-Streak). */
export function weekMode(modes: readonly ModeChange[], monday: DateKey, today: DateKey): TrainingMode {
  return modeAt(modes, minKey(addDays(monday, 6), today));
}

/** Fortschritt eines Ziels in Prozent, höchstens 100. */
export function goalPercent(done: number, perWeek: number): number {
  if (perWeek <= 0) return 100;
  return Math.min(100, Math.round((done / perWeek) * 100));
}

/** Vorlesetext des Balkens, z. B. „Kraft: 2 von 4 diese Woche“. */
export function goalAriaLabel(p: GoalProgress): string {
  return `${p.goal.name}: ${p.done} von ${p.goal.perWeek} diese Woche`;
}

/** Kopfzeile der Ziele: „1 von 2 Zielen erreicht“ bzw. „Alle Ziele erreicht“. */
export function goalsSummary(progress: readonly GoalProgress[]): string {
  const met = progress.filter((p) => p.met).length;
  if (progress.length > 0 && met === progress.length) return progress.length === 1 ? 'Ziel erreicht' : 'Alle Ziele erreicht';
  return `${met} von ${progress.length} ${progress.length === 1 ? 'Ziel' : 'Zielen'} erreicht`;
}

/** Untertitel des Wochen-Streaks – mit Zielen nur, wenn es auch welche gibt (sonst zählt ein Training). */
export function weekStreakSubtitle(mode: TrainingMode, hasGoals: boolean): string {
  return mode === 'ziele' && hasGoals ? 'Wochen mit allen Zielen' : 'Wochen mit mindestens einem Training';
}

export function weekStreakStatus(thisWeek: WeekStreak['thisWeek']): string | null {
  if (thisWeek === 'met') return 'Diese Woche geschafft';
  if (thisWeek === 'pending') return 'Diese Woche noch offen';
  return null;
}

/** Hinweis mit den eingefrorenen Tages-Streaks. */
export function pausedDayStreaksText(all: number, any: number): string {
  return `Tages-Streaks pausieren: Alles erledigt ${daysLabel(all)}, Mindestens eine ${daysLabel(any)}`;
}

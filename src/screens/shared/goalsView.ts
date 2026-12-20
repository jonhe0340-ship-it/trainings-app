import { addDays, minKey } from '../../domain/dates';
import { modeAt } from '../../domain/modes';
import type { GoalProgress } from '../../domain/modes';
import type { DateKey, ModeChange, TrainingMode } from '../../domain/types';

/** „1 Einheit“ / „3 Einheiten“. */
export function unitsLabel(n: number): string {
  return n === 1 ? '1 Einheit' : `${n} Einheiten`;
}

/** Modus einer Woche: maßgeblich ist der Sonntag bzw. heute (wie bei den Wochenzielen). */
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

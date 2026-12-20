import { addDays, diffDays, formatDayMonth, WEEKDAY_LONG, isoWeekday } from './dates';
import type { Outcome } from './outcomes';
import type { PlanResolver } from './plan';
import type { StreakSummary } from './streaks';
import type { DateKey } from './types';

/*
 * Kleine Auswertungen für die Übersicht: Tagesstatus, „Als Nächstes“, Streak-Hinweise, Begrüßung.
 */

/** Zusammengefasster Zustand eines Tages für Wochenstreifen und Fortschritt. */
export type DayStatus = 'rest' | 'done' | 'partial' | 'open' | 'missed' | 'excused' | 'future';

/**
 * - `rest`: nichts geplant (oder alles „an anderem Tag gemacht“)
 * - `excused`: nur Krank/Verletzt
 * - `done`: alles Zählbare erledigt
 * - `partial`: einiges erledigt, anderes nicht
 * - `open`: heute, noch nichts erledigt
 * - `missed`: vorbei, nichts erledigt
 * - `future`: liegt in der Zukunft
 */
export function dayStatus(outcomes: readonly Outcome[]): DayStatus {
  const planned = outcomes.filter((o) => o !== 'ignored');
  if (planned.length === 0) return 'rest';
  const counted = planned.filter((o) => o !== 'excused');
  if (counted.length === 0) return 'excused';
  if (counted.every((o) => o === 'done')) return 'done';
  if (counted.every((o) => o === 'future')) return 'future';
  if (counted.some((o) => o === 'done')) return 'partial';
  if (counted.some((o) => o === 'open')) return 'open';
  return 'missed';
}

/** Fortschritt eines Tages: erledigte von zählbaren Einheiten (Krank/Verletzt und „anderer Tag“ zählen nicht). */
export function dayProgress(outcomes: readonly Outcome[]): { done: number; total: number } {
  const counted = outcomes.filter((o) => o !== 'ignored' && o !== 'excused');
  return { done: counted.filter((o) => o === 'done').length, total: counted.length };
}

/** Nächster Tag nach `from` mit geplanten Einheiten (höchstens `horizon` Tage voraus). */
export function nextTraining(plan: PlanResolver, from: DateKey, horizon = 14): { date: DateKey; ids: string[] } | null {
  for (let i = 1; i <= horizon; i++) {
    const date = addDays(from, i);
    const ids = plan(date);
    if (ids.length > 0) return { date, ids };
  }
  return null;
}

/** „Morgen“, „Übermorgen“ oder „Sonntag, 27. Dez.“ */
export function relativeDay(date: DateKey, today: DateKey): string {
  const d = diffDays(today, date);
  if (d === 0) return 'Heute';
  if (d === 1) return 'Morgen';
  if (d === 2) return 'Übermorgen';
  return `${WEEKDAY_LONG[isoWeekday(date) - 1]}, ${formatDayMonth(date)}`;
}

function days(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`;
}

/** Motivation unter einer Streak: wie weit ist der Rekord entfernt? */
export function streakHint(s: StreakSummary): string | null {
  if (s.record === 0) return null;
  if (s.current >= s.record) return s.current >= 2 ? 'Persönlicher Rekord' : null;
  if (s.current === 0) return null;
  return `Noch ${days(s.record - s.current + 1)} bis zum neuen Rekord`;
}

/** Begrüßung nach Tageszeit. */
export function greeting(hour: number): string {
  if (hour < 5) return 'Gute Nacht';
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Guten Tag';
  return 'Guten Abend';
}

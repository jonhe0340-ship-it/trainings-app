import { addDays, eachDay } from './dates';
import { makeEntryLookup, unitOutcome } from './outcomes';
import { SKIP_REASONS, skipReasonLabel } from './types';
import type { DateKey, Entry, Run, SkipReason, Workout } from './types';
import { countsAsWork, workoutDuration, workoutVolume } from './workouts';

/*
 * Rückblick (Woche oder Monat): Quote, Skip-Gründe, Volumen, Trainingszeit, schwerster Satz.
 * Reine Funktionen ohne Datenbank und Oberfläche.
 *
 * „An anderem Tag gemacht“ (Outcome `ignored`) zählt nirgends – als wäre die Einheit nicht geplant.
 */

export interface ReasonCount {
  /** `null` = übersprungen ohne Grund. */
  reason: SkipReason | null;
  label: string;
  count: number;
}

export interface HeaviestSet {
  exercise: string;
  kg: number;
  reps: number | null;
  date: DateKey;
  workoutId: string;
}

export interface WeekReview {
  /** Geplante Einheiten der Woche (ohne „An anderem Tag gemacht“). */
  planned: number;
  done: number;
  /** Übersprungen mit Eintrag, auch Krank/Verletzt. */
  skipped: number;
  /** Davon Krank/Verletzt. */
  excused: number;
  /** Vergangener Tag ohne Eintrag. */
  missed: number;
  /** Heute noch offen oder zukünftig – noch nicht fällig. */
  open: number;
  /** Fällige Einheiten (Basis der Quote): erledigt + übersprungen + verpasst. */
  due: number;
  /** Quote in Prozent (gerundet) über die fälligen Einheiten; `null`, wenn noch nichts fällig ist. */
  percent: number | null;
  reasons: ReasonCount[];
  /** Arbeitsvolumen (kg) der fertigen Krafttrainings. */
  volume: number;
  workouts: number;
  workoutMs: number;
  runs: number;
  runMs: number;
  runKm: number;
  heaviest: HeaviestSet | null;
}

export interface PeriodReviewInput {
  /** Erster und letzter Tag des Zeitraums (beide eingeschlossen). */
  from: DateKey;
  to: DateKey;
  today: DateKey;
  /** Geplante (bekannte) Einheitstyp-IDs eines Tages. */
  plannedFor: (date: DateKey) => readonly string[];
  entries: readonly Entry[];
  workouts: readonly Workout[];
  runs: readonly Run[];
}

/** Reihenfolge der Gründe bei gleicher Anzahl: wie in der Auswahl, „Ohne Grund“ zuletzt. */
function reasonOrder(reason: SkipReason | null): number {
  const i = SKIP_REASONS.findIndex((r) => r.id === reason);
  return i < 0 ? SKIP_REASONS.length : i;
}

/** Ist `next` schwerer als `best`? Mehr kg, dann mehr Wdh; bei Gleichstand bleibt der frühere. */
function heavier(next: { kg: number; reps: number | null }, best: HeaviestSet | null): boolean {
  if (!best) return true;
  if (next.kg !== best.kg) return next.kg > best.kg;
  return (next.reps ?? 0) > (best.reps ?? 0);
}

export type WeekReviewInput = Omit<PeriodReviewInput, 'from' | 'to'> & { monday: DateKey };

/** Rückblick einer Woche (Montag bis Sonntag). */
export function weekReview({ monday, ...rest }: WeekReviewInput): WeekReview {
  return periodReview({ ...rest, from: monday, to: addDays(monday, 6) });
}

/** Rückblick über einen beliebigen Zeitraum, z. B. einen Monat. */
export function periodReview(input: PeriodReviewInput): WeekReview {
  const { from, to, today } = input;
  const inPeriod = (date: DateKey) => date >= from && date <= to;
  const lookup = makeEntryLookup(input.entries);

  // --- Quote und Skip-Gründe -----------------------------------------------------
  let planned = 0;
  let done = 0;
  let skipped = 0;
  let excused = 0;
  let missed = 0;
  let open = 0;
  const reasonMap = new Map<SkipReason | null, number>();
  for (const date of eachDay(from, to)) {
    for (const id of input.plannedFor(date)) {
      const entry = lookup(date, id);
      const outcome = unitOutcome(entry, date, today);
      if (outcome === 'ignored') continue;
      planned += 1;
      if (outcome === 'done') done += 1;
      else if (entry?.status === 'skipped') {
        skipped += 1;
        if (outcome === 'excused') excused += 1;
        const reason = entry.reason ?? null;
        reasonMap.set(reason, (reasonMap.get(reason) ?? 0) + 1);
      } else if (outcome === 'missed') missed += 1;
      else open += 1;
    }
  }
  const due = done + skipped + missed;
  const reasons: ReasonCount[] = [...reasonMap]
    .map(([reason, count]) => ({ reason, label: skipReasonLabel(reason ?? undefined), count }))
    .sort((a, b) => b.count - a.count || reasonOrder(a.reason) - reasonOrder(b.reason));

  // --- Krafttraining: nur fertige Trainings mit Datum in der Woche ---------------
  const workouts = input.workouts
    .filter((w) => w.status === 'done' && inPeriod(w.date))
    .sort((a, b) => (a.date === b.date ? a.startedAt - b.startedAt : a.date < b.date ? -1 : 1));
  let volume = 0;
  let workoutMs = 0;
  let heaviest: HeaviestSet | null = null;
  for (const w of workouts) {
    volume += workoutVolume(w);
    workoutMs += workoutDuration(w, w.endedAt ?? w.startedAt);
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        // Körpergewichtssätze (ohne kg) zählen hier nicht.
        if (!countsAsWork(s) || s.kg === null || s.kg <= 0) continue;
        if (heavier({ kg: s.kg, reps: s.reps }, heaviest)) {
          heaviest = { exercise: ex.name.trim(), kg: s.kg, reps: s.reps, date: w.date, workoutId: w.id };
        }
      }
    }
  }

  // --- Läufe -----------------------------------------------------------------------
  const runs = input.runs.filter((r) => inPeriod(r.date));
  const runKm = runs.reduce((sum, r) => sum + r.distanceKm, 0);
  const runSec = runs.reduce((sum, r) => sum + r.durationSec, 0);

  return {
    planned,
    done,
    skipped,
    excused,
    missed,
    open,
    due,
    percent: due > 0 ? Math.round((done / due) * 100) : null,
    reasons,
    volume: Math.round(volume * 10) / 10,
    workouts: workouts.length,
    workoutMs,
    runs: runs.length,
    runMs: runSec * 1000,
    runKm: Math.round(runKm * 100) / 100,
    heaviest,
  };
}

/** Erledigte Einheiten im Zeitraum (für den Modus ohne Plan). */
export function doneCount(entries: readonly Entry[], from: DateKey, to: DateKey): number {
  return entries.filter((e) => e.status === 'done' && e.date >= from && e.date <= to).length;
}

/** Nichts geplant und nichts trainiert. */
export function isEmptyReview(r: WeekReview): boolean {
  return r.planned === 0 && r.workouts === 0 && r.runs === 0;
}

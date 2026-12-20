import { paceSecPerKm } from './runs';
import type { DateKey, Run, Workout } from './types';
import { bestSet, compareRecordSets, setsByName } from './workouts';
import type { RecordSet } from './workouts';

/*
 * Persönliche Rekorde: werden bei jedem Öffnen aus Trainings und Läufen berechnet, nichts gespeichert.
 * Bei Gleichstand bleibt der frühere Rekord (wer zuerst da war).
 */

export interface ExerciseRecord {
  name: string;
  best: RecordSet;
  date: DateKey;
  workoutId: string;
}

/** Bester Satz je Übung aus allen abgeschlossenen Trainings, alphabetisch. */
export function exerciseRecords(workouts: readonly Workout[]): ExerciseRecord[] {
  const done = workouts.filter((w) => w.status === 'done').sort((a, b) => a.startedAt - b.startedAt);
  const records = new Map<string, ExerciseRecord>();
  for (const w of done) {
    for (const [key, { name, sets }] of setsByName(w.exercises)) {
      const best = bestSet(sets);
      if (!best) continue;
      const old = records.get(key);
      if (!old || compareRecordSets(best, old.best) > 0) records.set(key, { name, best, date: w.date, workoutId: w.id });
    }
  }
  return [...records.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** Läufe ab dieser Distanz zählen für „Schnellste 5 km“. */
export const FIVE_K = 5;

export interface RunRecords {
  /** Schnellste 5 km: aus der Durchschnittspace eines Laufs von mindestens 5 km. */
  fastest5k: { run: Run; seconds: number } | null;
  longest: Run | null;
}

function byTime(a: Run, b: Run): number {
  return a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1;
}

export function runRecords(runs: readonly Run[]): RunRecords {
  let fastest: Run | null = null;
  let longest: Run | null = null;
  for (const r of [...runs].sort(byTime)) {
    if (r.distanceKm >= FIVE_K && r.durationSec > 0 && (!fastest || paceSecPerKm(r) < paceSecPerKm(fastest))) fastest = r;
    if (r.distanceKm > 0 && (!longest || r.distanceKm > longest.distanceKm)) longest = r;
  }
  return {
    fastest5k: fastest ? { run: fastest, seconds: Math.round(paceSecPerKm(fastest) * FIVE_K) } : null,
    longest,
  };
}

/**
 * Welche Lauf-Rekorde hat `run` gebrochen? Verglichen mit allen anderen Läufen.
 * Der erste Lauf überhaupt (bzw. der erste ab 5 km) ist noch kein gebrochener Rekord.
 */
export function brokenRunRecords(run: Run, runs: readonly Run[]): Array<'fastest5k' | 'longest'> {
  const before = runRecords(runs.filter((r) => r.id !== run.id));
  const broken: Array<'fastest5k' | 'longest'> = [];
  if (before.fastest5k && run.distanceKm >= FIVE_K && paceSecPerKm(run) < paceSecPerKm(before.fastest5k.run)) broken.push('fastest5k');
  if (before.longest && run.distanceKm > before.longest.distanceKm) broken.push('longest');
  return broken;
}

/** Ist dieser Satz besser als der bisherige Bestwert der Übung? Ohne bisherigen Wert: nein. */
export function beatsRecord(set: RecordSet, previous: RecordSet | undefined): boolean {
  return previous !== undefined && compareRecordSets(set, previous) > 0;
}

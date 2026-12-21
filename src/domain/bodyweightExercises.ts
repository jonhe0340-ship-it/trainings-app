import type { BodyWeight, DateKey, Workout, WorkoutExercise } from './types';
import { normName } from './workouts';

/*
 * Körpergewichtsübungen (z. B. Klimmzüge, Dips): Je Übungsname einschaltbar.
 * Für 1RM, Höchstgewicht und Rekorde zählt dann Körpergewicht + eingetragenes Zusatzgewicht.
 * Im Training selbst bleibt im kg-Feld nur das Zusatzgewicht stehen.
 *
 * Körpergewicht eines Tages: letzter Eintrag unter Analyse › Körpergewicht bis zu diesem Tag;
 * gibt es davor keinen, der früheste Eintrag; ganz ohne Eintrag 70 kg als Richtwert.
 */

export const DEFAULT_BODY_KG = 70;

/** Gespeicherte Namen (Einstellung) bereinigen: Text, ohne Doppelte. */
export function normalizeBodyweightNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === 'string').map(normName).filter((x) => x !== ''))];
}

export function isBodyweightExercise(names: readonly string[], name: string): boolean {
  const key = normName(name);
  return key !== '' && names.includes(key);
}

/** Name ein- oder ausschalten; liefert die neue Liste. */
export function toggleBodyweightName(names: readonly string[], name: string): string[] {
  const key = normName(name);
  if (key === '') return [...names];
  return names.includes(key) ? names.filter((n) => n !== key) : [...names, key];
}

/** Körpergewicht an einem Tag (siehe oben). */
export function bodyKgAt(weights: readonly BodyWeight[], date: DateKey): number {
  if (weights.length === 0) return DEFAULT_BODY_KG;
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.updatedAt - b.updatedAt));
  let found = sorted[0].kg;
  for (const w of sorted) {
    if (w.date > date) break;
    found = w.kg;
  }
  return found;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function effectiveExercise(ex: WorkoutExercise, bodyKg: number): WorkoutExercise {
  return {
    ...ex,
    // Nur Sätze mit Wiederholungen bekommen das Körpergewicht dazu; leere Sätze bleiben leer.
    sets: ex.sets.map((s) => (s.reps !== null && s.reps > 0 ? { ...s, kg: round1(bodyKg + (s.kg ?? 0)) } : s)),
  };
}

/** Training mit Körpergewicht in den markierten Übungen – nur zum Rechnen, nie speichern. */
export function effectiveWorkout(w: Workout, names: readonly string[], weights: readonly BodyWeight[]): Workout {
  if (names.length === 0 || !w.exercises.some((e) => isBodyweightExercise(names, e.name))) return w;
  const bodyKg = bodyKgAt(weights, w.date);
  return { ...w, exercises: w.exercises.map((e) => (isBodyweightExercise(names, e.name) ? effectiveExercise(e, bodyKg) : e)) };
}

export function effectiveWorkouts(list: readonly Workout[], names: readonly string[], weights: readonly BodyWeight[]): Workout[] {
  return list.map((w) => effectiveWorkout(w, names, weights));
}

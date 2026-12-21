import type { BodyWeight, DateKey } from './types';
import { normName } from './workouts';

/*
 * Körpergewichtsübungen (z. B. Klimmzüge, Dips): Je Übungsname einschaltbar.
 * Das kg-Feld ist dann das Zusatzgewicht. Höchstgewicht, Volumen und Rekorde zählen nur das Zusatzgewicht;
 * nur das geschätzte 1RM rechnet mit Körpergewicht + Zusatz und zieht das Körpergewicht danach ab
 * (siehe `bodyweight1RM` in analysis.ts).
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

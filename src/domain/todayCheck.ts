import type { DayNote, Entry } from './types';

/*
 * Tages-Checkliste auf „Heute“ und Befindens-Wert (1–100). Reine Logik ohne UI.
 */

/** Befinden gilt als eingetragen, wenn Schlaf, Stimmung und Energie da sind. */
export function wellbeingDone(note: DayNote | undefined): boolean {
  return note?.sleepHours !== undefined && note.mood !== undefined && note.energy !== undefined;
}

/**
 * Training gilt als eingetragen, sobald es für heute irgendeinen Eintrag gibt
 * (erledigt oder übersprungen) oder der Tag als krank/verletzt markiert ist.
 */
export function trainingDone(todayEntries: readonly Entry[], note: DayNote | undefined): boolean {
  return todayEntries.length > 0 || note?.sick !== undefined;
}

/** Schlaf-Anteil 0–1: 7–9 h ideal, darunter bis 3 h auf 0, darüber bis 12 h auf 0,5. */
export function sleepFactor(hours: number): number {
  if (hours >= 7 && hours <= 9) return 1;
  if (hours < 7) return Math.max(0, (hours - 3) / 4);
  return Math.max(0.5, 1 - ((hours - 9) / 3) * 0.5);
}

/** Gewichte des Befindens-Werts. */
export const SCORE_WEIGHTS = { mood: 0.4, energy: 0.35, sleep: 0.25 } as const;

/**
 * Befindens-Wert 1–100 (100 = super, 1 = richtig schlecht); `null`, solange etwas fehlt.
 * Stimmung und Energie (1–5) zählen linear, Schlaf über `sleepFactor`.
 */
export function wellbeingScore(note: DayNote | undefined): number | null {
  if (!note || !wellbeingDone(note)) return null;
  const part = (r: number) => (r - 1) / 4;
  const w =
    SCORE_WEIGHTS.mood * part(note.mood!) + SCORE_WEIGHTS.energy * part(note.energy!) + SCORE_WEIGHTS.sleep * sleepFactor(note.sleepHours!);
  return Math.round(1 + 99 * w);
}

/** Einordnung für die Farbe: gut ab 70, mittel ab 40, sonst schlecht. */
export function scoreLevel(score: number): 'gut' | 'mittel' | 'schlecht' {
  return score >= 70 ? 'gut' : score >= 40 ? 'mittel' : 'schlecht';
}

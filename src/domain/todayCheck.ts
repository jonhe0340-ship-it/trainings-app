import type { DayNote, Entry } from './types';

/*
 * Tages-Checkliste auf „Heute“ und Befindens-Wert (1–100). Reine Logik ohne UI.
 */

/** Befinden gilt als eingetragen, wenn Schlaf, Stimmung und Energie da sind. */
export function wellbeingDone(note: DayNote | undefined): boolean {
  return note?.sleepHours !== undefined && note.mood !== undefined && note.energy !== undefined;
}

/**
 * Training gilt als eingetragen, sobald jede geplante Einheit von heute einen Eintrag hat (erledigt oder
 * übersprungen) oder der Tag als krank/verletzt markiert ist. Ohne Geplantes reicht irgendein Eintrag.
 */
export function trainingDone(todayEntries: readonly Entry[], note: DayNote | undefined, plannedIds: readonly string[] = []): boolean {
  if (note?.sick !== undefined) return true;
  return todayEntries.length > 0 && plannedIds.every((id) => todayEntries.some((e) => e.unitTypeId === id));
}

/**
 * Schlaf-Anteil 0–1: 8–10 h perfekt.
 * Weniger zieht deutlich ab (je Stunde 0,25, ab 4 h und weniger 0),
 * mehr nur leicht (je Stunde 0,1, mindestens 0,6) – 11 h sind also besser als 7 h.
 */
export function sleepFactor(hours: number): number {
  if (hours >= 8 && hours <= 10) return 1;
  if (hours < 8) return Math.max(0, (hours - 4) / 4);
  return Math.max(0.6, 1 - (hours - 10) * 0.1);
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

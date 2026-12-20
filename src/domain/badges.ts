import { keyToUtc } from './dates';
import type { PlanResolver } from './plan';
import { makeEntryLookup } from './outcomes';
import { computeStreaks } from './streaks';
import type { DateKey, Entry, Workout } from './types';
import { workoutVolume } from './workouts';

/*
 * Erfolge (Badges): reine Funktionen. Nichts wird gespeichert – alles wird bei jedem Aufruf
 * aus den Daten berechnet. Wird ein Training oder Eintrag gelöscht, passen sich die Erfolge an.
 *
 * Vier Kategorien mit steigenden Stufen. Das Datum einer Stufe ist der Tag, an dem der
 * chronologisch aufsummierte Wert die Schwelle zum ersten Mal erreicht hat.
 */

export type BadgeCategory = 'einheiten' | 'streak' | 'trainings' | 'volumen';

/** Schwellen je Kategorie (Volumen in kg). Für Anfänger gut erreichbar, dann steigend. */
export const BADGE_THRESHOLDS: Readonly<Record<BadgeCategory, readonly number[]>> = {
  einheiten: [1, 10, 25, 50, 100, 250, 500],
  streak: [3, 7, 14, 30, 60, 100],
  trainings: [1, 5, 10, 25, 50, 100, 200],
  volumen: [1_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000],
};

export const BADGE_ORDER: readonly BadgeCategory[] = ['einheiten', 'streak', 'trainings', 'volumen'];

export interface BadgeTier {
  threshold: number;
  /** Tag der Erreichung; `null` = noch nicht erreicht. */
  reachedOn: DateKey | null;
}

export interface BadgeTrack {
  category: BadgeCategory;
  /** Aktueller Wert (Anzahl, Rekordtage bzw. kg). */
  value: number;
  tiers: BadgeTier[];
  /** Nächste nicht erreichte Stufe; `null` = alle erreicht. */
  next: number | null;
  /** Untere Grenze des aktuellen Abschnitts (letzte erreichte Stufe oder 0) – für den Fortschrittsbalken. */
  previous: number;
}

export interface BadgeReport {
  tracks: BadgeTrack[];
  reached: number;
  total: number;
}

/** Ein Messpunkt: Wert (nie fallend) nach diesem Tag. */
export interface Checkpoint {
  date: DateKey;
  value: number;
}

/** Stufen aus chronologischen Messpunkten. Mehrere Stufen am selben Tag bekommen dasselbe Datum. */
export function buildTrack(category: BadgeCategory, points: readonly Checkpoint[], value: number): BadgeTrack {
  const tiers = BADGE_THRESHOLDS[category].map((threshold) => ({
    threshold,
    reachedOn: points.find((p) => p.value >= threshold)?.date ?? null,
  }));
  const open = tiers.find((t) => t.reachedOn === null);
  const done = tiers.filter((t) => t.reachedOn !== null);
  return {
    category,
    value,
    tiers,
    next: open ? open.threshold : null,
    previous: done.length > 0 ? done[done.length - 1].threshold : 0,
  };
}

/** Kumuliert Ereignisse (Tag, Menge) chronologisch zu Messpunkten. */
export function accumulate(events: ReadonlyArray<{ date: DateKey; amount: number }>): Checkpoint[] {
  const sorted = [...events].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const out: Checkpoint[] = [];
  let sum = 0;
  for (const e of sorted) {
    sum = Math.round((sum + e.amount) * 10) / 10;
    out.push({ date: e.date, value: sum });
  }
  return out;
}

export interface BadgeInput {
  today: DateKey;
  streakStart: DateKey;
  planned: PlanResolver;
  /** Tage ohne Wochenplan: Tages-Streak pausiert. */
  paused?: (day: DateKey) => boolean;
  entries: readonly Entry[];
  workouts: readonly Workout[];
}

export function computeBadges(input: BadgeInput): BadgeReport {
  const { today, streakStart, planned, entries } = input;

  // Einheiten: nur abgehakte Einträge (übersprungene, auch „An anderem Tag gemacht“, zählen nicht).
  const doneEntries = accumulate(entries.filter((e) => e.status === 'done').map((e) => ({ date: e.date, amount: 1 })));

  // Streaks: Tage, an denen der Rekord „Alles erledigt“ gestiegen ist.
  const recordDays: Checkpoint[] = [];
  const streaks = computeStreaks({
    today,
    start: streakStart,
    planned,
    paused: input.paused,
    entry: makeEntryLookup(entries),
    onAllRecord: (date, record) => recordDays.push({ date, value: record }),
  });

  // Trainings und Volumen: nur fertige Krafttrainings.
  const workouts = input.workouts.filter((w) => w.status === 'done');
  const trainings = accumulate(workouts.map((w) => ({ date: w.date, amount: 1 })));
  const volume = accumulate(workouts.map((w) => ({ date: w.date, amount: workoutVolume(w) })));

  const last = (p: Checkpoint[]) => (p.length > 0 ? p[p.length - 1].value : 0);
  const tracks = [
    buildTrack('einheiten', doneEntries, last(doneEntries)),
    buildTrack('streak', recordDays, streaks.all.record),
    buildTrack('trainings', trainings, last(trainings)),
    buildTrack('volumen', volume, last(volume)),
  ];
  const all = tracks.flatMap((t) => t.tiers);
  return { tracks, reached: all.filter((t) => t.reachedOn !== null).length, total: all.length };
}

// --- Texte ----------------------------------------------------------------------

const fmtInt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const fmtTonnes = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const fmtFullDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** „17. Dezember 2026“ */
export function formatFullDate(key: DateKey): string {
  return fmtFullDate.format(keyToUtc(key));
}

/**
 * Volumen als Tonnen („10 t“, „2,4 t“), unter 1 t in kg („420 kg“).
 * Abgerundet, damit nie „5 t“ dasteht, solange 5 t noch nicht erreicht sind.
 */
export function formatTonnes(kg: number): string {
  if (kg < 1000) return `${fmtInt.format(Math.floor(kg))} kg`;
  return `${fmtTonnes.format(Math.floor(kg / 100) / 10)} t`;
}

/** Fehlende Menge, aufgerundet („noch 0,1 t“ statt „noch 0 t“). */
function formatTonnesUp(kg: number): string {
  if (kg < 1000) return `${fmtInt.format(Math.ceil(kg))} kg`;
  return `${fmtTonnes.format(Math.ceil(kg / 100) / 10)} t`;
}

function plural(n: number, one: string, many: string): string {
  return `${fmtInt.format(n)} ${n === 1 ? one : many}`;
}

export const BADGE_TITLES: Readonly<Record<BadgeCategory, string>> = {
  einheiten: 'Einheiten',
  streak: 'Streak „Alles erledigt“',
  trainings: 'Trainings',
  volumen: 'Gesamtvolumen',
};

/** Kurzer Wert auf dem Abzeichen: „25“, „7“, „10 t“. */
export function tierShort(category: BadgeCategory, threshold: number): string {
  return category === 'volumen' ? formatTonnes(threshold) : fmtInt.format(threshold);
}

/** Einheit unter dem Wert auf dem Abzeichen. */
export function tierUnit(category: BadgeCategory, threshold: number): string {
  switch (category) {
    case 'einheiten':
      return threshold === 1 ? 'Einheit' : 'Einheiten';
    case 'streak':
      return threshold === 1 ? 'Tag' : 'Tage';
    case 'trainings':
      return threshold === 1 ? 'Training' : 'Trainings';
    case 'volumen':
      return 'Volumen';
  }
}

/** Vollständiger Name einer Stufe: „25 Einheiten“, „7 Tage alles erledigt“, „10 t Gesamtvolumen“. */
export function tierName(category: BadgeCategory, threshold: number): string {
  switch (category) {
    case 'einheiten':
      return plural(threshold, 'Einheit', 'Einheiten');
    case 'streak':
      return `${plural(threshold, 'Tag', 'Tage')} alles erledigt`;
    case 'trainings':
      return plural(threshold, 'Training', 'Trainings');
    case 'volumen':
      return `${formatTonnes(threshold)} Gesamtvolumen`;
  }
}

/** Bedienhilfe-Text: „25 Einheiten – erreicht am 17. Dezember 2026“. */
export function tierAriaLabel(category: BadgeCategory, tier: BadgeTier): string {
  const name = tierName(category, tier.threshold);
  return tier.reachedOn ? `${name} – erreicht am ${formatFullDate(tier.reachedOn)}` : `${name} – noch nicht erreicht`;
}

/** Aktueller Wert als Satz: „42 Einheiten erledigt“. */
export function valueText(category: BadgeCategory, value: number): string {
  switch (category) {
    case 'einheiten':
      return `${plural(value, 'Einheit', 'Einheiten')} erledigt`;
    case 'streak':
      return `Rekord: ${plural(value, 'Tag', 'Tage')} alles erledigt`;
    case 'trainings':
      return `${plural(value, 'Training', 'Trainings')} beendet`;
    case 'volumen':
      return `${formatTonnes(value)} bewegt`;
  }
}

/** Fortschritt zur nächsten Stufe: „noch 8 bis 50“ bzw. „noch 2,4 t bis 5 t“. */
export function progressText(track: BadgeTrack): string {
  if (track.next === null) return 'Alle Stufen erreicht';
  const rest = track.next - track.value;
  // Noch gar nichts erreicht: „noch 3 bis 3“ wäre doppelt
  if (track.value <= 0) {
    return `Erste Stufe: ${track.category === 'volumen' ? formatTonnes(track.next) : fmtInt.format(track.next)}`;
  }
  if (track.category === 'volumen') return `noch ${formatTonnesUp(rest)} bis ${formatTonnes(track.next)}`;
  return `noch ${fmtInt.format(rest)} bis ${fmtInt.format(track.next)}`;
}

/** Anteil 0–1 im Abschnitt zwischen letzter erreichter und nächster Stufe. */
export function progressRatio(track: BadgeTrack): number {
  if (track.next === null) return 1;
  const span = track.next - track.previous;
  return Math.min(1, Math.max(0, (track.value - track.previous) / span));
}

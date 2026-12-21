import { addDays, diffDays, startOfWeek } from './dates';
import { formatKg } from './templates';
import type { DateKey, Workout, WorkoutSet } from './types';
import { countsAsWork, epley1RM, formatSet, normName, setsByName, workoutDuration, workoutVolume } from './workouts';

/*
 * Auswertungen fürs Krafttraining: Verlauf je Übung, Rekorde, Wochenvolumen, Hinweise.
 * Grundlage sind nur abgeschlossene Trainings und abgehakte Arbeitssätze (keine Aufwärmsätze).
 * Körpergewichtsübungen (kein Gewicht oder 0 kg) werden nach Wiederholungen bewertet.
 */

// --- Zeiträume ------------------------------------------------------------------

export type Period = '4w' | '3m' | '1j' | 'alles';

export const PERIODS: ReadonlyArray<{ value: Period; label: string }> = [
  { value: '4w', label: '4 Wochen' },
  { value: '3m', label: '3 Monate' },
  { value: '1j', label: '1 Jahr' },
  { value: 'alles', label: 'Alles' },
];

/** Erster Tag des Zeitraums (einschließlich) oder `null` für „Alles“. */
export function periodStart(period: Period, today: DateKey): DateKey | null {
  switch (period) {
    case '4w':
      return addDays(today, -27);
    case '3m':
      return shiftMonths(today, -3);
    case '1j':
      return shiftMonths(today, -12);
    default:
      return null;
  }
}

/**
 * Monate zurück und dann +1 Tag, damit der Zeitraum genau „3 Monate einschließlich heute“ umfasst
 * (19.12. → ab 20.09.). Ein fehlender Tag (31. Feb.) wird vorher zum Monatsletzten.
 */
function shiftMonths(key: DateKey, months: number): DateKey {
  const [y, m, d] = key.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const day = Math.min(d, last);
  const k = `${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return addDays(k, 1);
}

// --- Verlauf je Übung -----------------------------------------------------------

/** Werte einer Übung in einem Training. */
export interface ExerciseSession {
  workoutId: string;
  date: DateKey;
  startedAt: number;
  /** Schwerstes Gewicht eines Arbeitssatzes; `null` bei reiner Körpergewichtsübung. */
  maxKg: number | null;
  /** Wiederholungen beim schwersten Gewicht (beste davon). */
  repsAtMax: number | null;
  best1RM: number | null;
  volume: number;
  /** Meiste Wiederholungen in einem Arbeitssatz. */
  bestReps: number | null;
  /** Arbeitssätze in Reihenfolge, für Hinweise. */
  sets: WorkoutSet[];
}

export interface ExerciseHistory {
  key: string;
  /** Anzeigename (Schreibweise aus dem neuesten Training). */
  name: string;
  /** Ohne Gewicht trainiert → Bewertung nach Wiederholungen. */
  bodyweight: boolean;
  /** Als Körpergewichtsübung markiert: 1RM rechnet mit Körpergewicht, angezeigt wird nur das Zusatzgewicht. */
  withBodyKg: boolean;
  /** Älteste zuerst. */
  sessions: ExerciseSession[];
}

const hasKg = (s: WorkoutSet) => s.kg !== null && s.kg > 0;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * 1RM einer Körpergewichtsübung als Zusatzgewicht: mit der ganzen bewegten Last rechnen
 * (Körpergewicht + Zusatz), danach das Körpergewicht wieder abziehen.
 * Beispiel: 70 kg + 7,5 kg × 9 → 77,5 × 1,3 = 100,8 → 1RM +30,8 kg.
 */
export function bodyweight1RM(bodyKg: number, extraKg: number, reps: number): number {
  return round1(Math.max(0, epley1RM(bodyKg + extraKg, reps) - bodyKg));
}

/** `bodyKg`: Körpergewicht an diesem Tag, wenn die Übung als Körpergewichtsübung markiert ist. */
function sessionOf(w: Workout, sets: readonly WorkoutSet[], bodyKg: number | null): ExerciseSession | null {
  const work = sets.filter(countsAsWork).filter((s) => s.reps !== null && s.reps > 0);
  if (work.length === 0) return null;
  let maxKg: number | null = null;
  let repsAtMax: number | null = null;
  let best1RM: number | null = null;
  let bestReps: number | null = null;
  let volume = 0;
  for (const s of work) {
    const reps = s.reps as number;
    bestReps = Math.max(bestReps ?? 0, reps);
    if (bodyKg !== null) best1RM = Math.max(best1RM ?? 0, bodyweight1RM(bodyKg, s.kg ?? 0, reps));
    if (!hasKg(s)) continue;
    const kg = s.kg as number;
    volume += kg * reps;
    if (bodyKg === null) best1RM = Math.max(best1RM ?? 0, epley1RM(kg, reps));
    if (maxKg === null || kg > maxKg) {
      maxKg = kg;
      repsAtMax = reps;
    } else if (kg === maxKg) {
      repsAtMax = Math.max(repsAtMax ?? 0, reps);
    }
  }
  return { workoutId: w.id, date: w.date, startedAt: w.startedAt, maxKg, repsAtMax, best1RM, volume: round1(volume), bestReps, sets: work };
}

/**
 * Verlauf aller Übungen aus abgeschlossenen Trainings, alphabetisch sortiert.
 * `bodyKgFor`: Körpergewicht für markierte Körpergewichtsübungen (Name normalisiert, Tag), sonst `null`.
 */
export function exerciseHistories(
  workouts: readonly Workout[],
  bodyKgFor: (key: string, date: DateKey) => number | null = () => null,
): ExerciseHistory[] {
  const done = workouts.filter((w) => w.status === 'done').sort((a, b) => a.startedAt - b.startedAt);
  const map = new Map<string, ExerciseHistory>();
  for (const w of done) {
    for (const [key, { name, sets }] of setsByName(w.exercises)) {
      const bodyKg = bodyKgFor(key, w.date);
      const session = sessionOf(w, sets, bodyKg);
      if (!session) continue;
      const h = map.get(key) ?? { key, name, bodyweight: true, withBodyKg: bodyKg !== null, sessions: [] };
      h.name = name;
      h.sessions.push(session);
      if (session.maxKg !== null) h.bodyweight = false;
      map.set(key, h);
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'de-DE'));
}

export function findHistory(histories: readonly ExerciseHistory[], name: string): ExerciseHistory | undefined {
  const key = normName(name);
  return histories.find((h) => h.key === key);
}

export type Metric = 'kg' | '1rm' | 'volumen' | 'wdh';

export const METRIC_LABELS: Record<Metric, string> = {
  kg: 'Max-Gewicht',
  '1rm': '1RM',
  volumen: 'Volumen',
  wdh: 'Wdh',
};

/** Sinnvolle Kennzahlen einer Übung: Körpergewicht nur nach Wiederholungen. */
export function metricsFor(h: ExerciseHistory): Metric[] {
  if (h.withBodyKg) return h.bodyweight ? ['1rm', 'wdh'] : ['kg', '1rm', 'volumen', 'wdh'];
  return h.bodyweight ? ['wdh'] : ['kg', '1rm', 'volumen', 'wdh'];
}

export function metricValue(s: ExerciseSession, metric: Metric): number | null {
  switch (metric) {
    case 'kg':
      return s.maxKg;
    case '1rm':
      return s.best1RM;
    case 'volumen':
      return s.volume > 0 ? s.volume : null;
    case 'wdh':
      return s.bestReps;
  }
}

export function formatMetric(value: number, metric: Metric): string {
  if (metric === 'wdh') return `${value} Wdh`;
  if (metric === 'volumen') return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(value)} kg`;
  return `${formatKg(value)} kg`;
}

export interface SeriesPoint {
  date: DateKey;
  startedAt: number;
  value: number;
}

/** Werte einer Kennzahl ab `from` (einschließlich; `null` = alles), älteste zuerst. */
export function metricSeries(h: ExerciseHistory, metric: Metric, from: DateKey | null): SeriesPoint[] {
  return h.sessions.flatMap((s) => {
    if (from !== null && s.date < from) return [];
    const value = metricValue(s, metric);
    return value === null ? [] : [{ date: s.date, startedAt: s.startedAt, value }];
  });
}

// --- Persönliche Rekorde ---------------------------------------------------------

export interface PersonalRecord {
  exercise: string;
  kind: 'kg' | '1rm' | 'wdh';
  value: number;
  /** Tag, an dem der Rekord zuerst erreicht wurde. */
  date: DateKey;
  /** Zusatz, z. B. der Satz: „60 × 5“. */
  detail?: string;
}

/** Bestwert einer Kennzahl und der erste Tag, an dem er erreicht wurde. */
function bestOf(h: ExerciseHistory, pick: (s: ExerciseSession) => number | null): { value: number; session: ExerciseSession } | null {
  let best: { value: number; session: ExerciseSession } | null = null;
  for (const s of h.sessions) {
    const v = pick(s);
    if (v !== null && (best === null || v > best.value)) best = { value: v, session: s };
  }
  return best;
}

/** Rekorde einer Übung: mit Gewicht Max-Gewicht und 1RM, mit Körpergewicht die meisten Wiederholungen. */
export function recordsOf(h: ExerciseHistory): PersonalRecord[] {
  if (h.bodyweight) {
    const reps = bestOf(h, (s) => s.bestReps);
    return reps ? [{ exercise: h.name, kind: 'wdh', value: reps.value, date: reps.session.date }] : [];
  }
  const out: PersonalRecord[] = [];
  const kg = bestOf(h, (s) => s.maxKg);
  if (kg) {
    out.push({
      exercise: h.name,
      kind: 'kg',
      value: kg.value,
      date: kg.session.date,
      detail: formatSet({ kg: kg.value, reps: kg.session.repsAtMax }),
    });
  }
  const orm = bestOf(h, (s) => s.best1RM);
  if (orm) out.push({ exercise: h.name, kind: '1rm', value: orm.value, date: orm.session.date });
  return out;
}

export function describePersonalRecord(r: PersonalRecord): string {
  if (r.kind === 'wdh') return `${r.value} Wdh`;
  if (r.kind === '1rm') return `${formatKg(r.value)} kg (1RM geschätzt)`;
  // „60 kg × 5“: Gewicht mit den Wiederholungen dieses Satzes (detail ist „60 × 5“)
  return r.detail?.includes(' × ') ? r.detail.replace(' × ', ' kg × ') : `${formatKg(r.value)} kg`;
}

// --- Wochenvolumen und Häufigkeit ---------------------------------------------------

export interface WeekStats {
  monday: DateKey;
  volume: number;
  trainings: number;
  durationMs: number;
}

/** Volumen, Anzahl Trainings und Trainingszeit je Woche, die letzten `weeks` Wochen, älteste zuerst. */
export function weeklyStats(workouts: readonly Workout[], today: DateKey, weeks: number): WeekStats[] {
  const last = startOfWeek(today);
  const out: WeekStats[] = [];
  for (let i = weeks - 1; i >= 0; i--) out.push({ monday: addDays(last, -7 * i), volume: 0, trainings: 0, durationMs: 0 });
  const index = new Map(out.map((w, i) => [w.monday, i]));
  for (const w of workouts) {
    if (w.status !== 'done') continue;
    const i = index.get(startOfWeek(w.date));
    if (i === undefined) continue;
    out[i].volume = round1(out[i].volume + workoutVolume(w));
    out[i].trainings += 1;
    out[i].durationMs += workoutDuration(w, w.endedAt ?? w.startedAt);
  }
  return out;
}

/** Durchschnittliche Trainings pro Woche über die gegebenen Wochen (eine Nachkommastelle). */
export function averagePerWeek(weeks: readonly WeekStats[]): number {
  if (weeks.length === 0) return 0;
  return round1(weeks.reduce((sum, w) => sum + w.trainings, 0) / weeks.length);
}

// --- Hinweise zu Progression und Stagnation -------------------------------------------

export const PROGRESSION_REPS = 10;
/** Hinweise nur für Übungen, die in diesem Zeitraum (Tage) zuletzt trainiert wurden. */
export const HINT_MAX_AGE_DAYS = 42;

export interface Hint {
  exercise: string;
  kind: 'erhoehen' | 'stagnation';
  text: string;
}

/** Alle Arbeitssätze beim schwersten Gewicht haben mindestens `PROGRESSION_REPS` Wiederholungen. */
function allTopSetsReach(s: ExerciseSession): boolean {
  if (s.maxKg === null) return false;
  const top = s.sets.filter((x) => x.kg === s.maxKg);
  return top.length > 0 && top.every((x) => (x.reps ?? 0) >= PROGRESSION_REPS);
}

/** Bester Satz als Vergleichswert: Gewicht × Wdh bzw. nur Wdh. */
function topSetKey(s: ExerciseSession, bodyweight: boolean): string {
  return bodyweight ? `w${s.bestReps}` : `${s.maxKg}x${s.repsAtMax}`;
}

/**
 * Hinweise je Übung:
 * - Gewicht erhöhen: in den letzten zwei Trainings mit demselben Höchstgewicht jeweils alle Sätze
 *   bei diesem Gewicht mit ≥ 10 Wiederholungen geschafft.
 * - Stagnation: dreimal hintereinander genau derselbe beste Satz (bei Körpergewicht dieselbe Wdh-Zahl).
 */
export function trainingHints(histories: readonly ExerciseHistory[], today: DateKey): Hint[] {
  const hints: Hint[] = [];
  for (const h of histories) {
    const s = h.sessions;
    const last = s[s.length - 1];
    if (!last || diffDays(last.date, today) > HINT_MAX_AGE_DAYS) continue;
    const prev = s[s.length - 2];
    if (!h.bodyweight && prev && last.maxKg === prev.maxKg && allTopSetsReach(last) && allTopSetsReach(prev)) {
      hints.push({
        exercise: h.name,
        kind: 'erhoehen',
        text: `Zweimal alle Sätze mit ${formatKg(last.maxKg)} kg und mindestens ${PROGRESSION_REPS} Wdh – Zeit, das Gewicht zu erhöhen.`,
      });
      continue;
    }
    const third = s[s.length - 3];
    if (third && prev && topSetKey(last, h.bodyweight) === topSetKey(prev, h.bodyweight) && topSetKey(prev, h.bodyweight) === topSetKey(third, h.bodyweight)) {
      const value = h.bodyweight ? `${last.bestReps} Wdh` : formatSet({ kg: last.maxKg, reps: last.repsAtMax });
      hints.push({
        exercise: h.name,
        kind: 'stagnation',
        text: `Dreimal derselbe beste Satz (${value}) – versuch beim nächsten Mal eine Wiederholung mehr.`,
      });
    }
  }
  return hints;
}

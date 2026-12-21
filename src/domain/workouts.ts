import { calendarDaysBetween, isDateKey } from './dates';
import { MAX_KG, MAX_REPS, formatKg } from './templates';
import type { DateKey, RestState, Template, TemplateSet, Workout, WorkoutExercise, WorkoutSet } from './types';

/*
 * Krafttraining: Vorbefüllen vom letzten Mal, Volumen, Rekorde, Pausen-Timer.
 * Reine Funktionen ohne Datenbank und Oberfläche.
 *
 * Grundregel: Ein Satz zählt nur, wenn er abgehakt ist. Aufwärmsätze zählen nie für
 * Volumen, Rekorde und 1RM.
 */

export const REST_STEP = 15;
export const MIN_REST = 15;
export const MAX_REST = 600;

/** Übungen gelten als gleich, wenn der Name ohne Groß/Klein und Leerzeichen am Rand übereinstimmt. */
export function normName(name: string): string {
  return name.trim().toLocaleLowerCase('de-DE');
}

export function countsAsWork(s: WorkoutSet): boolean {
  return s.done && !s.warmup;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Volumen einer Übung: kg × Wiederholungen der abgehakten Arbeitssätze. */
export function exerciseWorkVolume(ex: WorkoutExercise): number {
  return round1(ex.sets.filter(countsAsWork).reduce((sum, s) => sum + (s.kg ?? 0) * (s.reps ?? 0), 0));
}

export function workoutVolume(w: Workout): number {
  return round1(w.exercises.reduce((sum, ex) => sum + exerciseWorkVolume(ex), 0));
}

export function setCounts(w: Workout): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const ex of w.exercises) {
    for (const s of ex.sets) {
      total += 1;
      if (s.done) done += 1;
    }
  }
  return { done, total };
}

/** Geschätztes Maximalgewicht für eine Wiederholung (Epley). Bei genau 1 Wdh das Gewicht selbst. */
export function epley1RM(kg: number, reps: number): number {
  if (kg <= 0 || reps <= 0) return 0;
  return round1(reps === 1 ? kg : kg * (1 + reps / 30));
}

const isBodyweight = (s: WorkoutSet) => s.kg === null || s.kg === 0;

export interface ExerciseBest {
  /** Schwerster Arbeitssatz (nur Sätze mit Gewicht). */
  maxKg: number | null;
  best1RM: number | null;
  /** Meiste Wiederholungen in einem Satz ohne Zusatzgewicht (Körpergewicht). */
  maxReps: number | null;
}

/** Bestwerte aus abgehakten Arbeitssätzen; `null`, wenn kein Satz zählt. */
export function exerciseBest(sets: readonly WorkoutSet[]): ExerciseBest | null {
  const work = sets.filter(countsAsWork);
  if (work.length === 0) return null;
  let maxKg: number | null = null;
  let best1RM: number | null = null;
  let maxReps: number | null = null;
  for (const s of work) {
    if (isBodyweight(s)) {
      if (s.reps !== null && s.reps > 0) maxReps = Math.max(maxReps ?? 0, s.reps);
    } else {
      maxKg = Math.max(maxKg ?? 0, s.kg as number);
      if (s.reps !== null && s.reps > 0) best1RM = Math.max(best1RM ?? 0, epley1RM(s.kg as number, s.reps));
    }
  }
  return { maxKg, best1RM, maxReps };
}

/** Alle Sätze je Übungsname (eine Übung kann in einem Training doppelt vorkommen). */
export function setsByName(exercises: readonly WorkoutExercise[]): Map<string, { name: string; sets: WorkoutSet[] }> {
  const map = new Map<string, { name: string; sets: WorkoutSet[] }>();
  for (const ex of exercises) {
    const key = normName(ex.name);
    if (!key) continue;
    const entry = map.get(key) ?? { name: ex.name.trim(), sets: [] };
    entry.sets.push(...ex.sets);
    map.set(key, entry);
  }
  return map;
}

/** Abgeschlossene Trainings vor `before`, neueste zuerst. */
function doneBefore(history: readonly Workout[], before: number, excludeId?: string): Workout[] {
  return history
    .filter((w) => w.status === 'done' && w.id !== excludeId && w.startedAt < before)
    .sort((a, b) => b.startedAt - a.startedAt);
}

/** Ein Satz als Rekordwert: Gewicht (Körpergewicht = 0) und Wiederholungen. */
export interface RecordSet {
  kg: number;
  reps: number;
}

/**
 * Rekord-Regel: Das Gewicht geht vor. Erst bei gleichem Gewicht entscheiden die Wiederholungen.
 * Positiv, wenn `a` besser ist als `b`.
 */
export function compareRecordSets(a: RecordSet, b: RecordSet): number {
  return a.kg !== b.kg ? a.kg - b.kg : a.reps - b.reps;
}

/** Bester abgehakter Arbeitssatz (ohne Aufwärmsätze); `null`, wenn keiner zählt. */
export function bestSet(sets: readonly WorkoutSet[]): RecordSet | null {
  let best: RecordSet | null = null;
  for (const s of sets) {
    if (!countsAsWork(s)) continue;
    const candidate = { kg: s.kg ?? 0, reps: s.reps ?? 0 };
    if (candidate.kg <= 0 && candidate.reps <= 0) continue;
    if (!best || compareRecordSets(candidate, best) > 0) best = candidate;
  }
  return best;
}

/** „65 kg × 5“ bzw. bei Körpergewicht „15 Wdh“. */
export function formatRecordSet(s: RecordSet): string {
  if (s.kg > 0) return s.reps > 0 ? `${formatKg(s.kg)} kg × ${s.reps}` : `${formatKg(s.kg)} kg`;
  return `${s.reps} Wdh`;
}

export interface WorkoutRecord {
  exercise: string;
  value: RecordSet;
  previous: RecordSet;
}

/**
 * Neue persönliche Rekorde dieses Trainings im Vergleich zu allen früheren Trainings.
 * Beim ersten Mal gibt es keinen Rekord (nichts zum Vergleichen).
 */
export function findRecords(workout: Workout, history: readonly Workout[]): WorkoutRecord[] {
  const earlier = doneBefore(history, workout.startedAt, workout.id);
  const previous = new Map<string, WorkoutSet[]>();
  for (const w of earlier) {
    for (const [key, { sets }] of setsByName(w.exercises)) previous.set(key, [...(previous.get(key) ?? []), ...sets]);
  }
  const records: WorkoutRecord[] = [];
  for (const [key, { name, sets }] of setsByName(workout.exercises)) {
    const now = bestSet(sets);
    const before = bestSet(previous.get(key) ?? []);
    if (now && before && compareRecordSets(now, before) > 0) records.push({ exercise: name, value: now, previous: before });
  }
  return records;
}

export function describeRecord(r: WorkoutRecord): string {
  return `${formatRecordSet(r.value)} (vorher ${formatRecordSet(r.previous)})`;
}

/** Bisheriger Bestwert je Übung aus allen abgeschlossenen Trainings außer `excludeId`. */
export function previousBests(history: readonly Workout[], excludeId: string): Map<string, RecordSet> {
  const bests = new Map<string, RecordSet>();
  for (const w of history) {
    if (w.status !== 'done' || w.id === excludeId) continue;
    for (const [key, { sets }] of setsByName(w.exercises)) {
      const best = bestSet(sets);
      const old = bests.get(key);
      if (best && (!old || compareRecordSets(best, old) > 0)) bests.set(key, best);
    }
  }
  return bests;
}

// --- Letztes Mal ---------------------------------------------------------------

export interface LastPerformance {
  workoutId: string;
  date: DateKey;
  /** Nur die abgehakten Sätze, in ihrer Reihenfolge. */
  sets: WorkoutSet[];
}

/** Wann und wie diese Übung zuletzt gemacht wurde (vor `before`). */
export function lastPerformance(
  name: string,
  history: readonly Workout[],
  before: number,
  excludeId?: string,
): LastPerformance | null {
  const key = normName(name);
  if (!key) return null;
  for (const w of doneBefore(history, before, excludeId)) {
    const sets = w.exercises.filter((ex) => normName(ex.name) === key).flatMap((ex) => ex.sets.filter((s) => s.done));
    if (sets.length > 0) return { workoutId: w.id, date: w.date, sets };
  }
  return null;
}

const emptySet = (): WorkoutSet => ({ kg: null, reps: null, warmup: false, done: false });
const fresh = (s: { kg: number | null; reps: number | null }, warmup: boolean): WorkoutSet => ({
  kg: s.kg,
  reps: s.reps,
  warmup,
  done: false,
});

/**
 * Sätze für den Start: Aufwärmsätze und Arbeitssätze werden getrennt vorbefüllt.
 * - Aufwärmsätze: wie beim letzten Mal, sonst wie in der Vorlage.
 * - Arbeitssätze: so viele wie in der Vorlage, mindestens so viele wie zuletzt gemacht.
 *   Werte vom letzten Mal; fehlt ein Satz, gilt der letzte Satz vom letzten Mal (sonst die Vorlage).
 */
export function prefillSets(template: readonly TemplateSet[], last: readonly WorkoutSet[] | null): WorkoutSet[] {
  const lastWarm = (last ?? []).filter((s) => s.warmup);
  const lastWork = (last ?? []).filter((s) => !s.warmup);
  const tplWarm = template.filter((s) => s.warmup);
  const tplWork = template.filter((s) => !s.warmup);
  const warm = lastWarm.length > 0 ? lastWarm : tplWarm;
  const count = Math.max(tplWork.length, lastWork.length);
  const work: WorkoutSet[] = [];
  for (let i = 0; i < count; i++) {
    const source = lastWork[i] ?? lastWork[lastWork.length - 1] ?? tplWork[i];
    work.push(fresh(source, false));
  }
  const sets = [...warm.map((s) => fresh(s, true)), ...work];
  return sets.length > 0 ? sets : [emptySet()];
}

/**
 * Werte vom letzten Mal passend zu jedem Satz: der n-te Aufwärmsatz zum n-ten Aufwärmsatz,
 * der n-te Arbeitssatz zum n-ten Arbeitssatz. `null`, wenn es keinen gibt.
 */
export function previousFor(sets: readonly WorkoutSet[], last: readonly WorkoutSet[] | null): (WorkoutSet | null)[] {
  const lastWarm = (last ?? []).filter((s) => s.warmup);
  const lastWork = (last ?? []).filter((s) => !s.warmup);
  let w = 0;
  let k = 0;
  return sets.map((s) => (s.warmup ? lastWarm[w++] : lastWork[k++]) ?? null);
}

/**
 * Beim Abhaken: leere Felder bekommen den Wert vom letzten Mal (der grau angezeigte Vorschlag).
 * So reicht ein Tippen auf den Haken, wenn man dasselbe wie letztes Mal schafft.
 */
export function fillFromPrevious(set: WorkoutSet, prev: WorkoutSet | null): WorkoutSet {
  if (!prev) return set;
  return { ...set, kg: set.kg ?? prev.kg, reps: set.reps ?? prev.reps };
}

/** Übungen für ein neues Training aus der Vorlage, vorbefüllt mit den Werten vom letzten Mal. */
export function buildExercises(
  template: Template | null,
  history: readonly Workout[],
  now: number,
  newId: () => string,
): WorkoutExercise[] {
  if (!template) return [];
  return template.exercises.map((ex) => {
    const last = lastPerformance(ex.name, history, now);
    const exercise: WorkoutExercise = { id: newId(), name: ex.name, sets: prefillSets(ex.sets, last?.sets ?? null) };
    if (ex.note) exercise.note = ex.note;
    return exercise;
  });
}

export function newWorkout(opts: {
  id: string;
  date: DateKey;
  unitTypeId: string;
  template: Template | null;
  title: string;
  exercises: WorkoutExercise[];
  now: number;
}): Workout {
  return {
    id: opts.id,
    date: opts.date,
    unitTypeId: opts.unitTypeId,
    templateId: opts.template?.id ?? null,
    title: opts.title,
    status: 'active',
    startedAt: opts.now,
    endedAt: null,
    exercises: opts.exercises,
    rest: null,
    createdAt: opts.now,
    updatedAt: opts.now,
  };
}

/** Neuer Satz im Training: Werte des letzten Satzes, als offener Arbeitssatz. */
export function addWorkoutSet(ex: WorkoutExercise): WorkoutExercise {
  const last = ex.sets[ex.sets.length - 1];
  return { ...ex, sets: [...ex.sets, last ? fresh(last, false) : emptySet()] };
}

export function newWorkoutExercise(id: string, name = ''): WorkoutExercise {
  return { id, name, sets: [emptySet()] };
}

// --- Vorlage vorschlagen ---------------------------------------------------------

/** Wann diese Vorlage zuletzt für ein abgeschlossenes Training benutzt wurde. */
export function lastUsedAt(templateId: string, workouts: readonly Workout[]): number | null {
  let last: number | null = null;
  for (const w of workouts) {
    if (w.status === 'done' && w.templateId === templateId && (last === null || w.startedAt > last)) last = w.startedAt;
  }
  return last;
}

/**
 * Vorschlag bei mehreren Vorlagen: die am längsten nicht benutzte (nie benutzt = zuerst).
 * Bei Gleichstand gewinnt die weiter oben sortierte. So entsteht der Wechsel A, B, A, B …
 */
export function suggestTemplate(templates: readonly Template[], workouts: readonly Workout[]): Template | null {
  let best: Template | null = null;
  let bestUsed = Infinity;
  for (const t of templates) {
    const used = lastUsedAt(t.id, workouts) ?? -Infinity;
    if (best === null || used < bestUsed) {
      best = t;
      bestUsed = used;
    }
  }
  return best;
}

/** „noch nie gemacht“, „zuletzt heute“, „zuletzt gestern“, „zuletzt vor 6 Tagen“. */
export function lastUsedText(lastUsed: number | null, now: number): string {
  if (lastUsed === null) return 'noch nie gemacht';
  const days = calendarDaysBetween(lastUsed, now);
  if (days <= 0) return 'zuletzt heute';
  if (days === 1) return 'zuletzt gestern';
  return `zuletzt vor ${days} Tagen`;
}

// --- Pausen-Timer ----------------------------------------------------------------

export function clampRestSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return 90;
  return Math.min(MAX_REST, Math.max(MIN_REST, Math.round(seconds)));
}

export function startRest(now: number, seconds: number): RestState {
  const s = clampRestSeconds(seconds);
  return { endsAt: now + s * 1000, seconds: s };
}

/** Restzeit in ms. Negativ = Pause ist seit so vielen ms vorbei. */
export function restRemaining(rest: RestState, now: number): number {
  return rest.endsAt - now;
}

/** Laufende Pause verlängern oder verkürzen. Ist danach keine Zeit mehr übrig, endet sie (`null`). */
export function adjustRest(rest: RestState, deltaSeconds: number, now: number): RestState | null {
  const endsAt = rest.endsAt + deltaSeconds * 1000;
  if (endsAt <= now) return null;
  return { endsAt, seconds: Math.max(1, rest.seconds + deltaSeconds) };
}

// --- Anzeige ---------------------------------------------------------------------

/** Sekunden als Uhr: „0:05“, „1:30“, „12:00“, „1:02:03“. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Trainingsdauer: „45 min“, „1 h 05 min“. */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

export function workoutDuration(w: Workout, now: number): number {
  return Math.max(0, (w.endedAt ?? now) - w.startedAt);
}

/** Satz kurz: „42,5 × 8“, Körpergewicht „12 Wdh“, nur Gewicht „42,5 kg“. */
export function formatSet(s: { kg: number | null; reps: number | null }): string {
  const hasKg = s.kg !== null && s.kg > 0;
  if (hasKg && s.reps !== null) return `${formatKg(s.kg)} × ${s.reps}`;
  if (hasKg) return `${formatKg(s.kg)} kg`;
  if (s.reps !== null) return `${s.reps} Wdh`;
  return '–';
}

/** Schlaf in Stunden: 0–24, eine Nachkommastelle, Komma oder Punkt. Leer = `null`, ungültig = `undefined`. */
export function parseSleep(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  if (!/^\d{1,2}(\.\d)?$/.test(t)) return undefined;
  const n = Number(t);
  return n <= 24 ? n : undefined;
}

// --- Gelesene Daten absichern ----------------------------------------------------

const num = (v: unknown, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null;
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function normalizeSet(raw: unknown): WorkoutSet {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const reps = num(o.reps, MAX_REPS);
  return { kg: num(o.kg, MAX_KG), reps: reps === null ? null : Math.round(reps), warmup: o.warmup === true, done: o.done === true };
}

/** Bringt einen gespeicherten oder importierten Datensatz in eine sichere Form; `null`, wenn er unbrauchbar ist. */
export function normalizeWorkout(raw: unknown): Workout | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (!isStr(r.id) || !isDateKey(r.date) || !isStr(r.unitTypeId)) return null;
  const startedAt = typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) ? r.startedAt : 0;
  const status = r.status === 'active' ? 'active' : 'done';
  const exercises = Array.isArray(r.exercises) ? r.exercises : [];
  const rest = r.rest as Record<string, unknown> | null | undefined;
  const w: Workout = {
    id: r.id,
    date: r.date,
    unitTypeId: r.unitTypeId,
    templateId: isStr(r.templateId) ? r.templateId : null,
    title: typeof r.title === 'string' ? r.title : '',
    status,
    startedAt,
    endedAt: typeof r.endedAt === 'number' && Number.isFinite(r.endedAt) ? r.endedAt : status === 'done' ? startedAt : null,
    exercises: exercises.flatMap((e, i): WorkoutExercise[] => {
      if (typeof e !== 'object' || e === null) return [];
      const x = e as Record<string, unknown>;
      const ex: WorkoutExercise = {
        id: isStr(x.id) ? x.id : `${r.id}-${i}`,
        name: typeof x.name === 'string' ? x.name : '',
        sets: (Array.isArray(x.sets) ? x.sets : []).map(normalizeSet),
      };
      if (isStr(x.note)) ex.note = x.note;
      return [ex];
    }),
    rest:
      status === 'active' && rest && typeof rest.endsAt === 'number' && typeof rest.seconds === 'number'
        ? { endsAt: rest.endsAt, seconds: rest.seconds }
        : null,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : startedAt,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : startedAt,
  };
  if (isStr(r.note)) w.note = r.note;
  const sleep = num(r.sleepHours, 24);
  if (sleep !== null) w.sleepHours = sleep;
  if (typeof r.energy === 'number' && Number.isInteger(r.energy) && r.energy >= 1 && r.energy <= 5) w.energy = r.energy;
  return w;
}

import type { Template, TemplateExercise, TemplateSet } from './types';

/*
 * Trainingsvorlagen: Zahlen lesen/anzeigen (deutsches Komma), Namen, Kopieren, Sortieren.
 */

export const MAX_KG = 999;
export const MAX_REPS = 999;

/**
 * Liest eine Zahleneingabe. Komma und Punkt sind erlaubt („62,5“ = 62.5).
 * Ergebnis: Zahl, `null` für ein leeres Feld oder `undefined`, wenn die Eingabe ungültig ist.
 */
export function parseKg(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(t)) return undefined;
  const n = Number(t);
  return n <= MAX_KG ? n : undefined;
}

/** Wiederholungen: ganze Zahl 0–999, leer = `null`, ungültig = `undefined`. */
export function parseReps(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  if (!/^\d{1,3}$/.test(t)) return undefined;
  return Number(t);
}

/** 62.5 → „62,5“; `null` → „“. Ohne Tausenderpunkte, damit die Eingabe wieder lesbar bleibt. */
export function formatKg(kg: number | null): string {
  return kg === null ? '' : String(kg).replace('.', ',');
}

export function formatReps(reps: number | null): string {
  return reps === null ? '' : String(reps);
}

/** Geplantes Volumen einer Übung: Summe kg × Wiederholungen. Aufwärmsätze und Sätze ohne kg zählen nicht. */
export function exerciseVolume(ex: TemplateExercise): number {
  const sum = ex.sets.reduce((total, s) => (s.warmup ? total : total + (s.kg ?? 0) * (s.reps ?? 0)), 0);
  return Math.round(sum * 10) / 10;
}

const fmtVolume = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** „1.500“, „62,5“ */
export function formatVolume(kg: number): string {
  return fmtVolume.format(kg);
}

/** Nächster freier Name „Push A“, „Push B“, … */
export function nextTemplateName(typeName: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()));
  for (let i = 0; i < 26; i++) {
    const name = `${typeName} ${String.fromCharCode(65 + i)}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  let n = 27;
  while (taken.has(`${typeName} ${n}`.toLowerCase())) n++;
  return `${typeName} ${n}`;
}

/** „Push A“ → „Push A (Kopie)“, bei Bedarf „(Kopie 2)“ usw. */
export function copyName(name: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()));
  let candidate = `${name} (Kopie)`;
  for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${name} (Kopie ${i})`;
  return candidate;
}

/** Eigenständige Kopie mit neuen IDs für Vorlage und Übungen. */
export function duplicateTemplate(
  source: Template,
  newId: () => string,
  now: number,
  existingNames: readonly string[],
): Template {
  return {
    ...structuredClone(source),
    id: newId(),
    name: copyName(source.name, existingNames),
    exercises: source.exercises.map((e) => ({ ...structuredClone(e), id: newId() })),
    createdAt: now,
    updatedAt: now,
  };
}

/** Verschiebt ein Element um `delta` Plätze. Außerhalb der Liste: unverändert. */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

export function newExercise(id: string): TemplateExercise {
  return { id, name: '', sets: [{ kg: null, reps: null }] };
}

/** Neuer Satz übernimmt die Werte des letzten Satzes – meist sind alle Sätze gleich. Er ist ein Arbeitssatz. */
export function withAddedSet(exercise: TemplateExercise): TemplateExercise {
  const last = exercise.sets[exercise.sets.length - 1];
  const set: TemplateSet = last ? { kg: last.kg, reps: last.reps } : { kg: null, reps: null };
  return { ...exercise, sets: [...exercise.sets, set] };
}

/** Aufwärmsatz an/aus. `warmup` wird nur gespeichert, wenn es zutrifft. */
export function toggleTemplateWarmup(exercise: TemplateExercise, index: number): TemplateExercise {
  return {
    ...exercise,
    sets: exercise.sets.map((s, i) => (i === index ? (s.warmup ? { kg: s.kg, reps: s.reps } : { ...s, warmup: true }) : s)),
  };
}

/**
 * Beschriftung der Satznummern: Aufwärmsätze heißen „A“, Arbeitssätze werden durchgezählt.
 * [A, A, 1, 2, 3] statt [1, 2, 3, 4, 5].
 */
export function setLabels(sets: ReadonlyArray<{ warmup?: boolean }>): string[] {
  let n = 0;
  return sets.map((s) => (s.warmup ? 'A' : String(++n)));
}

export function templateStats(t: Template): { exercises: number; sets: number } {
  return { exercises: t.exercises.length, sets: t.exercises.reduce((sum, e) => sum + e.sets.length, 0) };
}

export function describeStats(t: Template): string {
  const { exercises, sets } = templateStats(t);
  if (exercises === 0) return 'Noch keine Übungen';
  return `${exercises} ${exercises === 1 ? 'Übung' : 'Übungen'} · ${sets} ${sets === 1 ? 'Satz' : 'Sätze'}`;
}

// --- Gelesene Daten absichern ------------------------------------------------

const num = (v: unknown, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null;

/**
 * Bringt einen gespeicherten oder importierten Datensatz in eine sichere Form.
 * Fehlerhafte Teile werden ersetzt statt die Ansicht abstürzen zu lassen.
 */
export function normalizeTemplate(raw: unknown): Template | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.unitTypeId !== 'string') return null;
  const exercises = Array.isArray(r.exercises) ? r.exercises : [];
  return {
    id: r.id,
    name: typeof r.name === 'string' ? r.name : '',
    unitTypeId: r.unitTypeId,
    order: typeof r.order === 'number' && Number.isFinite(r.order) ? r.order : 0,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
    exercises: exercises.flatMap((e, i): TemplateExercise[] => {
      if (typeof e !== 'object' || e === null) return [];
      const x = e as Record<string, unknown>;
      const sets = Array.isArray(x.sets) ? x.sets : [];
      const exercise: TemplateExercise = {
        id: typeof x.id === 'string' && x.id ? x.id : `${r.id}-${i}`,
        name: typeof x.name === 'string' ? x.name : '',
        sets: sets.map((s) => {
          const o = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
          const reps = num(o.reps, MAX_REPS);
          const set: TemplateSet = { kg: num(o.kg, MAX_KG), reps: reps === null ? null : Math.round(reps) };
          if (o.warmup === true) set.warmup = true;
          return set;
        }),
      };
      if (typeof x.note === 'string' && x.note) exercise.note = x.note;
      return [exercise];
    }),
  };
}

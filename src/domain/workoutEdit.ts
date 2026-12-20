import type { TemplateExercise, TemplateSet, WorkoutExercise, WorkoutSet } from './types';
import { normName } from './workouts';

/*
 * Ein laufendes Training ist gesperrt: Nur kg, Wiederholungen und Haken lassen sich ändern.
 * Über „Bearbeiten“ wählt man, ob Änderungen am Aufbau (Übungen, Sätze, Aufwärmsätze, Namen)
 * nur heute gelten oder auch dauerhaft in die Vorlage übernommen werden.
 */

export type EditScope = 'day' | 'permanent';

function toTemplateSet(s: WorkoutSet): TemplateSet {
  return s.warmup ? { kg: s.kg, reps: s.reps, warmup: true } : { kg: s.kg, reps: s.reps };
}

/**
 * Sätze der Vorlage an die neue Anzahl von Aufwärm- und Arbeitssätzen anpassen.
 * Bestehende Zielwerte bleiben; neue Sätze übernehmen den letzten Satz derselben Art
 * (sonst die Werte aus dem Training).
 */
function resizeSets(template: readonly TemplateSet[], after: readonly WorkoutSet[]): TemplateSet[] {
  const build = (warmup: boolean): TemplateSet[] => {
    const old = template.filter((s) => !!s.warmup === warmup);
    const now = after.filter((s) => s.warmup === warmup);
    return now.map((s, i) => {
      const source = old[i] ?? old[old.length - 1];
      const set = source ? { kg: source.kg, reps: source.reps } : { kg: s.kg, reps: s.reps };
      return warmup ? { ...set, warmup: true } : set;
    });
  };
  return [...build(true), ...build(false)];
}

function sameShape(a: readonly WorkoutSet[], b: readonly WorkoutSet[]): boolean {
  return a.length === b.length && a.every((s, i) => s.warmup === b[i].warmup);
}

/**
 * Überträgt die Änderungen am Aufbau eines Trainings (vorher → nachher) auf die Übungen der Vorlage.
 * Zuordnung über den Übungsnamen. Zielwerte (kg/Wdh) bestehender Sätze bleiben unverändert.
 */
export function applyToTemplate(
  template: readonly TemplateExercise[],
  before: readonly WorkoutExercise[],
  after: readonly WorkoutExercise[],
  newId: () => string,
): TemplateExercise[] {
  const result = template.map((ex) => ({ ...ex, sets: [...ex.sets] }));
  const indexOf = (name: string) => result.findIndex((t) => normName(t.name) === normName(name));
  const afterById = new Map(after.map((e) => [e.id, e]));
  const beforeIds = new Set(before.map((e) => e.id));

  // Entfernte, umbenannte und geänderte Übungen
  for (const old of before) {
    const i = indexOf(old.name);
    const now = afterById.get(old.id);
    if (!now) {
      if (i >= 0) result.splice(i, 1);
      continue;
    }
    if (i < 0) continue;
    if (now.name.trim() !== old.name.trim()) result[i] = { ...result[i], name: now.name.trim() };
    if (!sameShape(old.sets, now.sets)) result[i] = { ...result[i], sets: resizeSets(result[i].sets, now.sets) };
  }

  // Neue Übungen: hinter die Übung, die im Training davor steht
  after.forEach((ex, pos) => {
    if (beforeIds.has(ex.id) || !ex.name.trim()) return;
    const created: TemplateExercise = { id: newId(), name: ex.name.trim(), sets: ex.sets.map(toTemplateSet) };
    if (created.sets.length === 0) created.sets = [{ kg: null, reps: null }];
    const prev = after.slice(0, pos).reverse().find((e) => indexOf(e.name) >= 0);
    const at = prev ? indexOf(prev.name) + 1 : 0;
    result.splice(at, 0, created);
  });
  return result;
}

/** Hat sich am Aufbau etwas geändert (nicht an kg, Wiederholungen oder Haken)? */
export function structureChanged(before: readonly WorkoutExercise[], after: readonly WorkoutExercise[]): boolean {
  if (before.length !== after.length) return true;
  return before.some((b, i) => {
    const a = after[i];
    return a.id !== b.id || a.name.trim() !== b.name.trim() || !sameShape(a.sets, b.sets);
  });
}

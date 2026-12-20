import { useRef, useState } from 'preact/hooks';
import { saveWorkout } from '../db/workoutRepo';
import type { Workout } from '../domain/types';
import { useAutosave } from './useAutosave';

/**
 * Bearbeitungsstand eines Trainings. Jede Änderung wird kurz danach gespeichert,
 * wichtige (Satz abgehakt, Pause) sofort. So geht beim Schließen der App nichts verloren.
 */
export function useWorkoutDraft(initial: Workout) {
  const [draft, setDraft] = useState(initial);
  const latest = useRef(initial);
  const autosave = useAutosave(saveWorkout, 400);

  const change = (fn: (w: Workout) => Workout, urgent = false) => {
    const next = fn(latest.current);
    latest.current = next;
    setDraft(next);
    autosave.update(next);
    if (urgent) void autosave.flush();
  };

  return { draft, latest, change, ...autosave };
}

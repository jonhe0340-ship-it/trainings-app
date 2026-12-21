import { newId } from '../../db/ids';
import { useBodyweight } from '../../hooks/useBodyweight';
import { BodyweightToggle } from '../shared/BodyweightToggle';
import { formatDayMonth } from '../../domain/dates';
import { formatVolume, setLabels } from '../../domain/templates';
import type { Workout, WorkoutExercise, WorkoutSet } from '../../domain/types';
import {
  addWorkoutSet,
  exerciseWorkVolume,
  fillFromPrevious,
  formatSet,
  lastPerformance,
  newWorkoutExercise,
  previousFor,
} from '../../domain/workouts';
import { Button, IconButton } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { NumberField, SetNumberButton } from '../../ui/NumberField';
import { showUndo } from '../../ui/toast';

/*
 * Übungen eines Trainings mit Sätzen: im laufenden Training und beim Bearbeiten im Verlauf.
 * Jeder Satz: Nummer (antippen = Aufwärmsatz), Werte vom letzten Mal, kg, Wiederholungen, Haken.
 * Gesperrt (`locked`): nur kg, Wiederholungen und Haken – Übungen und Sätze bleiben, wie sie sind.
 */

type Change = (fn: (w: Workout) => Workout, urgent?: boolean) => void;

function ExerciseBlock({
  ex,
  index,
  workout,
  history,
  change,
  onSetDone,
  locked,
}: {
  ex: WorkoutExercise;
  index: number;
  workout: Workout;
  history: readonly Workout[];
  change: Change;
  onSetDone?: (exerciseName: string, set: WorkoutSet) => void;
  locked: boolean;
}) {
  const label = ex.name.trim() || `Übung ${index + 1}`;
  const last = lastPerformance(ex.name, history, workout.startedAt, workout.id);
  const previous = previousFor(ex.sets, last?.sets ?? null);
  const numbers = setLabels(ex.sets);
  const volume = exerciseWorkVolume(ex);
  const bodyweight = useBodyweight().is(ex.name);

  const update = (next: WorkoutExercise, urgent = false) =>
    change((w) => ({ ...w, exercises: w.exercises.map((e) => (e.id === ex.id ? next : e)) }), urgent);
  const setSet = (i: number, patch: Partial<WorkoutSet>, urgent = false) =>
    update({ ...ex, sets: ex.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }, urgent);

  const toggleDone = (i: number) => {
    const done = !ex.sets[i].done;
    if (!done) {
      setSet(i, { done }, true);
      return;
    }
    // Leere Felder übernehmen den Vorschlag vom letzten Mal
    const filled = { ...fillFromPrevious(ex.sets[i], previous[i]), done: true };
    setSet(i, { kg: filled.kg, reps: filled.reps, done: true }, true);
    onSetDone?.(ex.name, filled);
  };

  const removeLastSet = () => {
    const removed = ex.sets[ex.sets.length - 1];
    if (!removed) return;
    update({ ...ex, sets: ex.sets.slice(0, -1) }, true);
    showUndo(`${label}: Satz entfernt`, () =>
      change((w) => ({ ...w, exercises: w.exercises.map((e) => (e.id === ex.id ? { ...e, sets: [...e.sets, removed] } : e)) }), true),
    );
  };

  const removeExercise = () => {
    change((w) => ({ ...w, exercises: w.exercises.filter((e) => e.id !== ex.id) }), true);
    showUndo(`${label} entfernt`, () =>
      change((w) => {
        const exercises = [...w.exercises];
        exercises.splice(Math.min(index, exercises.length), 0, ex);
        return { ...w, exercises };
      }, true),
    );
  };

  return (
    <div class="card exercise-card wo-exercise" data-exercise={index + 1}>
      <div class="exercise-head">
        {locked ? (
          <h3 class="exercise-title">{label}</h3>
        ) : (
          <input
            type="text"
            class="exercise-name"
            value={ex.name}
            maxLength={60}
            autocomplete="off" autocorrect="off" spellcheck={false}
            placeholder="Name der Übung"
            list="exercise-names"
            autocapitalize="words"
            aria-label={`Übung ${index + 1}: Name`}
            onInput={(e) => update({ ...ex, name: e.currentTarget.value })}
          />
        )}
        {!locked && <IconButton icon="trash" label={`${label} entfernen`} onClick={removeExercise} />}
      </div>
      <BodyweightToggle name={ex.name} date={workout.date} />
      {ex.note && <p class="wo-note">{ex.note}</p>}
      <p class="wo-last">{last ? `Letztes Mal: ${formatDayMonth(last.date)}` : ex.name.trim() ? 'Zum ersten Mal' : ''}</p>
      <div class="wo-grid" role="group" aria-label={`Sätze von ${label}`}>
        <span class="set-h">Satz</span>
        <span class="set-h wo-prev-h">Vorher</span>
        <span class="set-h">{bodyweight ? '+kg' : 'kg'}</span>
        <span class="set-h">Wdh</span>
        <span class="set-h">
          <span class="visually-hidden">Erledigt</span>
        </span>
        {ex.sets.map((s, i) => {
          const prev = previous[i];
          const rowClass = s.done ? ' is-done' : '';
          return [
            <SetNumberButton
              key={`n${i}`}
              label={numbers[i]}
              position={i + 1}
              warmup={s.warmup}
              exerciseLabel={label}
              disabled={locked}
              onToggle={() => setSet(i, { warmup: !s.warmup })}
            />,
            <span key={`p${i}`} class={`wo-prev${rowClass}`} aria-label={prev ? `Satz ${i + 1} letztes Mal: ${formatSet(prev)}` : undefined}>
              {prev ? formatSet(prev) : '–'}
            </span>,
            <NumberField
              key={`kg${i}`}
              kind="kg"
              value={s.kg}
              suggestion={prev?.kg ?? null}
              label={`${label}, Satz ${i + 1}: kg`}
              onCommit={(kg) => setSet(i, { kg })}
            />,
            <NumberField
              key={`r${i}`}
              kind="reps"
              value={s.reps}
              suggestion={prev?.reps ?? null}
              label={`${label}, Satz ${i + 1}: Wiederholungen`}
              onCommit={(reps) => setSet(i, { reps })}
            />,
            <button
              key={`c${i}`}
              type="button"
              class={`check wo-check${s.done ? ' check-done' : ''}`}
              aria-pressed={s.done}
              aria-label={s.done ? `${label}, Satz ${i + 1}: Abhaken zurücknehmen` : `${label}, Satz ${i + 1} abhaken`}
              onClick={() => toggleDone(i)}
            >
              {s.done && <Icon name="check" size={22} />}
            </button>,
          ];
        })}
      </div>
      <div class="exercise-foot">
        {!locked && (
          <span class="wo-foot-buttons">
            <Button variant="plain" icon="plus" aria-label={`${label}: Satz hinzufügen`} onClick={() => update(addWorkoutSet(ex), true)}>
              Satz
            </Button>
            {ex.sets.length > 0 && (
              <Button variant="plain" icon="minus" aria-label={`${label}: letzten Satz entfernen`} onClick={removeLastSet}>
                Satz
              </Button>
            )}
          </span>
        )}
        {volume > 0 && <span class="exercise-volume">{formatVolume(volume)} kg Volumen</span>}
      </div>
    </div>
  );
}

export function WorkoutExercises({
  workout,
  history,
  exerciseNames,
  change,
  onSetDone,
  locked = false,
}: {
  workout: Workout;
  history: readonly Workout[];
  exerciseNames: readonly string[];
  change: Change;
  /** Nur im laufenden Training: ein Satz wurde gerade abgehakt (startet die Pause, prüft Rekorde). */
  onSetDone?: (exerciseName: string, set: WorkoutSet) => void;
  /** Laufendes Training ohne „Bearbeiten“: Aufbau gesperrt. */
  locked?: boolean;
}) {
  return (
    <div class="stack">
      {workout.exercises.map((ex, i) => (
        <ExerciseBlock key={ex.id} ex={ex} index={i} workout={workout} history={history} change={change} onSetDone={onSetDone} locked={locked} />
      ))}
      <datalist id="exercise-names">
        {exerciseNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {workout.exercises.length === 0 && <p class="hint">Noch keine Übungen. Füge die erste hinzu.</p>}
      {!locked && (
        <Button icon="plus" block onClick={() => change((w) => ({ ...w, exercises: [...w.exercises, newWorkoutExercise(newId())] }), true)}>
          Übung hinzufügen
        </Button>
      )}
    </div>
  );
}

/** Übungsnamen aus Vorlagen und Trainings für die Vorschlagsliste (gleiche Schreibweise = vergleichbar). */
export function collectExerciseNames(lists: ReadonlyArray<ReadonlyArray<{ exercises: ReadonlyArray<{ name: string }> }>>): string[] {
  const seen = new Map<string, string>();
  for (const list of lists) {
    for (const item of list) {
      for (const ex of item.exercises) {
        const name = ex.name.trim();
        if (name && !seen.has(name.toLocaleLowerCase('de-DE'))) seen.set(name.toLocaleLowerCase('de-DE'), name);
      }
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'de'));
}

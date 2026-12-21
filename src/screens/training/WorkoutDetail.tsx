import { useState } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { loadTemplates } from '../../db/templateRepo';
import { deleteWorkout, loadWorkouts } from '../../db/workoutRepo';
import { formatDayMonth, formatLong, formatTime } from '../../domain/dates';
import { formatVolume, setLabels } from '../../domain/templates';
import type { Workout } from '../../domain/types';
import {
  describeRecord,
  exerciseWorkVolume,
  findRecords,
  formatDuration,
  formatSet,
  parseSleep,
  setCounts,
  workoutDuration,
  workoutVolume,
} from '../../domain/workouts';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { useWorkoutDraft } from '../../hooks/useWorkoutDraft';
import { href, navigate } from '../../router';
import { Button, Card, Loading, PageHeader, Section } from '../../ui/components';
import { ConfirmSheet } from '../../ui/ConfirmSheet';
import { Icon } from '../../ui/icons';
import { NumberField } from '../../ui/NumberField';
import { takeJustFinished } from './finished';
import { WorkoutExercises, collectExerciseNames } from './WorkoutExercises';

const BACK = { path: 'training/verlauf', label: 'Verlauf' };
const ENERGY = [1, 2, 3, 4, 5] as const;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** „18:02“ für ein Zeitfeld. */
function timeValue(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Zeitpunkt am Trainingstag zur Uhrzeit „HH:MM“ (lokale Zeit). */
function atTime(date: string, hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  return new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8)), Number(m[1]), Number(m[2])).getTime();
}

function SleepField({ value, onCommit }: { value: number | undefined; onCommit: (v: number | null) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value).replace('.', ','));
  const invalid = parseSleep(text) === undefined;
  return (
    <label class="field first">
      <span class="field-label">Schlaf letzte Nacht (Stunden)</span>
      <input
        type="text"
        inputMode="decimal"
        autocomplete="off"
        placeholder="z. B. 7,5"
        value={text}
        aria-invalid={invalid ? 'true' : undefined}
        onInput={(e) => {
          const t = e.currentTarget.value;
          setText(t);
          const parsed = parseSleep(t);
          if (parsed !== undefined) onCommit(parsed);
        }}
      />
      {invalid && <span class="field-error">Bitte eine Zahl von 0 bis 24 eingeben, z. B. 7,5.</span>}
    </label>
  );
}

function EnergyPicker({ value, onChange }: { value: number | undefined; onChange: (v: number | undefined) => void }) {
  return (
    <div class="field">
      <span class="field-label" id="energy-label">
        Energie (1 = leer, 5 = topfit)
      </span>
      <div class="segmented energy" role="radiogroup" aria-labelledby="energy-label">
        {ENERGY.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`Energie ${n}`}
            class={value === n ? 'active' : ''}
            // Nochmal antippen hebt die Auswahl auf.
            onClick={() => onChange(value === n ? undefined : n)}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function ReadOnlyExercises({ workout }: { workout: Workout }) {
  if (workout.exercises.length === 0) return <p class="hint">Keine Übungen eingetragen.</p>;
  return (
    <div class="stack">
      {workout.exercises.map((ex, i) => {
        const labels = setLabels(ex.sets);
        const volume = exerciseWorkVolume(ex);
        return (
          <Card key={ex.id} class="pad wo-summary-ex">
            <h3>{ex.name.trim() || `Übung ${i + 1}`}</h3>
            <ol class="wo-sets">
              {ex.sets.map((s, j) => (
                <li key={j} class={s.done ? '' : 'is-open'}>
                  <span class={`wo-set-no${s.warmup ? ' is-warmup' : ''}`}>{labels[j]}</span>
                  <span class="wo-set-value">{formatSet(s)}</span>
                  {!s.done && <span class="wo-set-flag">nicht gemacht</span>}
                </li>
              ))}
            </ol>
            {volume > 0 && <p class="exercise-volume">{formatVolume(volume)} kg Volumen</p>}
          </Card>
        );
      })}
    </div>
  );
}

function Detail({
  initial,
  core,
  history,
  exerciseNames,
}: {
  initial: Workout;
  core: CoreData;
  history: readonly Workout[];
  exerciseNames: string[];
}) {
  const today = useToday();
  const [fresh] = useState(() => takeJustFinished(initial.id));
  const { draft, change, cancel } = useWorkoutDraft(initial);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const unit = core.unitTypes.find((u) => u.id === draft.unitTypeId);
  const records = findRecords(draft, history);
  const { done, total } = setCounts(draft);
  const duration = workoutDuration(draft, Date.now());
  const minutes = Math.round(duration / 60_000);

  const remove = async () => {
    cancel();
    await deleteWorkout(draft.id);
    navigate('training/verlauf');
  };

  return (
    <main class="screen">
      <PageHeader
        title={draft.title || unit?.name || 'Training'}
        subtitle={`${formatLong(draft.date, today)} · ${formatTime(draft.startedAt)}–${formatTime(draft.endedAt ?? draft.startedAt)}`}
        back={BACK}
        actions={
          <Button variant="plain" icon={editing ? 'check' : 'pencil'} onClick={() => setEditing(!editing)}>
            {editing ? 'Fertig' : 'Bearbeiten'}
          </Button>
        }
      />

      {fresh && (
        <div class="done-card">
          <span class="done-icon">
            <Icon name="check" size={26} />
          </span>
          <div>
            <strong>Training gespeichert</strong>
            <p>{unit ? `${unit.name} ist für ${formatDayMonth(draft.date)} abgehakt.` : 'Die Einheit ist abgehakt.'}</p>
          </div>
        </div>
      )}

      <div class="stat-tiles">
        <div class="stat-tile">
          <span class="stat-label">Dauer</span>
          <span class="stat-value">{formatDuration(duration)}</span>
        </div>
        <div class="stat-tile">
          <span class="stat-label">Volumen</span>
          <span class="stat-value">{formatVolume(workoutVolume(draft))} kg</span>
        </div>
        <div class="stat-tile">
          <span class="stat-label">Sätze</span>
          <span class="stat-value">
            {done}/{total}
          </span>
        </div>
      </div>

      {records.length > 0 && (
        <Section title={records.length === 1 ? 'Neuer Rekord' : 'Neue Rekorde'}>
          <Card class="list-card records">
            {records.map((r) => (
              <div class="record-row" key={r.exercise}>
                <span class="record-icon">
                  <Icon name="trophy" size={20} />
                </span>
                <span class="record-text">
                  <strong>{r.exercise}</strong>
                  <span>{describeRecord(r)}</span>
                </span>
              </div>
            ))}
          </Card>
        </Section>
      )}

      <Section title="Übungen" footer={editing ? 'Änderungen werden automatisch gespeichert. Alle Auswertungen passen sich an.' : undefined}>
        {editing ? (
          <WorkoutExercises workout={draft} history={history} exerciseNames={exerciseNames} change={change} />
        ) : (
          <ReadOnlyExercises workout={draft} />
        )}
      </Section>

      {editing && (
        <Section title="Zeit">
          <Card class="pad">
            <div class="time-fields">
              <label class="field first">
                <span class="field-label">Beginn</span>
                <input
                  type="time"
                  value={timeValue(draft.startedAt)}
                  onChange={(e) => {
                    const start = atTime(draft.date, e.currentTarget.value);
                    if (start === null) return;
                    change((w) => ({ ...w, startedAt: start, endedAt: start + workoutDuration(w, Date.now()) }));
                  }}
                />
              </label>
              <label class="field first">
                <span class="field-label">Dauer (Minuten)</span>
                <NumberField
                  kind="reps"
                  value={minutes}
                  label="Dauer in Minuten"
                  onCommit={(m) => {
                    if (m !== null && m >= 1) change((w) => ({ ...w, endedAt: w.startedAt + m * 60_000 }));
                  }}
                />
              </label>
            </div>
          </Card>
        </Section>
      )}

      <Section title="Notiz zum Training">
        <Card class="pad">
          <SleepField
            value={draft.sleepHours}
            onCommit={(v) =>
              change((w) => {
                const { sleepHours: _old, ...rest } = w;
                return v === null ? rest : { ...rest, sleepHours: v };
              })
            }
          />
          <EnergyPicker
            value={draft.energy}
            onChange={(v) =>
              change((w) => {
                const { energy: _old, ...rest } = w;
                return v === undefined ? rest : { ...rest, energy: v };
              }, true)
            }
          />
          <label class="field">
            <span class="field-label">Notiz</span>
            <textarea
              rows={3}
              maxLength={500}
              placeholder="Wie lief es?"
              value={draft.note ?? ''}
              onInput={(e) => {
                const note = e.currentTarget.value;
                change((w) => {
                  const { note: _old, ...rest } = w;
                  return note.trim() ? { ...rest, note } : rest;
                });
              }}
            />
          </label>
        </Card>
      </Section>

      <Section>
        <div class="stack">
          <a class="btn btn-secondary btn-block" href={href(`tag/${draft.date}`)}>
            <Icon name="woche" size={20} />
            <span>Zum Tag ({formatDayMonth(draft.date)})</span>
          </a>
          <Button variant="danger" icon="trash" block onClick={() => setConfirmDelete(true)}>
            Training löschen
          </Button>
        </div>
      </Section>

      {confirmDelete && (
        <ConfirmSheet title="Training löschen?" confirmLabel="Löschen" onConfirm={remove} onClose={() => setConfirmDelete(false)}>
          „{draft.title || 'Training'}“ vom {formatDayMonth(draft.date)} wird mit allen Sätzen gelöscht. Die Einheit bleibt
          abgehakt; das kannst du im Tag ändern. Das Löschen lässt sich nicht rückgängig machen.
        </ConfirmSheet>
      )}
    </main>
  );
}

/** Ein Training aus dem Verlauf: Zusammenfassung, Notiz, Bearbeiten und Löschen. */
export function WorkoutDetail({ id }: { id: string }) {
  const workouts = useQuery('workouts', loadWorkouts);
  const { data: core } = useQuery('core', loadCore);
  const { data: templates } = useQuery('templates', loadTemplates);
  const found = workouts.data?.find((w) => w.id === id);

  // Direkt nach „Beenden“ steht im Zwischenspeicher noch „läuft“: kurz laden statt „läuft noch“ aufblitzen zu lassen.
  if (!core || !templates || !workouts.data || ((!found || found.status === 'active') && workouts.loading)) return <Loading />;
  if (!found) {
    return (
      <main class="screen">
        <PageHeader title="Training nicht gefunden" back={BACK} />
        <p class="hint">Es wurde vielleicht gelöscht.</p>
      </main>
    );
  }
  if (found.status === 'active') {
    return (
      <main class="screen">
        <PageHeader title={found.title || 'Training'} back={BACK} />
        <p class="hint">Dieses Training läuft noch.</p>
        <a class="text-link" href={href('training/laufend')}>
          Training fortsetzen
        </a>
      </main>
    );
  }
  return (
    <Detail
      key={id}
      initial={found}
      core={core}
      history={workouts.data}
      exerciseNames={collectExerciseNames([templates, workouts.data])}
    />
  );
}

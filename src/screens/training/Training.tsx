import { useState } from 'preact/hooks';
import { loadCore } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { loadTemplates } from '../../db/templateRepo';
import { discardWorkout, finishWorkout, loadWorkouts } from '../../db/workoutRepo';
import { formatTime } from '../../domain/dates';
import { formatVolume } from '../../domain/templates';
import type { Workout } from '../../domain/types';
import {
  adjustRest,
  formatClock,
  formatDuration,
  setCounts,
  startRest,
  workoutDuration,
  workoutVolume,
} from '../../domain/workouts';
import { useNow } from '../../hooks/useNow';
import { useQuery } from '../../hooks/useQuery';
import { useRestSeconds } from '../../hooks/useRestSeconds';
import { useWakeLock } from '../../hooks/useWakeLock';
import { useWorkoutDraft } from '../../hooks/useWorkoutDraft';
import { href, navigate } from '../../router';
import { Banner, Button, Loading, PageHeader, Section } from '../../ui/components';
import { ConfirmSheet } from '../../ui/ConfirmSheet';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Sheet';
import { unlockAudio } from '../../ui/sound';
import { markJustFinished } from './finished';
import { RestBar } from './RestTimer';
import { WorkoutExercises, collectExerciseNames } from './WorkoutExercises';

function Elapsed({ startedAt }: { startedAt: number }) {
  const now = useNow(1000);
  return (
    <span class="wo-elapsed" role="timer" aria-label="Trainingsdauer">
      {formatClock((now - startedAt) / 1000)}
    </span>
  );
}

function FinishSheet({ workout, onFinish, onClose }: { workout: Workout; onFinish: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const { done, total } = setCounts(workout);
  const volume = workoutVolume(workout);
  const finish = async () => {
    setBusy(true);
    try {
      await onFinish();
    } catch {
      setBusy(false); // Fehler wird oben angezeigt.
    }
  };
  return (
    <Sheet title="Training beenden?" onClose={onClose}>
      <p>
        {done} von {total} Sätzen abgehakt · {formatDuration(workoutDuration(workout, Date.now()))}
        {volume > 0 ? ` · ${formatVolume(volume)} kg` : ''}
      </p>
      {done < total && done > 0 && <p class="hint">Nicht abgehakte Sätze bleiben gespeichert, zählen aber nicht.</p>}
      {done === 0 && (
        <Banner tone="warn" title="Noch kein Satz abgehakt">
          Die Einheit wird trotzdem abgehakt. Wenn du nicht trainiert hast, verwirf das Training lieber.
        </Banner>
      )}
      <div class="sheet-actions">
        <Button variant="primary" icon="check" block disabled={busy} onClick={finish}>
          Beenden und speichern
        </Button>
        <Button block disabled={busy} onClick={onClose}>
          Weiter trainieren
        </Button>
      </div>
    </Sheet>
  );
}

function LiveTraining({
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
  const { draft, latest, change, cancel } = useWorkoutDraft(initial);
  const [finishing, setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  useWakeLock(true);

  const unit = core.unitTypes.find((u) => u.id === draft.unitTypeId);
  const [restSeconds, adjustDefaultRest] = useRestSeconds(core.settings.restSeconds);
  const { done, total } = setCounts(draft);
  const volume = workoutVolume(draft);

  const onSetDone = () => {
    unlockAudio(); // Safari erlaubt den Ton später nur, wenn er bei einer Berührung freigeschaltet wurde.
    change((w) => ({ ...w, rest: startRest(Date.now(), restSeconds) }), true);
  };

  const finish = async () => {
    cancel();
    const saved = await finishWorkout(latest.current);
    markJustFinished(saved.id);
    navigate(`training/verlauf/${saved.id}`);
  };

  const discard = async () => {
    cancel();
    await discardWorkout(draft.id);
    navigate('heute');
  };

  return (
    <main class="screen training-screen">
      <PageHeader
        kicker={`${unit?.name ?? 'Training'} · seit ${formatTime(draft.startedAt)}`}
        title={draft.title || unit?.name || 'Training'}
        back={{ path: 'heute', label: 'Heute' }}
        actions={
          <Button variant="primary" icon="check" onClick={() => setFinishing(true)}>
            Beenden
          </Button>
        }
      />
      <div class="wo-stats" aria-label="Stand des Trainings">
        <span class="wo-stat">
          <Icon name="timer" size={18} />
          <Elapsed startedAt={draft.startedAt} />
        </span>
        <span class="wo-stat">
          <Icon name="check" size={18} />
          {done}/{total} Sätze
        </span>
        <span class="wo-stat">
          <Icon name="training" size={18} />
          {formatVolume(volume)} kg
        </span>
      </div>

      <WorkoutExercises workout={draft} history={history} exerciseNames={exerciseNames} change={change} onSetDone={onSetDone} />

      <Section>
        <div class="stack wo-end">
          <Button variant="primary" icon="check" block onClick={() => setFinishing(true)}>
            Training beenden
          </Button>
          <Button variant="danger" icon="trash" block onClick={() => setDiscarding(true)}>
            Training verwerfen
          </Button>
        </div>
      </Section>

      <RestBar
        rest={draft.rest}
        defaultSeconds={restSeconds}
        onAdjust={(delta) => change((w) => ({ ...w, rest: w.rest && adjustRest(w.rest, delta, Date.now()) }), true)}
        onEnd={() => change((w) => ({ ...w, rest: null }), true)}
        onDefaultAdjust={adjustDefaultRest}
      />

      {finishing && <FinishSheet workout={draft} onFinish={finish} onClose={() => setFinishing(false)} />}
      {discarding && (
        <ConfirmSheet title="Training verwerfen?" confirmLabel="Verwerfen" onConfirm={discard} onClose={() => setDiscarding(false)}>
          Alle Eingaben dieses Trainings werden gelöscht. Die Einheit bleibt offen. Das lässt sich nicht rückgängig machen.
        </ConfirmSheet>
      )}
    </main>
  );
}

/** Trainingsmodus: Vollbild ohne Tab-Leiste, Pausen-Timer am unteren Rand. */
export function Training() {
  const { data: workouts } = useQuery('workouts', loadWorkouts);
  const { data: core } = useQuery('core', loadCore);
  const { data: templates } = useQuery('templates', loadTemplates);
  if (!workouts || !core || !templates) return <Loading />;
  const active = workouts.find((w) => w.status === 'active');
  if (!active) {
    return (
      <main class="screen">
        <PageHeader title="Kein laufendes Training" back={{ path: 'heute', label: 'Heute' }} />
        <p class="hint">Starte ein Training direkt an einer Kraft-Einheit unter „Heute“.</p>
        <a class="text-link" href={href('training/verlauf')}>
          Zum Verlauf
        </a>
      </main>
    );
  }
  return (
    <LiveTraining
      key={active.id}
      initial={active}
      core={core}
      history={workouts}
      exerciseNames={collectExerciseNames([templates, workouts])}
    />
  );
}

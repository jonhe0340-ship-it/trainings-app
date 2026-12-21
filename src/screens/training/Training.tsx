import { useMemo, useRef, useState } from "preact/hooks";
import { useBodyweight } from "../../hooks/useBodyweight";
import { loadCore } from "../../db/repo";
import type { CoreData } from "../../db/repo";
import { loadTemplates, saveTemplate } from "../../db/templateRepo";
import { newId } from "../../db/ids";
import {
  discardWorkout,
  finishWorkout,
  loadWorkouts,
} from "../../db/workoutRepo";
import { formatTime } from "../../domain/dates";
import { formatVolume } from "../../domain/templates";
import { beatsRecord } from "../../domain/records";
import type {
  Template,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "../../domain/types";
import { applyToTemplate, structureChanged } from "../../domain/workoutEdit";
import type { EditScope } from "../../domain/workoutEdit";
import {
  adjustRest,
  formatClock,
  bestSet,
  compareRecordSets,
  formatDuration,
  formatRecordSet,
  normName,
  previousBests,
  setCounts,
  startRest,
  workoutDuration,
  workoutVolume,
} from "../../domain/workouts";
import { useNow } from "../../hooks/useNow";
import { useQuery } from "../../hooks/useQuery";
import { useRestSeconds } from "../../hooks/useRestSeconds";
import { useWakeLock } from "../../hooks/useWakeLock";
import { useWorkoutDraft } from "../../hooks/useWorkoutDraft";
import { href, navigate } from "../../router";
import {
  Banner,
  Button,
  Loading,
  PageHeader,
  Section,
} from "../../ui/components";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { Icon } from "../../ui/icons";
import { Sheet } from "../../ui/Sheet";
import { showToast } from "../../ui/toast";
import { unlockAudio } from "../../ui/sound";
import { RestBar } from "./RestTimer";
import { WorkoutExercises, collectExerciseNames } from "./WorkoutExercises";

function Elapsed({ startedAt }: { startedAt: number }) {
  const now = useNow(1000);
  return (
    <span class="wo-elapsed" role="timer" aria-label="Trainingsdauer">
      {formatClock((now - startedAt) / 1000)}
    </span>
  );
}

function FinishSheet({
  workout,
  onFinish,
  onClose,
}: {
  workout: Workout;
  onFinish: () => Promise<void>;
  onClose: () => void;
}) {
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
        {done} von {total} Sätzen abgehakt ·{" "}
        {formatDuration(workoutDuration(workout, Date.now()))}
        {volume > 0 ? ` · ${formatVolume(volume)} kg` : ""}
      </p>
      {done < total && done > 0 && (
        <p class="hint">
          Nicht abgehakte Sätze bleiben gespeichert, zählen aber nicht.
        </p>
      )}
      {done === 0 && (
        <Banner tone="warn" title="Noch kein Satz abgehakt">
          Die Einheit wird trotzdem abgehakt. Wenn du nicht trainiert hast,
          verwirf das Training lieber.
        </Banner>
      )}
      <div class="sheet-actions">
        <Button
          variant="primary"
          icon="check"
          block
          disabled={busy}
          onClick={finish}
        >
          Beenden und speichern
        </Button>
        <Button block disabled={busy} onClick={onClose}>
          Weiter trainieren
        </Button>
      </div>
    </Sheet>
  );
}

/** Frage beim Tippen auf „Bearbeiten“: nur heute oder auch in der Vorlage? */
function ScopeSheet({
  template,
  onChoose,
  onClose,
}: {
  template: Template | null;
  onChoose: (scope: EditScope) => void;
  onClose: () => void;
}) {
  const name = template ? `„${template.name.trim() || "Ohne Namen"}“` : "";
  return (
    <Sheet title="Training bearbeiten" onClose={onClose}>
      <p>
        Übungen, Sätze und Aufwärmsätze ändern. Wie lange soll die Änderung
        gelten?
      </p>
      <div class="start-list">
        <button
          type="button"
          class="start-option"
          onClick={() => onChoose("day")}
        >
          <span class="start-text">
            <span class="start-name">Nur heute</span>
            <span class="start-meta">
              Nur dieses Training. Die gespeicherten Übungen bleiben, wie sie
              sind.
            </span>
          </span>
          <Icon name="chevronRight" size={20} />
        </button>
        {template && (
          <button
            type="button"
            class="start-option"
            onClick={() => onChoose("permanent")}
          >
            <span class="start-text">
              <span class="start-name">Für immer</span>
              <span class="start-meta">
                Ändert auch die Übungen von {name} für alle nächsten Trainings.
              </span>
            </span>
            <Icon name="chevronRight" size={20} />
          </button>
        )}
      </div>
      {!template && (
        <p class="hint">
          Dieses Training wurde leer gestartet – Änderungen gelten nur heute.
        </p>
      )}
    </Sheet>
  );
}

interface Editing {
  scope: EditScope;
  /** Übungen beim Start des Bearbeitens – für den Abgleich mit der Vorlage. */
  before: WorkoutExercise[];
}

function LiveTraining({
  initial,
  core,
  history,
  exerciseNames,
  templates,
}: {
  initial: Workout;
  core: CoreData;
  history: readonly Workout[];
  exerciseNames: string[];
  templates: readonly Template[];
}) {
  const { draft, latest, change, cancel } = useWorkoutDraft(initial);
  const [finishing, setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [asking, setAsking] = useState(false);
  // Gesperrt, außer bei einem leeren Training ohne Vorlage – da gibt es sonst nichts einzutragen.
  const [editing, setEditing] = useState<Editing | null>(() =>
    initial.exercises.length === 0 && !initial.templateId
      ? { scope: "day", before: [] }
      : null,
  );
  useWakeLock(true);
  const template = templates.find((t) => t.id === draft.templateId) ?? null;

  /** „Für immer“: Änderungen am Aufbau in die Vorlage übernehmen. */
  const applyPermanent = async () => {
    if (!editing || editing.scope !== "permanent" || !template) return;
    const after = latest.current.exercises;
    if (!structureChanged(editing.before, after)) return;
    await saveTemplate({
      ...template,
      exercises: applyToTemplate(
        template.exercises,
        editing.before,
        after,
        newId,
      ),
    });
    showToast(`Übungen von „${template.name.trim() || "Ohne Namen"}“ geändert`);
  };

  const doneEditing = async () => {
    try {
      await applyPermanent();
      setEditing(null);
    } catch {
      // Fehler wird oben angezeigt; Bearbeiten bleibt offen.
    }
  };

  const unit = core.unitTypes.find((u) => u.id === draft.unitTypeId);
  const [restSeconds, adjustDefaultRest] = useRestSeconds(
    core.settings.restSeconds,
  );
  const { done, total } = setCounts(draft);
  const volume = workoutVolume(draft);

  // Rekorde: bisherige Bestwerte aus früheren Trainings; schon gemeldete Rekorde nicht doppelt melden.
  // Körpergewichtsübungen: Körpergewicht + Zusatzgewicht
  const bw = useBodyweight();
  const bests = useMemo(
    () => previousBests(bw.effective(history), initial.id),
    [history, initial.id, bw.names, bw.ready],
  );
  const announced = useRef(
    new Map<string, NonNullable<ReturnType<typeof bestSet>>>(),
  );

  const checkRecord = (exerciseName: string, set: WorkoutSet) => {
    const key = normName(exerciseName);
    const candidate = bestSet([
      bw.is(exerciseName) && set.reps !== null && set.reps > 0
        ? { ...set, kg: Math.round((bw.bodyKg(draft.date) + (set.kg ?? 0)) * 10) / 10 }
        : set,
    ]);
    const previous = bests.get(key);
    if (!candidate || !previous || !beatsRecord(candidate, previous)) return;
    const already = announced.current.get(key);
    if (already && compareRecordSets(candidate, already) <= 0) return;
    announced.current.set(key, candidate);
    showToast(
      `Neuer Rekord! ${exerciseName.trim()}: ${formatRecordSet(candidate)} (vorher ${formatRecordSet(previous)})`,
    );
  };

  const onSetDone = (exerciseName: string, set: WorkoutSet) => {
    unlockAudio(); // Safari erlaubt den Ton später nur, wenn er bei einer Berührung freigeschaltet wurde.
    // Pausen-Timer unter Mehr ausgeschaltet: Satz trotzdem sofort speichern, aber keine Pause starten.
    change(
      (w) => ({
        ...w,
        rest: core.settings.restEnabled
          ? startRest(Date.now(), restSeconds)
          : w.rest,
      }),
      true,
    );
    checkRecord(exerciseName, set);
  };

  const finish = async () => {
    await applyPermanent();
    // Vorlage ist gespeichert: Falls das Beenden gleich scheitert, beim zweiten Versuch nicht noch einmal anwenden.
    setEditing(null);
    cancel();
    const saved = await finishWorkout(latest.current);
    // Zurück auf „Heute“; die Zusammenfassung bleibt über „Ansehen“ (und im Verlauf) erreichbar.
    // Ein Seitenwechsel blendet Hinweise aus – darum erst zeigen, wenn „Heute“ offen ist.
    const showSaved = () =>
      showToast(`Training gespeichert${unit ? ` · ${unit.name} abgehakt` : ""}`, {
        label: "Ansehen",
        run: () => navigate(`training/verlauf/${saved.id}`),
      });
    window.addEventListener("hashchange", showSaved, { once: true });
    navigate("heute");
  };

  const discard = async () => {
    cancel();
    await discardWorkout(draft.id);
    navigate("heute");
  };

  return (
    // Jede Berührung hält den Ton für das Pausenende freigeschaltet (iOS pausiert ihn im Hintergrund).
    <main class="screen training-screen" onPointerDown={unlockAudio}>
      <PageHeader
        kicker={`${unit?.name ?? "Training"} · seit ${formatTime(draft.startedAt)}`}
        title={draft.title || unit?.name || "Training"}
        back={{ path: "heute", label: "Heute" }}
        actions={
          <Button
            variant="primary"
            icon="check"
            onClick={() => setFinishing(true)}
          >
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

      <div class={`wo-edit-bar${editing ? " is-editing" : ""}`}>
        <span class="wo-edit-text">
          {!editing
            ? "Übungen und Sätze sind gesperrt"
            : editing.scope === "permanent"
              ? `Bearbeiten · für immer („${template?.name.trim() || "Ohne Namen"}“)`
              : "Bearbeiten · nur heute"}
        </span>
        {editing ? (
          <Button variant="primary" icon="check" onClick={doneEditing}>
            Fertig
          </Button>
        ) : (
          <Button icon="pencil" onClick={() => setAsking(true)}>
            Bearbeiten
          </Button>
        )}
      </div>

      <WorkoutExercises
        workout={draft}
        history={history}
        exerciseNames={exerciseNames}
        change={change}
        onSetDone={onSetDone}
        locked={!editing}
      />

      <Section>
        <div class="stack wo-end">
          <Button
            variant="primary"
            icon="check"
            block
            onClick={() => setFinishing(true)}
          >
            Training beenden
          </Button>
          <Button
            variant="danger"
            icon="trash"
            block
            onClick={() => setDiscarding(true)}
          >
            Training verwerfen
          </Button>
        </div>
      </Section>

      {/* Timer aus: Leiste nur, falls noch eine Pause von vorher läuft */}
      {(core.settings.restEnabled || draft.rest) && (
        <RestBar
          rest={draft.rest}
          defaultSeconds={restSeconds}
          onAdjust={(delta) =>
            change(
              (w) => ({
                ...w,
                rest: w.rest && adjustRest(w.rest, delta, Date.now()),
              }),
              true,
            )
          }
          onEnd={() => change((w) => ({ ...w, rest: null }), true)}
          onDefaultAdjust={adjustDefaultRest}
        />
      )}

      {asking && (
        <ScopeSheet
          template={template}
          onChoose={(scope) => {
            setEditing({
              scope,
              before: structuredClone(latest.current.exercises),
            });
            setAsking(false);
          }}
          onClose={() => setAsking(false)}
        />
      )}
      {finishing && (
        <FinishSheet
          workout={draft}
          onFinish={finish}
          onClose={() => setFinishing(false)}
        />
      )}
      {discarding && (
        <ConfirmSheet
          title="Training verwerfen?"
          confirmLabel="Verwerfen"
          onConfirm={discard}
          onClose={() => setDiscarding(false)}
        >
          Alle Eingaben dieses Trainings werden gelöscht. Die Einheit bleibt
          offen. Das lässt sich nicht rückgängig machen.
        </ConfirmSheet>
      )}
    </main>
  );
}

/** Trainingsmodus: Vollbild ohne Tab-Leiste, Pausen-Timer am unteren Rand. */
export function Training() {
  const { data: workouts } = useQuery("workouts", loadWorkouts);
  const { data: core } = useQuery("core", loadCore);
  const { data: templates } = useQuery("templates", loadTemplates);
  if (!workouts || !core || !templates) return <Loading />;
  const active = workouts.find((w) => w.status === "active");
  if (!active) {
    return (
      <main class="screen">
        <PageHeader
          title="Kein laufendes Training"
          back={{ path: "heute", label: "Heute" }}
        />
        <p class="hint">
          Starte ein Training direkt an einer Kraft-Einheit unter „Heute“.
        </p>
        <a class="text-link" href={href("training/verlauf")}>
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
      templates={templates}
    />
  );
}

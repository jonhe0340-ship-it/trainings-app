import { useState } from 'preact/hooks';
import { newId } from '../../db/ids';
import { loadCore, loadSettings, saveSetting } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { defaultGoals, describeMatch, GOAL_ART_LABELS, MAX_GOAL_NAME, MAX_PER_WEEK, MODE_LABELS, modeAt, withModeChange } from '../../domain/modes';
import type { GoalMatch, TrainingMode, UnitKind, WeeklyGoal } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { useToday } from '../../hooks/useToday';
import { Button, Card, IconButton, Loading, PageHeader, Section, Segmented } from '../../ui/components';
import { Sheet } from '../../ui/Sheet';
import { showUndo } from '../../ui/toast';
import { pickableTypes, UnitPicker } from '../shared/UnitPicker';

const MODE_TEXTS: Record<TrainingMode, string> = {
  plan: 'Einheiten nach deinem Wochenplan; Tages-Streaks.',
  frei: 'Du trägst einfach ein, was du trainierst. Nichts wird als verpasst gezählt. Wochen-Streak: Wochen mit mindestens einem Training.',
  ziele: 'Wie ohne Plan, dazu Ziele pro Woche. Wochen-Streak: Wochen, in denen alle Ziele erreicht sind.',
};

const MODE_ORDER: readonly TrainingMode[] = ['plan', 'frei', 'ziele'];
const ART_ORDER: readonly UnitKind[] = ['kraft', 'lauf', 'sonstiges'];

type MatchKind = GoalMatch['kind'];

/** Ziel anlegen oder bearbeiten. */
function GoalSheet({ core, goal, onClose }: { core: CoreData; goal: WeeklyGoal | null; onClose: () => void }) {
  const initialArt: UnitKind = goal?.match.kind === 'art' ? goal.match.art : 'kraft';
  const initialIds = goal?.match.kind === 'units' ? goal.match.unitTypeIds : [];
  const [name, setName] = useState(goal?.name ?? GOAL_ART_LABELS[initialArt]);
  // Beim Neu-Anlegen folgt der Name der Art, bis man ihn selbst ändert.
  const [nameEdited, setNameEdited] = useState(goal !== null);
  const [perWeek, setPerWeek] = useState(goal?.perWeek ?? 3);
  const [kind, setKind] = useState<MatchKind>(goal?.match.kind ?? 'art');
  const [art, setArt] = useState<UnitKind>(initialArt);
  const [ids, setIds] = useState<string[]>(initialIds);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const nameError = name.trim() === '' ? 'Bitte gib einen Namen ein.' : null;
  const unitsError = kind === 'units' && ids.length === 0 ? 'Wähle mindestens eine Einheit aus.' : null;

  const chooseArt = (next: UnitKind) => {
    setArt(next);
    if (!nameEdited) setName(GOAL_ART_LABELS[next]);
  };

  const save = async () => {
    setTouched(true);
    if (nameError || unitsError) return;
    const match: GoalMatch = kind === 'art' ? { kind: 'art', art } : { kind: 'units', unitTypeIds: ids };
    const next: WeeklyGoal = { id: goal?.id ?? newId(), name: name.trim(), perWeek, match };
    const goals = core.settings.weeklyGoals;
    const list = goal ? goals.map((g) => (g.id === goal.id ? next : g)) : [...goals, next];
    setBusy(true);
    try {
      await saveSetting('weeklyGoals', list, 'Wochenziel');
      onClose();
    } catch {
      setBusy(false); // Fehler wird oben angezeigt; Eingaben bleiben erhalten.
    }
  };

  return (
    <Sheet title={goal ? 'Ziel bearbeiten' : 'Neues Ziel'} onClose={onClose}>
      <label class="field first">
        <span class="field-label">Name</span>
        <input
          type="text"
          value={name}
          maxLength={MAX_GOAL_NAME}
          autocomplete="off"
          aria-invalid={touched && nameError ? 'true' : undefined}
          onInput={(e) => {
            setName(e.currentTarget.value);
            setNameEdited(true);
          }}
          onBlur={() => setTouched(true)}
        />
      </label>
      {touched && nameError && (
        <p class="field-error" role="alert">
          {nameError}
        </p>
      )}
      <div class="field">
        <span class="field-label" id="md-per-week-label">
          Pro Woche
        </span>
        <div class="md-stepper" role="group" aria-labelledby="md-per-week-label">
          <IconButton icon="minus" label="Weniger" disabled={perWeek <= 1} onClick={() => setPerWeek(perWeek - 1)} />
          <span class="md-stepper-value" aria-live="polite">
            {perWeek}× <span class="md-stepper-unit">pro Woche</span>
          </span>
          <IconButton icon="plus" label="Mehr" disabled={perWeek >= MAX_PER_WEEK} onClick={() => setPerWeek(perWeek + 1)} />
        </div>
      </div>
      <div class="field">
        <span class="field-label">Zählt</span>
        <Segmented
          label="Zählt"
          value={kind}
          options={[
            { value: 'art', label: 'Nach Art' },
            { value: 'units', label: 'Einheiten auswählen' },
          ]}
          onChange={setKind}
        />
      </div>
      {kind === 'art' ? (
        <div class="field">
          <Segmented
            label="Art"
            value={art}
            options={ART_ORDER.map((a) => ({ value: a, label: GOAL_ART_LABELS[a] }))}
            onChange={chooseArt}
          />
          <p class="hint">Zählt jede erledigte {GOAL_ART_LABELS[art]}-Einheit.</p>
        </div>
      ) : (
        <>
          <UnitPicker
            label="Einheiten"
            types={pickableTypes(core.unitTypes, initialIds)}
            allTypes={core.unitTypes}
            selected={ids}
            onChange={setIds}
          />
          {touched && unitsError && (
            <p class="field-error" role="alert">
              {unitsError}
            </p>
          )}
        </>
      )}
      <div class="sheet-actions">
        <Button variant="primary" block disabled={busy} onClick={save}>
          Speichern
        </Button>
        <Button block disabled={busy} onClick={onClose}>
          Abbrechen
        </Button>
      </div>
    </Sheet>
  );
}

/** Mehr › Trainingsmodus: mit Wochenplan, ohne Plan oder ohne Plan mit Wochenzielen. */
export function Modus() {
  const today = useToday();
  const { data: core } = useQuery('core', loadCore);
  const [editing, setEditing] = useState<WeeklyGoal | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  if (!core) return <Loading />;

  const { trainingModes, weeklyGoals } = core.settings;
  const mode = modeAt(trainingModes, today);

  const choose = async (next: TrainingMode) => {
    if (next === mode || busy) return;
    setBusy(true);
    try {
      if (next === 'ziele' && weeklyGoals.length === 0) {
        await saveSetting('weeklyGoals', defaultGoals(newId), 'Wochenziele');
      }
      await saveSetting('trainingModes', withModeChange(trainingModes, next, today), 'Trainingsmodus');
    } catch {
      // Fehler wird oben angezeigt.
    } finally {
      setBusy(false);
    }
  };

  const remove = async (goal: WeeklyGoal) => {
    const index = weeklyGoals.findIndex((g) => g.id === goal.id);
    try {
      await saveSetting(
        'weeklyGoals',
        weeklyGoals.filter((g) => g.id !== goal.id),
        'Wochenziel',
      );
    } catch {
      return;
    }
    showUndo(`Ziel „${goal.name}“ gelöscht`, async () => {
      // Mit dem aktuellen Stand zusammenführen, damit Änderungen dazwischen erhalten bleiben.
      const current = (await loadSettings()).weeklyGoals;
      if (current.some((g) => g.id === goal.id)) return;
      const list = [...current];
      list.splice(Math.min(index, list.length), 0, goal);
      await saveSetting('weeklyGoals', list, 'Wochenziel');
    });
  };

  return (
    <main class="screen">
      <PageHeader title="Trainingsmodus" back={{ path: 'mehr', label: 'Mehr' }} />
      <Section
        title="So trainierst du"
        footer="Ein Wechsel gilt ab heute. Frühere Tage bleiben, wie sie waren. Dein Wochenplan bleibt gespeichert – du kannst jederzeit zurückwechseln."
      >
        <fieldset class="md-modes">
          <legend class="visually-hidden">Trainingsmodus</legend>
          {MODE_ORDER.map((m) => (
            <label class={`md-mode${m === mode ? ' selected' : ''}`} key={m}>
              <input
                type="radio"
                name="training-mode"
                value={m}
                checked={m === mode}
                disabled={busy}
                onChange={() => void choose(m)}
              />
              <span class="md-mode-text">
                <span class="md-mode-title">{MODE_LABELS[m]}</span>
                <span class="md-mode-desc">{MODE_TEXTS[m]}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </Section>
      {mode === 'ziele' && (
        <Section title="Wochenziele" footer="Eine erledigte Einheit kann zu mehreren Zielen zählen. Die Woche läuft von Montag bis Sonntag.">
          <Card class="list-card">
            {weeklyGoals.length === 0 ? (
              <p class="hint pad">Noch keine Ziele. Ohne Ziele zählt eine Woche, sobald du einmal trainiert hast.</p>
            ) : (
              weeklyGoals.map((g) => (
                <div class="md-goal" key={g.id}>
                  <button
                    type="button"
                    class="md-goal-main"
                    aria-label={`${g.name} bearbeiten`}
                    aria-describedby={`md-goal-${g.id}`}
                    onClick={() => setEditing(g)}
                  >
                    <span class="md-goal-name">{g.name}</span>
                    <span class="md-goal-meta" id={`md-goal-${g.id}`}>
                      <span>{g.perWeek}× pro Woche</span>
                      <span>Zählt: {describeMatch(g.match, core.unitTypes)}</span>
                    </span>
                  </button>
                  <IconButton icon="trash" label={`${g.name} löschen`} class="md-goal-delete" onClick={() => void remove(g)} />
                </div>
              ))
            )}
          </Card>
          <div class="md-add">
            <Button variant="primary" icon="plus" block onClick={() => setEditing('new')}>
              Ziel hinzufügen
            </Button>
          </div>
        </Section>
      )}
      {editing && <GoalSheet core={core} goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </main>
  );
}

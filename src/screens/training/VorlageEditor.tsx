import { useEffect, useRef, useState } from 'preact/hooks';
import { newId } from '../../db/ids';
import { loadCore } from '../../db/repo';
import type { CoreData } from '../../db/repo';
import { deleteTemplate, duplicateTemplateById, loadTemplates, saveTemplate } from '../../db/templateRepo';
import {
  exerciseVolume,
  formatKg,
  formatReps,
  formatVolume,
  moveItem,
  newExercise,
  parseKg,
  parseReps,
  withAddedSet,
} from '../../domain/templates';
import type { Template, TemplateExercise, TemplateSet } from '../../domain/types';
import { useAutosave } from '../../hooks/useAutosave';
import type { SaveStatus } from '../../hooks/useAutosave';
import { useQuery } from '../../hooks/useQuery';
import { navigate } from '../../router';
import { Button, Card, IconButton, Loading, PageHeader, Section } from '../../ui/components';
import { ConfirmSheet } from '../../ui/ConfirmSheet';
import { Icon } from '../../ui/icons';
import { showUndo } from '../../ui/toast';

const BACK = { path: 'training', label: 'Training' };

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: 'Änderungen werden automatisch gespeichert',
  pending: 'Speichert …',
  saving: 'Speichert …',
  saved: 'Gespeichert',
  error: 'Nicht gespeichert – siehe Meldung oben',
};

/**
 * Zahlenfeld für kg bzw. Wiederholungen. Hält den getippten Text selbst, damit „62,“ beim Tippen
 * stehen bleibt; gespeichert wird nur ein gültiger Wert. Ungültiges wird beim Verlassen verworfen.
 */
function NumberField({
  value,
  kind,
  label,
  onCommit,
}: {
  value: number | null;
  kind: 'kg' | 'reps';
  label: string;
  onCommit: (value: number | null) => void;
}) {
  const format = kind === 'kg' ? formatKg : formatReps;
  const parse = kind === 'kg' ? parseKg : parseReps;
  const [text, setText] = useState(() => format(value));
  const focused = useRef(false);
  const invalid = parse(text) === undefined;

  // Wert von außen geändert (z. B. Satz darüber entfernt): anzeigen, solange hier niemand tippt.
  useEffect(() => {
    if (!focused.current && parse(text) !== value) setText(format(value));
  }, [value]);

  return (
    <input
      type="text"
      inputMode={kind === 'kg' ? 'decimal' : 'numeric'}
      class={`num-input${invalid ? ' invalid' : ''}`}
      aria-label={label}
      aria-invalid={invalid ? 'true' : undefined}
      autocomplete="off"
      placeholder="–"
      value={text}
      onFocus={() => {
        focused.current = true;
      }}
      onInput={(e) => {
        const t = e.currentTarget.value;
        setText(t);
        const parsed = parse(t);
        if (parsed !== undefined && parsed !== value) onCommit(parsed);
      }}
      onBlur={() => {
        focused.current = false;
        if (parse(text) === undefined) setText(format(value));
      }}
    />
  );
}

function isEmptyExercise(e: TemplateExercise): boolean {
  return !e.name.trim() && !e.note && e.sets.every((s) => s.kg === null && s.reps === null);
}

function ExerciseCard({
  ex,
  index,
  count,
  onChange,
  onMove,
  onDelete,
}: {
  ex: TemplateExercise;
  index: number;
  count: number;
  onChange: (next: TemplateExercise) => void;
  onMove: (delta: number) => void;
  onDelete: () => void;
}) {
  const volume = exerciseVolume(ex);
  const label = ex.name.trim() || `Übung ${index + 1}`;
  const setSet = (i: number, patch: Partial<TemplateSet>) =>
    onChange({ ...ex, sets: ex.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  return (
    <div class="card exercise-card" data-exercise={index + 1}>
      <div class="exercise-head">
        <input
          type="text"
          class="exercise-name"
          value={ex.name}
          maxLength={60}
          autocomplete="off"
          placeholder="Name der Übung"
          list="exercise-names"
          autocapitalize="words"
          aria-label={`Übung ${index + 1}: Name`}
          onInput={(e) => onChange({ ...ex, name: e.currentTarget.value })}
        />
        <IconButton icon="chevronUp" label={`${label} nach oben`} disabled={index === 0} onClick={() => onMove(-1)} />
        <IconButton icon="chevronDown" label={`${label} nach unten`} disabled={index === count - 1} onClick={() => onMove(1)} />
        <IconButton icon="trash" label={`${label} löschen`} onClick={onDelete} />
      </div>
      <input
        type="text"
        class="exercise-note"
        value={ex.note ?? ''}
        maxLength={200}
        autocomplete="off"
        placeholder="Notiz (optional)"
        aria-label={`Notiz zu ${label}`}
        onInput={(e) => {
          const note = e.currentTarget.value;
          const { note: _old, ...rest } = ex;
          onChange(note ? { ...rest, note } : rest);
        }}
      />
      <div class="set-grid" role="group" aria-label={`Sätze von ${label}`}>
        <span class="set-h">Satz</span>
        <span class="set-h">kg</span>
        <span class="set-h">Wdh</span>
        <span />
        {ex.sets.map((s, i) => [
          <span class="set-no" key={`n${i}`}>
            {i + 1}
          </span>,
          <NumberField key={`kg${i}`} kind="kg" value={s.kg} label={`${label}, Satz ${i + 1}: kg`} onCommit={(kg) => setSet(i, { kg })} />,
          <NumberField
            key={`r${i}`}
            kind="reps"
            value={s.reps}
            label={`${label}, Satz ${i + 1}: Wiederholungen`}
            onCommit={(reps) => setSet(i, { reps })}
          />,
          <IconButton
            key={`x${i}`}
            icon="close"
            label={`${label}: Satz ${i + 1} entfernen`}
            onClick={() => onChange({ ...ex, sets: ex.sets.filter((_, j) => j !== i) })}
          />,
        ])}
      </div>
      <div class="exercise-foot">
        <Button variant="plain" icon="plus" aria-label={`${label}: Satz hinzufügen`} onClick={() => onChange(withAddedSet(ex))}>
          Satz
        </Button>
        {volume > 0 && <span class="exercise-volume">{formatVolume(volume)} kg Volumen</span>}
      </div>
    </div>
  );
}

function Editor({ initial, core, exerciseNames }: { initial: Template; core: CoreData; exerciseNames: string[] }) {
  const [draft, setDraft] = useState(initial);
  const latest = useRef(initial);
  const { status, update, flush, cancel } = useAutosave(saveTemplate);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const change = (fn: (t: Template) => Template) => {
    const next = fn(latest.current);
    latest.current = next;
    setDraft(next);
    update(next);
  };
  const setExercise = (id: string, next: TemplateExercise) =>
    change((t) => ({ ...t, exercises: t.exercises.map((e) => (e.id === id ? next : e)) }));

  /** Sofort löschen, mit „Rückgängig“ statt Rückfrage – geht schneller und verliert nichts. */
  const removeExercise = (index: number) => {
    const removed = latest.current.exercises[index];
    if (!removed) return;
    change((t) => ({ ...t, exercises: t.exercises.filter((e) => e.id !== removed.id) }));
    if (isEmptyExercise(removed)) return;
    showUndo(`${removed.name.trim() || 'Übung'} gelöscht`, () =>
      change((t) => {
        const exercises = [...t.exercises];
        exercises.splice(Math.min(index, exercises.length), 0, removed);
        return { ...t, exercises };
      }),
    );
  };

  const types = core.unitTypes.filter((u) => (u.kind === 'kraft' && !u.archived) || u.id === draft.unitTypeId);

  const duplicate = async () => {
    setBusy(true);
    try {
      await flush();
      const copy = await duplicateTemplateById(draft.id);
      navigate(`training/vorlage/${copy.id}`);
    } catch {
      setBusy(false);
    }
  };

  const remove = async () => {
    cancel();
    await deleteTemplate(draft.id);
    navigate('training');
  };

  return (
    <main class="screen">
      <PageHeader title={draft.name.trim() || 'Vorlage'} subtitle={STATUS_TEXT[status]} back={BACK} />
      <Section>
        <Card class="pad">
          <label class="field first">
            <span class="field-label">Name</span>
            <input
              type="text"
              value={draft.name}
              maxLength={40}
              autocomplete="off"
              onInput={(e) => {
                const name = e.currentTarget.value;
                change((t) => ({ ...t, name }));
              }}
            />
          </label>
          <label class="field">
            <span class="field-label">Einheit</span>
            <span class="select-wrap">
              <select
                value={draft.unitTypeId}
                onChange={(e) => {
                  const unitTypeId = e.currentTarget.value;
                  change((t) => ({ ...t, unitTypeId }));
                }}
              >
                {types.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" size={18} class="select-icon" />
            </span>
          </label>
        </Card>
      </Section>

      <Section title="Übungen" footer="kg leer lassen = Körpergewicht; dann zählen die Wiederholungen.">
        <div class="stack">
          {draft.exercises.map((ex, i) => (
            <ExerciseCard
              key={ex.id}
              ex={ex}
              index={i}
              count={draft.exercises.length}
              onChange={(next) => setExercise(ex.id, next)}
              onMove={(delta) => change((t) => ({ ...t, exercises: moveItem(t.exercises, i, delta) }))}
              onDelete={() => removeExercise(i)}
            />
          ))}
          <datalist id="exercise-names">
            {exerciseNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          {draft.exercises.length === 0 && <p class="hint">Noch keine Übungen.</p>}
          <Button icon="plus" block onClick={() => change((t) => ({ ...t, exercises: [...t.exercises, newExercise(newId())] }))}>
            Übung hinzufügen
          </Button>
        </div>
      </Section>

      <Section>
        <div class="stack">
          <Button icon="copy" block disabled={busy} onClick={duplicate}>
            Duplizieren
          </Button>
          <Button variant="danger" icon="trash" block disabled={busy} onClick={() => setConfirmDelete(true)}>
            Vorlage löschen
          </Button>
        </div>
      </Section>

      {confirmDelete && (
        <ConfirmSheet title="Vorlage löschen?" confirmLabel="Löschen" onConfirm={remove} onClose={() => setConfirmDelete(false)}>
          „{draft.name.trim() || 'Ohne Namen'}“ wird mit allen Übungen gelöscht. Das lässt sich nicht rückgängig machen.
        </ConfirmSheet>
      )}
    </main>
  );
}

/** Vorlage bearbeiten. Speichert automatisch. */
export function VorlageEditor({ id }: { id: string }) {
  const templates = useQuery('templates', loadTemplates);
  const { data: core } = useQuery('core', loadCore);
  const found = templates.data?.find((t) => t.id === id);

  if (!core || !templates.data || (!found && templates.loading)) return <Loading />;
  if (!found) {
    return (
      <main class="screen">
        <PageHeader title="Vorlage nicht gefunden" back={BACK} />
        <p class="hint">Sie wurde vielleicht gelöscht.</p>
      </main>
    );
  }
  // Vorschläge für Übungsnamen aus allen Vorlagen: gleiche Schreibweise = später vergleichbar in der Analyse.
  const exerciseNames = [...new Set(templates.data.flatMap((t) => t.exercises.map((e) => e.name.trim())).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, 'de'),
  );
  return <Editor key={id} initial={found} core={core} exerciseNames={exerciseNames} />;
}

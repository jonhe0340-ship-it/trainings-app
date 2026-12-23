import { useState } from 'preact/hooks';
import { clearEntry, markDone, restoreEntry } from '../../db/repo';
import { deleteRunAndEntry } from '../../db/runRepo';
import { deleteWorkoutAndEntry } from '../../db/workoutRepo';
import type { DateKey, Entry, Run, UnitType, Workout } from '../../domain/types';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/components';
import { showUndo } from '../../ui/toast';

/*
 * ⋯-Menü einer Einheit auf Heute (und in der Tagesansicht). Statt eines Abhak-Kreises, den man
 * leicht aus Versehen trifft: Löschen und Neu anfangen nur hier, mit Rückfrage.
 */

export function UnitMenuSheet({
  unit,
  date,
  today,
  entry,
  workout,
  run,
  canMark,
  onEditPlan,
  editLabel,
  onSkip,
  onStart,
  onClose,
}: {
  unit: UnitType;
  date: DateKey;
  today: DateKey;
  entry: Entry | undefined;
  /** Gespeichertes Training dieser Einheit an diesem Tag (falls eines). */
  workout: Workout | undefined;
  /** Gespeicherter Lauf dieser Einheit an diesem Tag (falls einer). */
  run: Run | undefined;
  /** Darf ohne Training bzw. Lauf als erledigt eingetragen werden. */
  canMark: boolean;
  /** Einheiten dieses Tages ändern, z. B. diese herausnehmen. Dadurch ist das Menü nie leer. */
  onEditPlan?: () => void;
  editLabel: string;
  onSkip?: () => void;
  onStart: () => void;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState<'delete' | 'restart' | null>(null);
  const [busy, setBusy] = useState(false);
  const done = entry?.status === 'done';
  const canRestart = done && unit.kind === 'kraft' && date === today;
  const saved = workout ? 'Training' : run ? 'Lauf' : null;

  /** Führt eine Änderung aus und schließt das Blatt – auch bei Fehlern, denn die Meldung steht oben auf der Seite. */
  const perform = async (fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    let ok = true;
    try {
      await fn();
    } catch {
      ok = false;
    }
    onClose();
    if (ok) after?.();
  };

  /** Training bzw. Lauf (falls vorhanden) und den Eintrag entfernen – die Einheit ist danach wieder offen. */
  const reset = () => {
    if (workout) return deleteWorkoutAndEntry(workout.id);
    if (run) return deleteRunAndEntry(run.id);
    return clearEntry(date, unit.id);
  };
  const undoable = (text: string) => () => showUndo(text, () => restoreEntry(date, unit.id, entry));

  if (confirm) {
    const restart = confirm === 'restart';
    return (
      <Sheet title={restart ? `${unit.name} neu anfangen?` : `${unit.name} löschen?`} onClose={onClose}>
        <p>
          {workout && 'Das gespeicherte Training mit allen Sätzen wird gelöscht. Das lässt sich nicht rückgängig machen.'}
          {run && 'Der gespeicherte Lauf wird gelöscht. Das lässt sich nicht rückgängig machen.'}
          {!saved && 'Der Eintrag wird entfernt.'}
          {restart ? ' Danach startest du ein neues Training.' : ' Die Einheit ist danach wieder offen.'}
        </p>
        <div class="sheet-actions">
          <Button variant="danger" block disabled={busy} onClick={() => perform(reset, restart ? onStart : undefined)}>
            {restart ? 'Löschen und neu starten' : 'Löschen'}
          </Button>
          <Button block disabled={busy} onClick={() => setConfirm(null)}>
            Abbrechen
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={unit.name} onClose={onClose}>
      <div class="sheet-actions">
        {canRestart && (
          <Button icon="refresh" block onClick={() => setConfirm('restart')}>
            Neu anfangen
          </Button>
        )}
        {done && saved && (
          <Button icon="trash" variant="danger" block onClick={() => setConfirm('delete')}>
            {saved} löschen
          </Button>
        )}
        {done && !saved && (
          <Button icon="close" block disabled={busy} onClick={() => perform(reset, undoable(`${unit.name}: wieder offen`))}>
            Rückgängig machen
          </Button>
        )}
        {canMark && (
          <Button
            icon="check"
            block
            disabled={busy}
            onClick={() => perform(() => markDone(date, unit.id), undoable(`${unit.name}: als erledigt eingetragen`))}
          >
            Als erledigt eintragen
          </Button>
        )}
        {!done && onSkip && (
          <Button
            icon="skip"
            block
            onClick={() => {
              onClose();
              onSkip();
            }}
          >
            {entry?.status === 'skipped' ? 'Überspringen bearbeiten' : 'Überspringen'}
          </Button>
        )}
        {!done && onEditPlan && (
          <Button
            icon="pencil"
            block
            onClick={() => {
              onClose();
              onEditPlan();
            }}
          >
            {editLabel}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

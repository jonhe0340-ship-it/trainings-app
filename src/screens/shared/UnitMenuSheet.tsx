import { useState } from 'preact/hooks';
import { clearEntry, markDone } from '../../db/repo';
import { deleteWorkoutAndEntry } from '../../db/workoutRepo';
import type { DateKey, Entry, UnitType, Workout } from '../../domain/types';
import { Sheet } from '../../ui/Sheet';
import { Button } from '../../ui/components';

/*
 * ⋯-Menü einer Kraft-Einheit auf Heute (und in der Tagesansicht). Statt eines Abhak-Kreises,
 * den man leicht aus Versehen trifft: Löschen und Neu anfangen nur hier, mit Rückfrage.
 */

export function UnitMenuSheet({
  unit,
  date,
  today,
  entry,
  workout,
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
  onSkip?: () => void;
  onStart: () => void;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState<'delete' | 'restart' | null>(null);
  const [busy, setBusy] = useState(false);
  const done = entry?.status === 'done';
  const isToday = date === today;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      setBusy(false); // Fehler wird oben angezeigt.
    }
  };

  /** Training (falls vorhanden) und Abhaken entfernen – die Einheit ist danach wieder offen. */
  const reset = () => (workout ? deleteWorkoutAndEntry(workout.id) : clearEntry(date, unit.id));

  if (confirm) {
    const restart = confirm === 'restart';
    return (
      <Sheet title={restart ? `${unit.name} neu anfangen?` : `${unit.name} löschen?`} onClose={onClose}>
        <p>
          {workout
            ? 'Das gespeicherte Training mit allen Sätzen wird gelöscht. Das lässt sich nicht rückgängig machen.'
            : 'Das Abhaken wird entfernt.'}
          {restart ? ' Danach startest du ein neues Training.' : ' Die Einheit ist danach wieder offen.'}
        </p>
        <div class="sheet-actions">
          <Button
            variant="danger"
            block
            disabled={busy}
            onClick={() =>
              run(async () => {
                await reset();
                onClose();
                if (restart) onStart();
              })
            }
          >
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
        {done && isToday && (
          <Button icon="refresh" block onClick={() => setConfirm('restart')}>
            Neu anfangen
          </Button>
        )}
        {done && (
          <Button icon="trash" variant="danger" block onClick={() => setConfirm('delete')}>
            {workout ? 'Training löschen' : 'Abhaken zurücknehmen'}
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
        {/* Vergangene Tage: dort kann kein Training mehr gestartet werden – nachträglich abhaken geht hier. */}
        {!entry && date < today && (
          <Button
            icon="check"
            block
            disabled={busy}
            onClick={() =>
              run(async () => {
                await markDone(date, unit.id);
                onClose();
              })
            }
          >
            Ohne Training abhaken
          </Button>
        )}
      </div>
    </Sheet>
  );
}

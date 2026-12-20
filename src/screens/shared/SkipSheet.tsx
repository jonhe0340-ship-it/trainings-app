import { useState } from 'preact/hooks';
import { clearEntry, markSkipped, restoreEntry } from '../../db/repo';
import { showUndo } from '../../ui/toast';
import { SKIP_REASONS } from '../../domain/types';
import type { DateKey, Entry, SkipReason, UnitType } from '../../domain/types';
import { Button } from '../../ui/components';
import { Sheet } from '../../ui/Sheet';

/** Überspringen mit Grund und optionaler Notiz; bearbeitet auch einen vorhandenen Eintrag. */
export function SkipSheet({
  date,
  unit,
  entry,
  onClose,
}: {
  date: DateKey;
  unit: UnitType;
  entry: Entry | undefined;
  onClose: () => void;
}) {
  const skipped = entry?.status === 'skipped' ? entry : undefined;
  const [reason, setReason] = useState<SkipReason | undefined>(skipped?.reason);
  const [note, setNote] = useState(skipped?.note ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await markSkipped(date, unit.id, reason, note);
      onClose();
      showUndo(`${unit.name} übersprungen`, () => restoreEntry(date, unit.id, entry));
    } catch {
      setBusy(false); // Fehler wird oben angezeigt; Eingaben bleiben erhalten.
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await clearEntry(date, unit.id);
      onClose();
      showUndo(`${unit.name}: Eintrag entfernt`, () => restoreEntry(date, unit.id, entry));
    } catch {
      setBusy(false);
    }
  };

  return (
    <Sheet title={`${unit.name} überspringen`} onClose={onClose}>
      <fieldset class="reason-grid">
        <legend class="field-label">Grund</legend>
        {SKIP_REASONS.map((r) => (
          <label class={`reason-option ${reason === r.id ? 'selected' : ''}`} key={r.id}>
            <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} />
            <span>{r.label}</span>
          </label>
        ))}
      </fieldset>
      {reason === 'andererTag' && (
        <p class="hint">Diese Einheit zählt dann nirgends – nicht in Statistik, Wochenübersicht, Kalender oder Streaks.</p>
      )}
      {(reason === 'krank' || reason === 'verletzt') && <p class="hint">Krank und Verletzt zählen bei der Streak nicht als Pause.</p>}
      <label class="field">
        <span class="field-label">Notiz (optional)</span>
        <textarea rows={3} value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={500} />
      </label>
      <div class="sheet-actions">
        <Button variant="primary" block disabled={!reason || busy} onClick={save}>
          Speichern
        </Button>
        {entry && (
          <Button variant="danger" block disabled={busy} onClick={remove}>
            {entry.status === 'done' ? 'Abhaken zurücknehmen' : 'Eintrag entfernen'}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

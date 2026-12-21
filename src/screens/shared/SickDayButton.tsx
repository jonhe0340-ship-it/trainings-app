import { useState } from 'preact/hooks';
import { setSickDay } from '../../db/dayNoteRepo';
import { formatDayMonth } from '../../domain/dates';
import { SICK_LABELS } from '../../domain/dayNotes';
import type { DateKey, SickReason } from '../../domain/types';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Sheet';
import { showUndo } from '../../ui/toast';

const REASONS: readonly SickReason[] = ['krank', 'verletzt'];

/** „Heute krank“ bzw. für vergangene Tage nur „Krank“. */
export function sickTitle(reason: SickReason, date: DateKey, today: DateKey): string {
  return date === today ? `Heute ${SICK_LABELS[reason].toLowerCase()}` : SICK_LABELS[reason];
}

/**
 * Unauffälliger Knopf „Krank / Verletzt“ für einen ganzen Tag (nur heute oder vergangen).
 * `openUnitIds`: geplante Einheiten ohne Eintrag – sie werden mit diesem Grund übersprungen.
 */
export function SickDayButton({
  date,
  today,
  openUnitIds,
}: {
  date: DateKey;
  today: DateKey;
  openUnitIds: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const choose = async (reason: SickReason) => {
    setBusy(true);
    try {
      await setSickDay(date, reason, openUnitIds);
      setOpen(false);
      showUndo(`${SICK_LABELS[reason]} eingetragen`, () => setSickDay(date, null));
    } catch {
      // Fehler wird oben angezeigt.
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" class="btn btn-plain sk-open" onClick={() => setOpen(true)}>
        <Icon name="rest" size={18} />
        <span>Krank / Verletzt</span>
      </button>
      {open && (
        <Sheet
          title={date === today ? 'Heute nicht trainieren?' : `Am ${formatDayMonth(date)} nicht trainiert?`}
          onClose={() => setOpen(false)}
        >
          <div class="sk-choices" role="group" aria-label="Grund">
            {REASONS.map((r) => (
              <button type="button" key={r} class="sk-choice" disabled={busy} onClick={() => choose(r)}>
                {SICK_LABELS[r]}
              </button>
            ))}
          </div>
          <p class="hint sk-explain">
            Der ganze Tag zählt als krank bzw. verletzt. Die Streak bleibt eingefroren und verbraucht keine Pausentage.
            {openUnitIds.length > 0 && ' Offene Einheiten werden übersprungen.'}
          </p>
        </Sheet>
      )}
    </>
  );
}

/**
 * Deutlich sichtbare Zeile, wenn der Tag als krank/verletzt markiert ist, mit „Zurücknehmen“.
 * `autoSkippedIds`: Einheiten, die der Knopf übersprungen hat (für „Rückgängig“).
 */
export function SickDayBanner({
  date,
  today,
  reason,
  trained,
  autoSkippedIds,
}: {
  date: DateKey;
  today: DateKey;
  reason: SickReason;
  trained: boolean;
  autoSkippedIds: readonly string[];
}) {
  const [busy, setBusy] = useState(false);

  const revert = async () => {
    setBusy(true);
    try {
      await setSickDay(date, null);
      showUndo(`${SICK_LABELS[reason]} zurückgenommen`, () => setSickDay(date, reason, autoSkippedIds));
    } catch {
      // Fehler wird oben angezeigt.
    } finally {
      setBusy(false);
    }
  };

  const text = trained
    ? 'Trotzdem trainiert – zählt als Trainingstag.'
    : date === today
      ? 'Heute kein Training. Die Streak ist pausiert.'
      : 'Kein Training an diesem Tag. Die Streak war pausiert.';

  return (
    <div class="sk-banner" data-sick={reason}>
      <span class="sk-icon">
        <Icon name="rest" size={22} />
      </span>
      <div class="sk-text">
        <strong class="sk-title">{sickTitle(reason, date, today)}</strong>
        <p class="sk-sub">{text}</p>
      </div>
      <button type="button" class="btn btn-plain sk-revert" aria-label="Krank/Verletzt zurücknehmen" disabled={busy} onClick={revert}>
        Zurücknehmen
      </button>
    </div>
  );
}

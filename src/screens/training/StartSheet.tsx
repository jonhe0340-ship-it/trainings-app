import { useState } from 'preact/hooks';
import { startWorkout } from '../../db/workoutRepo';
import { formatTime } from '../../domain/dates';
import { describeStats } from '../../domain/templates';
import type { DateKey, Template, UnitType, Workout } from '../../domain/types';
import { lastUsedAt, lastUsedText, suggestTemplate } from '../../domain/workouts';
import { navigate } from '../../router';
import { Button } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/Sheet';

/**
 * Training für eine Einheit starten: Vorlage wählen. Bei mehreren steht die am längsten
 * nicht benutzte oben (Wechsel A/B). Läuft schon ein Training, geht es stattdessen dorthin.
 */
export function StartSheet({
  unit,
  date,
  templates,
  workouts,
  onClose,
}: {
  unit: UnitType;
  date: DateKey;
  templates: readonly Template[];
  workouts: readonly Workout[];
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const active = workouts.find((w) => w.status === 'active');
  const own = templates.filter((t) => t.unitTypeId === unit.id);
  const suggested = suggestTemplate(own, workouts);
  const ordered = suggested ? [suggested, ...own.filter((t) => t.id !== suggested.id)] : own;
  const now = Date.now();

  /** Blatt schließen und weiter – sonst steht es beim Zurückkommen noch offen da. */
  const go = (route: string) => {
    onClose();
    navigate(route);
  };

  const start = async (template: Template | null) => {
    setBusy(true);
    try {
      await startWorkout({ date, unitTypeId: unit.id, template, title: template?.name.trim() || unit.name });
      go('training/laufend');
    } catch {
      setBusy(false); // Fehler wird oben angezeigt.
    }
  };

  if (active) {
    return (
      <Sheet title={`${unit.name} starten`} onClose={onClose}>
        <p>
          Es läuft schon ein Training: {active.title || 'Training'} (seit {formatTime(active.startedAt)}). Beende oder verwirf es
          zuerst.
        </p>
        <div class="sheet-actions">
          <Button variant="primary" icon="play" block onClick={() => go('training/laufend')}>
            Zum laufenden Training
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={`${unit.name} starten`} onClose={onClose}>
      {ordered.length > 0 ? (
        <div class="start-list">
          {ordered.map((t) => (
            <button
              key={t.id}
              type="button"
              class={`start-option${t === suggested && ordered.length > 1 ? ' is-suggested' : ''}`}
              disabled={busy}
              aria-label={`${t.name.trim() || 'Ohne Namen'} starten`}
              onClick={() => start(t)}
            >
              <span class="start-text">
                <span class="start-name">
                  {t.name.trim() || 'Ohne Namen'}
                  {t === suggested && ordered.length > 1 && <span class="badge">Vorschlag</span>}
                </span>
                <span class="start-meta">
                  {describeStats(t)} · {lastUsedText(lastUsedAt(t.id, workouts), now)}
                </span>
              </span>
              <Icon name="play" size={20} />
            </button>
          ))}
        </div>
      ) : (
        <p>Für {unit.name} sind noch keine Übungen festgelegt. Du kannst trotzdem starten und die Übungen unterwegs eintragen.</p>
      )}
      <div class="sheet-actions">
        <Button block icon="plus" disabled={busy} onClick={() => start(null)}>
          {ordered.length > 0 ? 'Leer starten' : 'Starten'}
        </Button>
        {ordered.length === 0 && (
          <Button variant="plain" block onClick={() => go('training')}>
            Übungen festlegen
          </Button>
        )}
      </div>
    </Sheet>
  );
}

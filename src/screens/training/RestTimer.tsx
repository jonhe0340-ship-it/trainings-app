import { useEffect, useRef } from 'preact/hooks';
import type { RestState } from '../../domain/types';
import { MAX_REST, MIN_REST, REST_STEP, formatClock, restRemaining } from '../../domain/workouts';
import { useNow } from '../../hooks/useNow';
import { Icon } from '../../ui/icons';
import { playRestDone } from '../../ui/sound';

/*
 * Pausen-Timer. Gerechnet wird immer mit dem gespeicherten Endzeitpunkt der Pause:
 * Ist der Bildschirm gesperrt oder die App im Hintergrund, stimmt die Anzeige beim Zurückkommen sofort.
 */

/**
 * Spielt den Signalton, wenn eine Pause endet – überall in der App, nicht nur im Trainingsmodus.
 * Lief die App beim Ende im Hintergrund, kommt kein verspäteter Ton; die Anzeige zeigt „Pause vorbei“.
 */
export function RestBeeper({ rest, enabled = true }: { rest: RestState | null; enabled?: boolean }) {
  const now = useNow(rest ? 250 : 60_000);
  const handled = useRef<number | null>(null);
  const over = rest ? restRemaining(rest, now) <= 0 : false;
  useEffect(() => {
    if (!rest || !over || handled.current === rest.endsAt) return;
    handled.current = rest.endsAt;
    // Pausen-Timer unter Mehr ausgeschaltet: auch eine noch laufende Pause endet still.
    if (enabled && document.visibilityState === 'visible' && Date.now() - rest.endsAt < 3000) playRestDone();
  }, [rest?.endsAt, over]);
  return null;
}

/** Leiste am unteren Rand des Trainingsmodus. */
export function RestBar({
  rest,
  defaultSeconds,
  onAdjust,
  onEnd,
  onDefaultAdjust,
}: {
  rest: RestState | null;
  defaultSeconds: number;
  onAdjust: (deltaSeconds: number) => void;
  onEnd: () => void;
  onDefaultAdjust: (deltaSeconds: number) => void;
}) {
  const now = useNow(rest ? 250 : 60_000);
  const remaining = rest ? restRemaining(rest, now) : 0;
  const state = !rest ? 'idle' : remaining > 0 ? 'running' : 'over';

  return (
    <div class={`rest-bar is-${state}`}>
      <span class="visually-hidden" aria-live="polite">
        {state === 'running' ? 'Pause läuft' : state === 'over' ? 'Pause vorbei' : ''}
      </span>
      {state === 'running' && rest && (
        <>
          <div class="rest-track" aria-hidden="true">
            <div class="rest-fill" style={{ transform: `scaleX(${Math.min(1, remaining / (rest.seconds * 1000))})` }} />
          </div>
          <div class="rest-info">
            <span class="rest-label">Pause</span>
            <span class="rest-time" role="timer" aria-label="Restliche Pause">
              {formatClock(Math.ceil(remaining / 1000))}
            </span>
          </div>
          <button type="button" class="rest-btn" aria-label="Pause 15 Sekunden kürzer" onClick={() => onAdjust(-REST_STEP)}>
            −15
          </button>
          <button type="button" class="rest-btn" aria-label="Pause 15 Sekunden länger" onClick={() => onAdjust(REST_STEP)}>
            +15
          </button>
          <button type="button" class="rest-btn rest-end" aria-label="Pause beenden" onClick={onEnd}>
            Fertig
          </button>
        </>
      )}
      {state === 'over' && (
        <>
          <span class="rest-icon">
            <Icon name="timer" size={22} />
          </span>
          <div class="rest-info">
            <span class="rest-label">Pause vorbei</span>
            <span class="rest-time" aria-label="Seit dem Ende der Pause">
              +{formatClock(Math.floor(-remaining / 1000))}
            </span>
          </div>
          <button type="button" class="rest-btn rest-end" aria-label="Hinweis schließen" onClick={onEnd}>
            OK
          </button>
        </>
      )}
      {state === 'idle' && (
        <>
          <span class="rest-icon">
            <Icon name="timer" size={22} />
          </span>
          <div class="rest-info">
            <span class="rest-label">Pause nach jedem Satz</span>
            <span class="rest-time">{formatClock(defaultSeconds)}</span>
          </div>
          <button
            type="button"
            class="rest-btn"
            aria-label="Pausenzeit 15 Sekunden kürzer"
            disabled={defaultSeconds <= MIN_REST}
            onClick={() => onDefaultAdjust(-REST_STEP)}
          >
            −15
          </button>
          <button
            type="button"
            class="rest-btn"
            aria-label="Pausenzeit 15 Sekunden länger"
            disabled={defaultSeconds >= MAX_REST}
            onClick={() => onDefaultAdjust(REST_STEP)}
          >
            +15
          </button>
        </>
      )}
    </div>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { useOnline } from '../hooks/useOnline';
import { dismissError, getErrors, subscribeErrors } from '../db/errors';
import type { AppError } from '../db/errors';
import { applyUpdate, useNeedRefresh } from '../pwa';
import { Button } from './components';
import { Icon } from './icons';
import { getToast, hideToast, subscribeToast } from './toast';
import type { Toast } from './toast';
import type { Workout } from '../domain/types';
import { formatClock, restRemaining } from '../domain/workouts';
import { useNow } from '../hooks/useNow';
import { href } from '../router';

/** Fehler bleiben sichtbar, bis sie weggetippt werden. */
export function ErrorBanners() {
  const [errors, setErrors] = useState<readonly AppError[]>(getErrors);
  useEffect(() => subscribeErrors(setErrors), []);
  if (errors.length === 0) return null;
  return (
    <div class="error-stack" role="alert" aria-live="assertive">
      {errors.map((e) => (
        <div class="error-item" key={e.id}>
          <Icon name="alert" />
          <div class="error-text">
            <strong>{e.message}</strong>
            {e.detail && <span>{e.detail}</span>}
          </div>
          <button type="button" class="error-dismiss" onClick={() => dismissError(e.id)}>
            OK
          </button>
        </div>
      ))}
    </div>
  );
}

function ToastView() {
  const [toast, setToast] = useState<Toast | null>(getToast);
  useEffect(() => subscribeToast(setToast), []);
  // „Rückgängig“ gilt nur für die Ansicht, in der es passiert ist.
  useEffect(() => {
    window.addEventListener('hashchange', hideToast);
    return () => window.removeEventListener('hashchange', hideToast);
  }, []);
  if (!toast) return null;
  const run = async () => {
    hideToast();
    try {
      await toast.action?.run();
    } catch {
      // Fehler meldet die Datenbankschicht oben.
    }
  };
  return (
    <div class="toast" key={toast.id}>
      <span class="toast-text">{toast.text}</span>
      {toast.action && (
        <button type="button" class="toast-action" onClick={run}>
          {toast.action.label}
        </button>
      )}
    </div>
  );
}

function UpdateBanner() {
  const needRefresh = useNeedRefresh();
  if (!needRefresh) return null;
  return (
    <div class="update-banner">
      <Icon name="refresh" />
      <span>Neue Version verfügbar</span>
      <Button variant="primary" onClick={applyUpdate}>
        Jetzt laden
      </Button>
    </div>
  );
}

/** Laufendes Training, von jeder Ansicht aus mit einem Tipp erreichbar – mit Restpause, falls eine läuft. */
function ResumeBar({ workout }: { workout: Workout }) {
  const now = useNow(1000);
  const rest = workout.rest ? restRemaining(workout.rest, now) : null;
  return (
    <a class="resume-bar" href={href('training/laufend')}>
      <span class="resume-icon">
        <Icon name="training" size={22} />
      </span>
      <span class="resume-text">
        <strong>{workout.title || 'Training'} läuft</strong>
        <span>
          {formatClock((now - workout.startedAt) / 1000)}
          {rest !== null && (rest > 0 ? ` · Pause ${formatClock(Math.ceil(rest / 1000))}` : ' · Pause vorbei')}
        </span>
      </span>
      <span class="resume-go">
        Fortsetzen
        <Icon name="chevronRight" size={18} />
      </span>
    </a>
  );
}

/** Dezenter Hinweis, solange kein Internet da ist. Die App funktioniert trotzdem vollständig. */
function OfflinePill() {
  const online = useOnline();
  if (online) return null;
  return (
    <div class="offline-pill">
      <span class="offline-dot" aria-hidden="true" />
      Offline – alles funktioniert weiter
    </div>
  );
}

/** Unterer Bereich über der Tab-Leiste bzw. dem Pausen-Timer: Hinweise, Update-Meldung, laufendes Training. */
export function BottomStack({ resume, overRestBar = false }: { resume?: Workout; overRestBar?: boolean }) {
  return (
    <div class={`bottom-stack${overRestBar ? ' over-rest-bar' : ''}`}>
      <div class="bottom-stack-live" role="status" aria-live="polite">
        <OfflinePill />
        <ToastView />
        {/* Während des Trainings kein „Neu laden“ – die Meldung kommt danach wieder. */}
        {!overRestBar && <UpdateBanner />}
      </div>
      {resume && <ResumeBar workout={resume} />}
    </div>
  );
}

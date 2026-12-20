import { useEffect, useState } from 'preact/hooks';
import { dismissError, getErrors, subscribeErrors } from '../db/errors';
import type { AppError } from '../db/errors';
import { applyUpdate, useNeedRefresh } from '../pwa';
import { Button } from './components';
import { Icon } from './icons';
import { getToast, hideToast, subscribeToast } from './toast';
import type { Toast } from './toast';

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
      <span>Neue Version verfügbar.</span>
      <Button variant="primary" onClick={applyUpdate}>
        Neu laden
      </Button>
    </div>
  );
}

/** Unterer Bereich über der Tab-Leiste: Hinweise und Update-Meldung. */
export function BottomStack() {
  return (
    <div class="bottom-stack" role="status" aria-live="polite">
      <ToastView />
      <UpdateBanner />
    </div>
  );
}

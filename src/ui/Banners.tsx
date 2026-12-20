import { useEffect, useState } from 'preact/hooks';
import { dismissError, getErrors, subscribeErrors } from '../db/errors';
import type { AppError } from '../db/errors';
import { applyUpdate, useNeedRefresh } from '../pwa';
import { Button } from './components';
import { Icon } from './icons';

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

export function UpdateBanner() {
  const needRefresh = useNeedRefresh();
  if (!needRefresh) return null;
  return (
    <div class="update-banner" role="status">
      <Icon name="refresh" />
      <span>Neue Version verfügbar.</span>
      <Button variant="primary" onClick={applyUpdate}>
        Neu laden
      </Button>
    </div>
  );
}

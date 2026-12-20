import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/**
 * Speichert Änderungen automatisch nach kurzer Pause.
 * Spätestens beim Verlassen der Ansicht, beim Wechsel in eine andere App oder beim Schließen
 * wird sofort gespeichert. Schlägt das Speichern fehl, bleibt die Änderung vorgemerkt und wird
 * beim nächsten Anlass erneut versucht (der Fehler selbst erscheint oben als Meldung).
 */
export function useAutosave<T>(save: (value: T) => Promise<void>, delayMs = 500) {
  const pending = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveRef = useRef(save);
  saveRef.current = save;
  const [status, setStatus] = useState<SaveStatus>('idle');

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const value = pending.current;
    if (value === null) return;
    pending.current = null;
    setStatus('saving');
    try {
      await saveRef.current(value);
      setStatus(pending.current === null ? 'saved' : 'pending');
    } catch {
      if (pending.current === null) pending.current = value;
      setStatus('error');
    }
  }, []);

  const update = useCallback(
    (value: T) => {
      pending.current = value;
      setStatus('pending');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delayMs);
    },
    [flush, delayMs],
  );

  /** Vorgemerkte Änderung verwerfen (z. B. vor dem Löschen). */
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    pending.current = null;
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    const onPageHide = () => void flush();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      void flush();
    };
  }, [flush]);

  return { status, update, flush, cancel };
}

import { useEffect, useState } from 'preact/hooks';

/**
 * Aktuelle Uhrzeit (ms), aktualisiert im angegebenen Takt und sofort, wenn die App wieder
 * sichtbar wird. Anzeigen rechnen immer mit der echten Uhrzeit, nie mit gezählten Ticks –
 * so stimmt alles auch nach gesperrtem Bildschirm.
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [intervalMs]);
  return now;
}

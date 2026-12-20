import { useEffect } from 'preact/hooks';

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}

/**
 * Hält den Bildschirm wach, solange `active` gilt (Wake Lock API, Safari ab iOS 16.4).
 * Wird die App verlassen, gibt das System die Sperre frei; beim Zurückkehren wird sie neu angefordert.
 * Ohne Unterstützung passiert einfach nichts – der Timer läuft über Zeitstempel trotzdem richtig.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!active || !api) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let stopped = false;

    const request = async () => {
      if (stopped || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return;
      try {
        sentinel = await api.request('screen');
        if (stopped) void sentinel.release();
      } catch {
        // Abgelehnt (z. B. Stromsparmodus): Bildschirm darf dann wie gewohnt ausgehen.
      }
    };

    const onVisibility = () => void request();
    document.addEventListener('visibilitychange', onVisibility);
    void request();
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
    };
  }, [active]);
}

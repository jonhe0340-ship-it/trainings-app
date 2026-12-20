import { useEffect, useRef, useState } from 'preact/hooks';
import { saveSetting } from '../db/repo';
import { clampRestSeconds } from '../domain/workouts';

/**
 * Standard-Pausenzeit lesen und ändern. Zeigt eine Änderung sofort an, auch bevor sie gespeichert
 * ist – so geht beim schnellen Mehrfach-Tippen auf „+15“ kein Schritt verloren.
 */
export function useRestSeconds(stored: number): [number, (deltaSeconds: number) => void] {
  const saved = clampRestSeconds(stored);
  const [local, setLocal] = useState<number | null>(null);
  const latest = useRef(saved);
  const value = local ?? saved;
  latest.current = value;

  // Gespeicherter Wert hat aufgeholt: keine eigene Anzeige mehr nötig.
  useEffect(() => {
    if (local !== null && local === saved) setLocal(null);
  }, [saved, local]);

  /** Um `deltaSeconds` ändern – gerechnet vom zuletzt angezeigten Wert, nicht vom gespeicherten. */
  const adjust = (deltaSeconds: number) => {
    const v = clampRestSeconds(latest.current + deltaSeconds);
    latest.current = v;
    setLocal(v);
    saveSetting('restSeconds', v, 'Pausenzeit').catch(() => setLocal(null)); // Fehler steht oben
  };

  return [value, adjust];
}

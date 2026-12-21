import { useEffect, useState } from 'preact/hooks';

/*
 * Ist das Gerät gerade online? Ein gemeinsamer Stand für alle Anzeigen, damit Hinweis unten
 * und Zeile unter „Mehr“ nie Unterschiedliches zeigen. Gefragt wird nur der Browser, kein Server.
 */

let online = typeof navigator === 'undefined' ? true : navigator.onLine;
const listeners = new Set<(v: boolean) => void>();

function update(): void {
  online = navigator.onLine;
  for (const l of listeners) l(online);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
}

export function useOnline(): boolean {
  const [value, setValue] = useState(online);
  useEffect(() => {
    listeners.add(setValue);
    // Falls sich der Stand zwischen Anzeigen und Anmelden geändert hat
    setValue(navigator.onLine);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

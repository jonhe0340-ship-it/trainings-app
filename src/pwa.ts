import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';

/*
 * Service Worker: macht die App offline nutzbar. Neue Versionen werden erst nach Bestätigung
 * aktiviert („Neu laden“), damit nichts mitten im Training neu startet.
 *
 * iOS lässt eine Home-Bildschirm-App oft nur im Hintergrund schlafen. Deshalb wird nicht nur beim Start,
 * sondern jedes Mal nach einer neuen Version gesucht, wenn die App wieder in den Vordergrund kommt
 * (höchstens einmal pro Minute). Gefragt wird nur die eigene Seite (sw.js), sonst nichts.
 */

/** Mindestabstand zwischen zwei Update-Prüfungen. */
export const UPDATE_CHECK_INTERVAL_MS = 60_000;

/** Soll jetzt nach einer neuen Version gesucht werden? */
export function shouldCheckForUpdate(lastCheck: number, now: number, visible: boolean, online: boolean): boolean {
  return visible && online && now - lastCheck >= UPDATE_CHECK_INTERVAL_MS;
}

let needRefresh = false;
let update: ((reload?: boolean) => Promise<void>) | null = null;
const listeners = new Set<(v: boolean) => void>();

export function initPwa(): void {
  if (!('serviceWorker' in navigator)) return;
  update = registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      let lastCheck = Date.now();
      const check = () => {
        const now = Date.now();
        if (!shouldCheckForUpdate(lastCheck, now, document.visibilityState === 'visible', navigator.onLine)) return;
        lastCheck = now;
        // Fehler (z. B. kein Netz) sind egal: Dann wird beim nächsten Öffnen wieder gesucht.
        registration.update().catch(() => undefined);
      };
      document.addEventListener('visibilitychange', check);
      window.addEventListener('focus', check);
      window.addEventListener('online', check);
    },
    onNeedRefresh() {
      needRefresh = true;
      for (const l of listeners) l(true);
    },
  });
}

export function useNeedRefresh(): boolean {
  const [value, setValue] = useState(needRefresh);
  useEffect(() => {
    listeners.add(setValue);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

export function applyUpdate(): void {
  void update?.(true);
}

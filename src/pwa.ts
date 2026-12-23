import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';

/*
 * Service Worker: macht die App offline nutzbar. Kommt eine neue Version, während die App offen ist, wird
 * sie erst nach „Jetzt laden“ aktiviert, damit nichts mitten im Training neu startet. Liegt sie beim
 * Öffnen oder Neuladen schon bereit, wird sie sofort übernommen.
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

export async function initPwa(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const existing = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  let readyAtStart = Boolean(existing?.waiting);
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
      if (readyAtStart) {
        // Nur ein Versuch: Klappt es nicht, erscheint der Hinweis mit „Jetzt laden“.
        readyAtStart = false;
        activate(showHint);
        return;
      }
      showHint();
    },
  });
}

function showHint(): void {
  needRefresh = true;
  for (const l of listeners) l(true);
}

/** Neue Version übernehmen und neu laden; `onStuck`, wenn das iPhone sie nach 4 Sekunden noch nicht aktiviert hat. */
function activate(onStuck: () => void): void {
  const stuck = setTimeout(onStuck, 4000);
  navigator.serviceWorker.addEventListener(
    'controllerchange',
    () => {
      clearTimeout(stuck);
      location.reload();
    },
    { once: true },
  );
  void update?.(true);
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
  // Notfalls trotzdem neu laden: Beim Start wird die bereitliegende Version dann übernommen.
  activate(() => location.reload());
}

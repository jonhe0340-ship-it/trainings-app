import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';

/*
 * Service Worker: macht die App offline nutzbar. Neue Versionen werden erst nach Bestätigung
 * aktiviert („Neu laden“), damit nichts mitten im Training neu startet.
 */

let needRefresh = false;
let update: ((reload?: boolean) => Promise<void>) | null = null;
const listeners = new Set<(v: boolean) => void>();

export function initPwa(): void {
  if (!('serviceWorker' in navigator)) return;
  update = registerSW({
    immediate: true,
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

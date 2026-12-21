import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, Loading } from './ui/components';

/*
 * Seiten, die man selten braucht (Analyse, Einstellungen, Verlauf …), werden erst bei Bedarf geladen.
 * Die App startet dadurch schneller. Offline geht trotzdem alles: Der Service Worker speichert alle
 * Teile vorab. Nach dem Start lädt `preloadScreens` den Rest still im Hintergrund nach.
 */

export interface LazyScreen<P> {
  (props: P): preact.JSX.Element;
  preload: () => Promise<void>;
}

const all: Array<() => Promise<void>> = [];

export function lazyScreen<P extends object>(load: () => Promise<ComponentType<P>>): LazyScreen<P> {
  let Comp: ComponentType<P> | null = null;
  let pending: Promise<void> | null = null;
  const preload = () => {
    pending ??= load().then(
      (c) => {
        Comp = c;
      },
      (err: unknown) => {
        pending = null; // beim nächsten Versuch neu laden
        throw err;
      },
    );
    return pending;
  };

  function Lazy(props: P) {
    const [, rerender] = useState(0);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      // Auch wenn das Laden zwischen Anzeige und diesem Effekt fertig wurde: neu zeichnen,
      // sonst bliebe „Lädt …“ stehen.
      preload().then(
        () => rerender((n) => n + 1),
        () => setFailed(true),
      );
    }, []);
    if (Comp) return <Comp {...props} />;
    if (failed) {
      return (
        <main class="screen">
          <p class="hint">Diese Seite konnte nicht geladen werden.</p>
          <Button onClick={() => location.reload()}>Neu laden</Button>
        </main>
      );
    }
    return (
      <main class="screen">
        <Loading />
      </main>
    );
  }
  Lazy.preload = preload;
  all.push(preload);
  return Lazy;
}

/** Lädt alle seltenen Seiten im Hintergrund nach (Fehler sind egal: dann eben beim Öffnen). */
export function preloadScreens(): void {
  for (const p of all) p().catch(() => undefined);
}

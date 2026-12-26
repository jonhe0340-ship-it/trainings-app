import { useEffect, useState } from 'preact/hooks';

/*
 * Kleiner Hash-Router: Adressen wie „#/tag/2026-12-19“.
 * Funktioniert auf GitHub Pages ohne Server-Konfiguration und offline.
 */

function currentPath(): string {
  const hash = location.hash.replace(/^#\/?/, '');
  return hash.split('?')[0].replace(/\/+$/, '');
}

/*
 * Jeder Verlaufseintrag trägt in history.state seine Nummer (0 = Seite beim Öffnen der App).
 * So weiß „Zurück“ auch nach einem Neuladen, ob es davor noch eine Seite dieser App gibt.
 */
let position = 0;

function numberEntry(next: number): void {
  const n = (history.state as { n?: number } | null)?.n;
  position = n ?? next;
  if (n === undefined) history.replaceState({ n: position }, '');
}
numberEntry(0);

const scrollPositions = new Map<string, number>();

/** Pfadsegmente der aktuellen Adresse, z. B. ["tag", "2026-12-19"]. */
export function useRoute(): string[] {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    // Scrollposition je Seite merken: Zurück zur Liste landet wieder an derselben Stelle.
    let shown = currentPath();
    const onChange = () => {
      scrollPositions.set(shown, window.scrollY);
      numberEntry(position + 1);
      shown = currentPath();
      setPath(shown);
      const y = scrollPositions.get(shown) ?? 0;
      window.scrollTo(0, 0);
      if (y > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path ? path.split('/') : [];
}

export function href(path: string): string {
  return `#/${path.replace(/^\//, '')}`;
}

export function navigate(path: string): void {
  location.hash = href(path);
}

/** Zur neuen Seite, ohne dass „Zurück“ noch zur jetzigen führt (z. B. ausgefülltes Formular). */
export function navigateReplace(path: string): void {
  history.replaceState(history.state, '', href(path));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Wirklich zur Seite davor. `fallback` nur, wenn die App direkt auf dieser Seite geöffnet wurde. */
export function goBack(fallback: string): void {
  if (position > 0) history.back();
  else navigateReplace(fallback);
}

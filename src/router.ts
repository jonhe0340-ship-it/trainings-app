import { useEffect, useState } from 'preact/hooks';

/*
 * Kleiner Hash-Router: Adressen wie „#/tag/2026-12-19“.
 * Funktioniert auf GitHub Pages ohne Server-Konfiguration und offline.
 */

function currentPath(): string {
  const hash = location.hash.replace(/^#\/?/, '');
  return hash.split('?')[0].replace(/\/+$/, '');
}

/** Seite davor; leer direkt nach dem Öffnen der App. */
let previousPath = '';

const scrollPositions = new Map<string, number>();

/** Pfadsegmente der aktuellen Adresse, z. B. ["tag", "2026-12-19"]. */
export function useRoute(): string[] {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    // Scrollposition je Seite merken: Zurück zur Liste landet wieder an derselben Stelle.
    let shown = currentPath();
    const onChange = () => {
      scrollPositions.set(shown, window.scrollY);
      if (shown !== currentPath()) previousPath = shown;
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

export interface BackTarget {
  path: string;
  label: string;
}

/**
 * Zurück-Ziel für Seiten, die von mehreren Stellen aus geöffnet werden (Training, Lauf):
 * dorthin, wo man herkam – im Zweifel zur Startseite.
 */
export function backTargetFor(previous: string): BackTarget {
  if (previous === 'training/verlauf') return { path: previous, label: 'Verlauf' };
  if (previous.startsWith('tag/')) return { path: previous, label: 'Tag' };
  if (previous.startsWith('analyse/uebung/')) return { path: previous, label: 'Übung' };
  if (previous === 'mehr/rekorde') return { path: previous, label: 'Rekorde' };
  return { path: 'heute', label: 'Heute' };
}

/** Zurück-Ziel der gerade geöffneten Seite; bleibt gleich, solange sie offen ist. */
export function useBackTarget(): BackTarget {
  const [target] = useState(() => backTargetFor(previousPath));
  return target;
}

export function href(path: string): string {
  return `#/${path.replace(/^\//, '')}`;
}

export function navigate(path: string): void {
  location.hash = href(path);
}
